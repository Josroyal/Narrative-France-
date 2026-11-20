import type { Edge, Node } from '@xyflow/react';
import type {
  CaseGraph,
  ClusterNodeData,
  GraphEdgeData,
  GraphEvent,
  GraphNodeData,
  StageNodeData,
} from './types';

function getTimeMs(n: GraphNodeData): number {
  if (typeof n.created_ms === 'number') return n.created_ms;
  if (n.time_iso) {
    const t = Date.parse(n.time_iso);
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

function engagement(n: GraphNodeData): number {
  const m = n.metrics;
  return 3 * (m.quotes || 0) + 2 * (m.retweets || 0) + (m.likes || 0);
}

function isUnavailableSource(n: GraphNodeData): boolean {
  return (
    n.kind === 'source' &&
    (!n.text?.trim() || n.title.toLowerCase().includes('deleted or unavailable'))
  );
}

function parseEchoCount(title: string): number {
  const m = title.match(/\+(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

export interface BuiltGraph {
  nodes: Node[];
  edges: Edge[];
  events: GraphEvent[];
  spineNodeIds: Set<string>;
}

export function buildEditorialLayout(
  graph: CaseGraph,
  expandedClusters: Set<string>,
  onToggleCluster: (clusterId: string) => void
): BuiltGraph {
  const byId = new Map<string, GraphNodeData>();
  graph.nodes.forEach((n) => byId.set(n.id, n));

  // 1. Identify Origin Sources cited by the Note or Spine (only valid fetched sources; fallback to first 1)
  const noteOrSpineSourceIds = new Set(
    graph.edges
      .filter((e) => e.type === 'NOTE_CITES')
      .map((e) => e.source)
  );
  let sources = graph.nodes.filter(
    (n) =>
      n.kind === 'source' &&
      !isUnavailableSource(n) &&
      (noteOrSpineSourceIds.size === 0 || noteOrSpineSourceIds.has(n.id))
  );
  if (sources.length === 0) {
    sources = graph.nodes.filter((n) => n.kind === 'source' && !isUnavailableSource(n)).slice(0, 2);
  }
  if (sources.length === 0) {
    sources = graph.nodes.filter((n) => n.kind === 'source').slice(0, 1);
  }
  // Prefer sources with images first
  sources.sort((a, b) => (b.image ? 1 : 0) - (a.image ? 1 : 0));
  sources = sources.slice(0, 4);

  // 2. Identify Seed (Noted Claim) & Backward Spine (First on X -> ... -> Noted Claim)
  const seedNode =
    graph.nodes.find((n) => n.role === 'seed' || (n.has_note && n.kind === 'post')) ||
    graph.nodes.find((n) => n.kind === 'post');

  const backwardChain: GraphNodeData[] = [];
  if (seedNode) {
    const visited = new Set<string>([seedNode.id]);
    let currId = seedNode.id;
    for (let depth = 0; depth < 5; depth++) {
      const parentEdge = graph.edges.find(
        (e) =>
          e.target === currId &&
          (e.type === 'QUOTES' || e.type === 'REPLIES_TO') &&
          byId.has(e.source) &&
          byId.get(e.source)!.kind === 'post' &&
          !visited.has(e.source)
      );
      if (!parentEdge) break;
      const parentNode = byId.get(parentEdge.source)!;
      visited.add(parentNode.id);
      backwardChain.unshift(parentNode);
      currId = parentNode.id;
    }
  }

  // 2b. Identify Telegram posts: split VERIFIED cited Telegram sources vs unverified parallel context
  const verifiedTgIds = new Set(
    graph.edges
      .filter((e) => e.type === 'NOTE_CITES' || e.type === 'CITES_SOURCE' || e.type === 'FORWARDED')
      .map((e) => e.source)
  );
  const allTelegramNodes = graph.nodes
    .filter((n) => n.platform === 'telegram' && n.kind === 'post')
    .sort((a, b) => (b.metrics?.views || 0) - (a.metrics?.views || 0));

  const verifiedTgSources = allTelegramNodes.filter((n) => verifiedTgIds.has(n.id)).slice(0, 2);
  const parallelTgNodes = allTelegramNodes.filter((n) => !verifiedTgIds.has(n.id)).slice(0, 2);

  const spineIds = new Set<string>([
    ...sources.map((s) => s.id),
    ...verifiedTgSources.map((tg) => tg.id),
    ...backwardChain.map((b) => b.id),
    ...(seedNode ? [seedNode.id] : []),
  ]);

  // 3. Build Spread Clusters attached to each X spine node (backwardChain + seedNode)
  const xSpineNodes = [...backwardChain, ...(seedNode ? [seedNode] : [])];
  const childrenByParent = new Map<
    string,
    {
      posts: GraphNodeData[];
      quotesCount: number;
      repliesCount: number;
      sharesCount: number;
      totalLikes: number;
    }
  >();

  xSpineNodes.forEach((n) =>
    childrenByParent.set(n.id, {
      posts: [],
      quotesCount: 0,
      repliesCount: 0,
      sharesCount: 0,
      totalLikes: 0,
    })
  );

  const assignedNonSpine = new Set<string>();

  for (const e of graph.edges) {
    if (!childrenByParent.has(e.source) || spineIds.has(e.target)) continue;
    const child = byId.get(e.target);
    if (!child || assignedNonSpine.has(child.id)) continue;
    const bucket = childrenByParent.get(e.source)!;
    assignedNonSpine.add(child.id);

    if (child.kind === 'echo') {
      const cnt = parseEchoCount(child.title);
      if (child.title.includes('replies')) bucket.repliesCount += cnt;
      else bucket.sharesCount += cnt;
    } else if (child.kind === 'post') {
      bucket.posts.push(child);
      bucket.totalLikes += child.metrics.likes || 0;
      if (e.type === 'QUOTES') bucket.quotesCount += 1;
      else if (e.type === 'REPLIES_TO') bucket.repliesCount += 1;
      else bucket.sharesCount += 1;
    }
  }

  // Sort each cluster's posts by engagement descending
  for (const bucket of childrenByParent.values()) {
    bucket.posts.sort((a, b) => engagement(b) - engagement(a));
  }

  // 4. Compute Clean Editorial Coordinates (pure verified spine left->right; parallel Telegram context kept separate)
  const hasParallelTg = parallelTgNodes.length > 0;
  const hasBackward = backwardChain.length > 0;

  let nextColX = 40;
  let stepNum = 1;
  const fmtStep = () => String(stepNum++).padStart(2, '0');

  const COL_SOURCE = nextColX;
  nextColX += 400;

  const COL_FIRST_X = hasBackward ? nextColX : 0;
  if (hasBackward) nextColX += 400;

  const COL_SEED = nextColX;
  nextColX += 400;

  const COL_NOTE = nextColX;
  const SPINE_Y = 120;

  const rfNodes: Node[] = [];
  const rfEdges: Edge[] = [];
  const events: GraphEvent[] = [];
  let t = 0;

  const pushStage = (id: string, x: number, y: number, data: StageNodeData) => {
    rfNodes.push({
      id,
      type: 'stage',
      position: { x, y },
      draggable: false,
      selectable: false,
      data: data as unknown as Record<string, unknown>,
    });
    events.push({ t: t++, op: 'add_node', id });
  };

  pushStage('stage-1', COL_SOURCE, 12, {
    step: fmtStep(),
    label: 'ORIGINAL SOURCES',
    sublabel: 'Official & press references',
    accent: 'cyan',
  });
  if (hasBackward) {
    pushStage('stage-2', COL_FIRST_X, 12, {
      step: fmtStep(),
      label: 'ORIGIN ON X',
      sublabel: 'Quoted upstream post',
      accent: 'amber',
    });
  }
  pushStage('stage-3', COL_SEED, 12, {
    step: fmtStep(),
    label: 'NOTED CLAIM',
    sublabel: 'Post flagged by community',
    accent: 'crimson',
  });
  pushStage('stage-4', COL_NOTE, 12, {
    step: fmtStep(),
    label: 'COMMUNITY NOTE',
    sublabel: 'Verified context added',
    accent: 'cyan',
  });

  // Add Origin Sources (Col 1: press/official web sources + any directly cited Telegram primary sources)
  let sourceY = SPINE_Y;
  sources.forEach((src) => {
    rfNodes.push({
      id: src.id,
      type: 'source',
      position: { x: COL_SOURCE, y: sourceY },
      data: { ...src } as unknown as Record<string, unknown>,
    });
    events.push({ t: t++, op: 'add_node', id: src.id });
    sourceY += src.image ? 250 : 155;
  });
  verifiedTgSources.forEach((tg) => {
    rfNodes.push({
      id: tg.id,
      type: 'post',
      position: { x: COL_SOURCE, y: sourceY },
      data: { ...tg, is_crimson: false } as unknown as Record<string, unknown>,
    });
    events.push({ t: t++, op: 'add_node', id: tg.id });
    sourceY += 195;
  });

  // Add Parallel Telegram Context BELOW the Note area (only for unverified topic matches)
  if (hasParallelTg) {
    const tgHeaderY = SPINE_Y + 320;
    pushStage('stage-tg', COL_NOTE, tgHeaderY, {
      step: 'TG',
      label: 'PARALLEL TELEGRAM',
      sublabel: 'Same topic · unverified link',
      accent: 'telegram',
    });
    let tgY = tgHeaderY + 72;
    parallelTgNodes.forEach((tg) => {
      rfNodes.push({
        id: tg.id,
        type: 'post',
        position: { x: COL_NOTE, y: tgY },
        data: { ...tg, is_crimson: false } as unknown as Record<string, unknown>,
      });
      events.push({ t: t++, op: 'add_node', id: tg.id });
      tgY += 195;
    });
  }

  // Add Backward Chain (Col 2)
  backwardChain.forEach((node, idx) => {
    const x = COL_FIRST_X + idx * 320;
    const isFirst = idx === 0;
    rfNodes.push({
      id: node.id,
      type: 'post',
      position: { x, y: SPINE_Y + 12 },
      data: {
        ...node,
        role: isFirst ? 'patient_zero_x' : node.role,
        is_crimson: false,
      } as unknown as Record<string, unknown>,
    });
    events.push({ t: t++, op: 'add_node', id: node.id });
  });

  // Add Noted Seed Claim (Col 3)
  if (seedNode) {
    rfNodes.push({
      id: seedNode.id,
      type: 'post',
      position: { x: COL_SEED, y: SPINE_Y + 12 },
      data: {
        ...seedNode,
        has_note: true,
        is_crimson: true,
      } as unknown as Record<string, unknown>,
    });
    events.push({ t: t++, op: 'add_node', id: seedNode.id });
  }

  // Spine horizontal edges (Backward -> Seed)
  for (const e of graph.edges) {
    if (
      (e.type === 'QUOTES' || e.type === 'REPLIES_TO') &&
      spineIds.has(e.source) &&
      spineIds.has(e.target)
    ) {
      rfEdges.push({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: 'right',
        targetHandle: 'left',
        type: 'custom',
        data: { ...e, label: e.type === 'QUOTES' ? 'QUOTES' : 'REPLIES' } as unknown as Record<string, unknown>,
      });
      events.push({ t: t++, op: 'add_edge', id: e.id });
    }
  }

  // Connect ALL verified Origin Sources (web + directly cited Telegram) left-to-right into the X spine
  const firstSpineX = backwardChain[0] || seedNode;
  if (firstSpineX) {
    sources.forEach((src, idx) => {
      const sEdgeId = `ORIGIN_FLOW:${src.id}->${firstSpineX.id}`;
      const dt =
        getTimeMs(firstSpineX) > 0 && getTimeMs(src) > 0
          ? Math.max(0, getTimeMs(firstSpineX) - getTimeMs(src))
          : null;
      rfEdges.push({
        id: sEdgeId,
        source: src.id,
        target: firstSpineX.id,
        sourceHandle: 'right',
        targetHandle: 'left',
        type: 'custom',
        data: {
          id: sEdgeId,
          source: src.id,
          target: firstSpineX.id,
          type: 'CITES_SOURCE',
          delta_t_ms: dt,
          confidence: 1.0,
          weight: 2.2,
          label: idx === 0 ? 'SOURCE' : undefined,
        } as unknown as Record<string, unknown>,
      });
      events.push({ t: t++, op: 'add_edge', id: sEdgeId });
    });

    verifiedTgSources.forEach((tg) => {
      const tgEdgeId = `VERIFIED_TG:${tg.id}->${firstSpineX.id}`;
      const dt =
        getTimeMs(firstSpineX) > 0 && getTimeMs(tg) > 0
          ? Math.max(0, getTimeMs(firstSpineX) - getTimeMs(tg))
          : null;
      rfEdges.push({
        id: tgEdgeId,
        source: tg.id,
        target: firstSpineX.id,
        sourceHandle: 'right',
        targetHandle: 'left',
        type: 'custom',
        data: {
          id: tgEdgeId,
          source: tg.id,
          target: firstSpineX.id,
          type: 'CITES_SOURCE',
          delta_t_ms: dt,
          confidence: 1.0,
          weight: 2.4,
          label: 'TELEGRAM SOURCE',
        } as unknown as Record<string, unknown>,
      });
      events.push({ t: t++, op: 'add_edge', id: tgEdgeId });
    });
  }

  // Connect Parallel (unverified) Telegram posts separately with dashed INFERRED edge
  if (hasParallelTg && seedNode) {
    parallelTgNodes.forEach((tg, idx) => {
      const tgEdgeId = `TG_CONTEXT:${seedNode.id}->${tg.id}`;
      rfEdges.push({
        id: tgEdgeId,
        source: seedNode.id,
        target: tg.id,
        sourceHandle: 'right',
        targetHandle: 'left',
        type: 'custom',
        data: {
          id: tgEdgeId,
          source: seedNode.id,
          target: tg.id,
          type: 'INFERRED',
          delta_t_ms: null,
          confidence: 0.4,
          weight: 1.6,
          label: idx === 0 ? 'PARALLEL TOPIC · UNVERIFIED' : undefined,
        } as unknown as Record<string, unknown>,
      });
      events.push({ t: t++, op: 'add_edge', id: tgEdgeId });
    });
  }

  // Add Community Note Card (Col 4), locked cleanly to the right of Noted Claim
  const noteId = `note:${graph.case.id}`;
  if (seedNode && graph.case.note?.text) {
    const noteTimeIso = graph.case.note.first_shown_iso || graph.case.note.created_iso || seedNode.time_iso;
    rfNodes.push({
      id: noteId,
      type: 'note',
      position: { x: COL_NOTE, y: SPINE_Y },
      data: {
        id: noteId,
        kind: 'note',
        platform: 'x',
        lane: 'note',
        time_iso: noteTimeIso,
        title: 'Community Note',
        text: graph.case.note.text,
        author: sources.map((s) => s.author).join(' · ') || 'Community Notes',
        metrics: { likes: 0, retweets: 0, quotes: 0, replies: 0, views: 0 },
        image: null,
        url: seedNode.url,
        has_note: true,
        discovery_order: 9998,
        role: 'note',
      } as unknown as Record<string, unknown>,
    });
    events.push({ t: t++, op: 'add_node', id: noteId });

    // Clean horizontal link: Noted Claim (right) -> Community Note (left)
    const attachEdgeId = `NOTE_LINK:${seedNode.id}->${noteId}`;
    rfEdges.push({
      id: attachEdgeId,
      source: seedNode.id,
      target: noteId,
      sourceHandle: 'right',
      targetHandle: 'left',
      type: 'custom',
      data: {
        id: attachEdgeId,
        source: seedNode.id,
        target: noteId,
        type: 'NOTE_CITES',
        delta_t_ms: null,
        confidence: 1.0,
        weight: 2.8,
        label: 'FACT-CHECKED',
      } as unknown as Record<string, unknown>,
    });
    events.push({ t: t++, op: 'add_edge', id: attachEdgeId });
  }

  // 5. Add Subordinate Expandable Spread Clusters cleanly BELOW their parent X node (bottom -> top)
  const parentXMap = new Map<string, number>();
  backwardChain.forEach((n, idx) => parentXMap.set(n.id, COL_FIRST_X + idx * 320));
  if (seedNode) parentXMap.set(seedNode.id, COL_SEED);

  const CLUSTER_Y = SPINE_Y + 255;

  for (const parent of xSpineNodes) {
    const bucket = childrenByParent.get(parent.id);
    if (!bucket) continue;
    const totalActivity = bucket.quotesCount + bucket.repliesCount + bucket.sharesCount;
    if (totalActivity === 0 && bucket.posts.length === 0) continue;

    const clusterId = `cluster:${parent.id}`;
    const isExpanded = expandedClusters.has(clusterId);
    const px = parentXMap.get(parent.id) ?? COL_SEED;

    const clusterData: ClusterNodeData = {
      id: clusterId,
      parentId: parent.id,
      parentAuthor: parent.author,
      quotesCount: bucket.quotesCount,
      repliesCount: bucket.repliesCount,
      sharesCount: bucket.sharesCount,
      totalLikes: bucket.totalLikes,
      itemCount: bucket.posts.length,
      expanded: isExpanded,
      onToggle: onToggleCluster,
    };

    rfNodes.push({
      id: clusterId,
      type: 'cluster',
      position: { x: px + 10, y: CLUSTER_Y },
      data: clusterData as unknown as Record<string, unknown>,
    });
    events.push({ t: t++, op: 'add_node', id: clusterId });

    const cEdgeId = `SPREAD:${parent.id}->${clusterId}`;
    rfEdges.push({
      id: cEdgeId,
      source: parent.id,
      target: clusterId,
      sourceHandle: 'bottom',
      targetHandle: 'top',
      type: 'custom',
      data: {
        id: cEdgeId,
        source: parent.id,
        target: clusterId,
        type: parent.has_note ? 'QUOTES' : 'CLUSTER',
        delta_t_ms: null,
        confidence: 1.0,
        weight: 2.0,
      } as unknown as Record<string, unknown>,
    });
    events.push({ t: t++, op: 'add_edge', id: cEdgeId });

    // If expanded, fan out compact mini-cards cleanly beneath the cluster
    if (isExpanded && bucket.posts.length > 0) {
      const cols = 2;
      const miniW = 228;
      const miniH = 112;
      const startX = px - (cols * miniW) / 2 + 135;
      const startY = CLUSTER_Y + 138;

      bucket.posts.slice(0, 12).forEach((child, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        rfNodes.push({
          id: child.id,
          type: 'mini',
          position: {
            x: startX + col * (miniW + 14),
            y: startY + row * (miniH + 14),
          },
          data: {
            ...child,
            is_crimson: Boolean(parent.has_note),
          } as unknown as Record<string, unknown>,
        });
        events.push({ t: t++, op: 'add_node', id: child.id });

        const mEdgeId = `CLUSTER_CHILD:${clusterId}->${child.id}`;
        rfEdges.push({
          id: mEdgeId,
          source: clusterId,
          target: child.id,
          sourceHandle: 'bottom',
          targetHandle: 'top',
          type: 'custom',
          data: {
            id: mEdgeId,
            source: clusterId,
            target: child.id,
            type: 'CLUSTER',
            delta_t_ms: null,
            confidence: 1.0,
            weight: 1.2,
          } as unknown as Record<string, unknown>,
        });
        events.push({ t: t++, op: 'add_edge', id: mEdgeId });
      });
    }
  }

  return {
    nodes: rfNodes,
    edges: rfEdges,
    events,
    spineNodeIds: spineIds,
  };
}
