import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  getBezierPath,
  Handle,
  Position,
  ReactFlow,
  useNodesState,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  ArrowRight,
  Calendar,
  Flame,
  Globe,
  Heart,
  Layers,
  MessageCircle,
  Repeat2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { CaseGraph } from '../types';

export interface PreviewSatellite {
  id: string;
  roleLabel: string;
  accent: 'cyan' | 'amber' | 'crimson';
  author: string;
  text: string;
  image: string | null;
  likes: number;
  url: string | null;
}

export interface UniverseCaseData {
  file: string;
  id: string;
  title: string;
  heroImage: string | null;
  seedAuthor: string;
  seedText: string;
  noteText: string;
  nodeCount: number;
  sourceCount: number;
  quoteCount: number;
  totalLikes: number;
  dateLabel: string;
  dateMs: number;
  domains: string[];
  authors: string[];
  satellites: PreviewSatellite[];
  expanded: boolean;
  onToggleExpand: (caseId: string) => void;
  onOpen: (file: string) => void;
}

function formatNum(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return String(n);
}

function cleanText(raw: string): string {
  return (raw || '')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/https?:\/\/[^\s<>")]+/g, '')
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+\s*:\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Undated';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function buildCaseSummary(
  file: string,
  g: CaseGraph,
  onToggleExpand: (id: string) => void,
  onOpen: (f: string) => void
): UniverseCaseData {
  const seed = g.nodes.find((n) => n.role === 'seed' || n.has_note) || g.nodes[0];
  const validSources = g.nodes.filter(
    (n) => n.kind === 'source' && n.text?.trim() && !n.title.toLowerCase().includes('deleted')
  );
  const posts = g.nodes.filter((n) => n.kind === 'post');
  const totalLikes = posts.reduce((acc, n) => acc + (n.metrics?.likes || 0), 0);
  const quoteCount = g.edges.filter((e) => e.type === 'QUOTES').length;
  const dateIso = seed?.time_iso || g.case.note?.created_iso || null;
  const dateMs = dateIso ? Date.parse(dateIso) : 0;

  // Pick the sharpest available real image (prefer source image, fallback to seed/post image)
  const heroSourceImg = validSources.find((s) => s.image)?.image || null;
  const heroPostImg = seed?.image || posts.find((p) => p.image)?.image || null;
  const heroImage = heroSourceImg || heroPostImg;

  // Build up to 4 real satellite preview cards for in-place expansion inside Universe View
  const satellites: PreviewSatellite[] = [];
  if (validSources[0]) {
    satellites.push({
      id: `${g.case.id}:sat:src`,
      roleLabel: 'ORIGINAL SOURCE',
      accent: 'cyan',
      author: validSources[0].author,
      text: cleanText(validSources[0].title),
      image: validSources[0].image,
      likes: 0,
      url: validSources[0].url,
    });
  }
  const parentQuoteEdge = seed
    ? g.edges.find((e) => e.target === seed.id && e.type === 'QUOTES')
    : null;
  const parentNode = parentQuoteEdge
    ? g.nodes.find((n) => n.id === parentQuoteEdge.source)
    : null;
  if (parentNode) {
    satellites.push({
      id: `${g.case.id}:sat:origx`,
      roleLabel: 'QUOTED ORIGIN ON X',
      accent: 'amber',
      author: `@${parentNode.author}`,
      text: cleanText(parentNode.title),
      image: parentNode.image,
      likes: parentNode.metrics.likes,
      url: parentNode.url,
    });
  }
  const topAmp = posts
    .filter((p) => p.id !== seed?.id && p.id !== parentNode?.id)
    .sort((a, b) => (b.metrics.likes || 0) - (a.metrics.likes || 0))[0];
  if (topAmp) {
    satellites.push({
      id: `${g.case.id}:sat:amp`,
      roleLabel: 'TOP AMPLIFIER',
      accent: 'crimson',
      author: `@${topAmp.author}`,
      text: cleanText(topAmp.title),
      image: topAmp.image,
      likes: topAmp.metrics.likes,
      url: topAmp.url,
    });
  }
  if (g.case.note?.text) {
    satellites.push({
      id: `${g.case.id}:sat:note`,
      roleLabel: 'COMMUNITY NOTE',
      accent: 'cyan',
      author: validSources.slice(0, 2).map((s) => s.author).join(' · ') || 'Community Notes',
      text: cleanText(g.case.note.text),
      image: null,
      likes: 0,
      url: seed?.url || null,
    });
  }

  return {
    file,
    id: g.case.id,
    title: g.case.title,
    heroImage,
    seedAuthor: seed?.author || 'Unknown',
    seedText: cleanText(seed?.text || seed?.title || ''),
    noteText: cleanText(g.case.note?.text || ''),
    nodeCount: g.nodes.length,
    sourceCount: validSources.length,
    quoteCount,
    totalLikes,
    dateLabel: formatShortDate(dateIso),
    dateMs: Number.isNaN(dateMs) ? 0 : dateMs,
    domains: Array.from(new Set(validSources.map((s) => s.author))),
    authors: Array.from(
      new Set(posts.map((p) => p.author).filter((a) => !a.startsWith('Compte X #')))
    ),
    satellites,
    expanded: false,
    onToggleExpand,
    onOpen,
  };
}

function UniverseEdge(props: EdgeProps) {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data } = props;
  const meta = (data || {}) as { color?: string; label?: string; dashed?: boolean };
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.3,
  });

  return (
    <>
      <BaseEdge
        path={edgePath}
        style={{
          stroke: meta.color || '#38BDF8',
          strokeWidth: 1.8,
          strokeDasharray: meta.dashed ? '5 5' : undefined,
          opacity: 0.75,
        }}
      />
      {meta.label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'none',
            }}
            className="px-2 py-0.5 rounded-full bg-[#0A0C10]/95 border border-white/15 font-mono-label text-[10px] text-[#CBD5E1]"
          >
            {meta.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

function CaseDossierNode({ data }: NodeProps) {
  const c = data as unknown as UniverseCaseData;

  return (
    <div
      className={`animate-node-in w-[360px] rounded-2xl bg-[#111622]/96 backdrop-blur-xl border overflow-hidden shadow-[0_20px_56px_rgba(0,0,0,0.6)] transition-all duration-200 cursor-grab active:cursor-grabbing ${
        c.expanded
          ? 'border-[#38BDF8] ring-2 ring-[#2997FF]/35'
          : 'border-white/12 hover:border-white/30'
      }`}
    >
      <Handle id="top" type="source" position={Position.Top} className="!opacity-0 !w-2 !h-2" />
      <Handle id="bottom" type="source" position={Position.Bottom} className="!opacity-0 !w-2 !h-2" />
      <Handle id="left" type="source" position={Position.Left} className="!opacity-0 !w-2 !h-2" />
      <Handle id="right" type="source" position={Position.Right} className="!opacity-0 !w-2 !h-2" />
      <Handle id="t-left" type="target" position={Position.Left} className="!opacity-0 !w-2 !h-2" />
      <Handle id="t-right" type="target" position={Position.Right} className="!opacity-0 !w-2 !h-2" />

      {/* Real Hero Photo Header */}
      <div className="relative h-[148px] w-full bg-[#0A0D14] overflow-hidden border-b border-white/10">
        {c.heroImage ? (
          <img
            src={c.heroImage}
            alt={c.title}
            className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#162033] to-[#0A0D14]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#111622] via-[#111622]/35 to-transparent" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-2.5 py-1 rounded-full bg-[#0A0C10]/80 backdrop-blur border border-white/15 font-mono-label text-[10px] font-semibold text-white/90 uppercase">
            {c.id} · {c.dateLabel}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E62E2D]/85 backdrop-blur text-[11px] font-semibold text-white shadow">
            <Flame className="w-3 h-3" /> {formatNum(c.totalLikes)}
          </span>
        </div>

        {/* Title resting cleanly on bottom of image */}
        <div className="absolute bottom-3 left-4 right-4">
          <h2 className="text-[16px] font-bold text-white leading-snug drop-shadow">
            {c.title}
          </h2>
        </div>
      </div>

      {/* Editorial Claim vs. Note Summary */}
      <div className="p-4 space-y-3">
        {/* Noted Claim snippet */}
        <div className="pl-3 border-l-2 border-[#E62E2D]/80 space-y-0.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#FF7B7B]">Noted claim · @{c.seedAuthor}</span>
          </div>
          <p className="text-xs text-white/85 leading-relaxed line-clamp-2">{c.seedText}</p>
        </div>

        {/* Community Note snippet */}
        {c.noteText && (
          <div className="pl-3 border-l-2 border-[#38BDF8]/80 space-y-0.5">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-[#38BDF8]">
              <ShieldCheck className="w-3 h-3" /> Community Note
            </div>
            <p className="font-editorial text-[13.5px] text-white/90 leading-snug line-clamp-2">
              {c.noteText}
            </p>
          </div>
        )}

        {/* Source Domains Strip */}
        {c.domains.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {c.domains.slice(0, 3).map((d) => (
              <span
                key={d}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 font-mono-label text-[10px] text-[#94A3B8]"
              >
                <Globe className="w-2.5 h-2.5 text-[#38BDF8]" /> {d}
              </span>
            ))}
            {c.domains.length > 3 && (
              <span className="font-mono-label text-[10px] text-[#64748B]">
                +{c.domains.length - 3}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Interactive Action Footer */}
      <div className="px-4 py-3 bg-white/[0.02] border-t border-white/8 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 font-mono-label text-[11px] text-[#94A3B8]">
          <span className="inline-flex items-center gap-1" title="Collected posts & sources">
            <Layers className="w-3 h-3 text-white/50" /> {c.nodeCount}
          </span>
          <span className="inline-flex items-center gap-1" title="Quote-tweets">
            <Repeat2 className="w-3 h-3 text-[#E62E2D]" /> {c.quoteCount}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              c.onToggleExpand(c.id);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              c.expanded
                ? 'bg-[#2997FF]/20 text-[#7DD3FC] border border-[#2997FF]/40'
                : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#CBD5E1] border border-white/10'
            }`}
          >
            {c.expanded ? (
              <>
                <X className="w-3 h-3" /> Close peek
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3 text-[#38BDF8]" /> Quick peek
              </>
            )}
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              c.onOpen(c.file);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2997FF] hover:bg-[#38BDF8] text-xs font-semibold text-white transition-colors cursor-pointer shadow"
          >
            Explore <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function SatelliteMiniNode({ data }: NodeProps) {
  const s = data as unknown as PreviewSatellite;
  const accentBorder =
    s.accent === 'cyan'
      ? 'border-[#2997FF]/50'
      : s.accent === 'amber'
      ? 'border-[#F59E0B]/55'
      : 'border-[#E62E2D]/55';
  const accentText =
    s.accent === 'cyan'
      ? 'text-[#38BDF8]'
      : s.accent === 'amber'
      ? 'text-[#FBBF24]'
      : 'text-[#FF7B7B]';

  return (
    <div
      className={`animate-node-in w-[245px] rounded-xl bg-[#0D121C]/95 backdrop-blur border ${accentBorder} p-3 shadow-xl cursor-grab active:cursor-grabbing`}
    >
      <Handle id="top" type="target" position={Position.Top} className="!opacity-0 !w-1.5 !h-1.5" />
      <Handle id="bottom" type="target" position={Position.Bottom} className="!opacity-0 !w-1.5 !h-1.5" />
      <Handle id="left" type="target" position={Position.Left} className="!opacity-0 !w-1.5 !h-1.5" />
      <Handle id="right" type="target" position={Position.Right} className="!opacity-0 !w-1.5 !h-1.5" />

      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className={`font-mono-label text-[9px] font-bold tracking-wider ${accentText}`}>
          {s.roleLabel}
        </span>
        {s.likes > 0 && (
          <span className="font-mono-label text-[10px] text-[#94A3B8] inline-flex items-center gap-1">
            <Heart className="w-2.5 h-2.5" /> {formatNum(s.likes)}
          </span>
        )}
      </div>

      <div className="flex gap-2.5 items-start">
        <div className="flex-1 min-w-0">
          <div className="text-xs font-semibold text-white truncate mb-0.5">{s.author}</div>
          <p className="text-[11.5px] text-[#CBD5E1] leading-snug line-clamp-3">{s.text}</p>
        </div>
        {s.image && (
          <img
            src={s.image}
            alt=""
            className="w-11 h-11 rounded-lg object-cover shrink-0 border border-white/10"
          />
        )}
      </div>
    </div>
  );
}

const universeNodeTypes = {
  dossier: CaseDossierNode,
  satellite: SatelliteMiniNode,
};
const universeEdgeTypes = { uedge: UniverseEdge };

type ArrangeMode = 'free' | 'timeline' | 'virality';

interface UniverseViewProps {
  availableFiles: string[];
  onSelectCase: (file: string) => void;
  resetToken: number;
}

function computeFreeAnchor(idx: number): { x: number; y: number } {
  const cols = 4;
  const col = idx % cols;
  const row = Math.floor(idx / cols);
  // Subtle organic stagger so it feels like an investigative board, not a rigid spreadsheet
  const staggerY = col % 2 === 1 ? 48 : 0;
  const staggerX = row % 2 === 1 ? 26 : 0;
  return {
    x: 40 + col * 420 + staggerX,
    y: 40 + row * 465 + staggerY,
  };
}

export function UniverseView({ availableFiles, onSelectCase, resetToken }: UniverseViewProps) {
  const { fitView } = useReactFlow();
  const [cases, setCases] = useState<UniverseCaseData[]>([]);
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);
  const [arrangeMode, setArrangeMode] = useState<ArrangeMode>('free');

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges] = useState<Edge[]>([]);

  const draggingIdRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const isExpandActionRef = useRef<boolean>(false);

  const handleToggleExpand = useCallback((caseId: string) => {
    isExpandActionRef.current = true;
    setExpandedCaseId((prev) => (prev === caseId ? null : caseId));
  }, []);

  useEffect(() => {
    if (availableFiles.length === 0) return;
    let cancelled = false;
    Promise.all(
      availableFiles.map((file) =>
        fetch(`/exports/${file}`)
          .then((r) => r.json())
          .then((g: CaseGraph) => buildCaseSummary(file, g, handleToggleExpand, onSelectCase))
          .catch(() => null)
      )
    ).then((results) => {
      if (cancelled) return;
      setCases(results.filter((x): x is UniverseCaseData => x !== null));
    });
    return () => {
      cancelled = true;
    };
  }, [availableFiles, handleToggleExpand, onSelectCase]);

  // Compute real cross-case shared links ONLY (shared press domain or shared named X author)
  const crossCaseEdges = useMemo<Edge[]>(() => {
    const out: Edge[] = [];
    for (let i = 0; i < cases.length; i++) {
      for (let j = i + 1; j < cases.length; j++) {
        const a = cases[i];
        const b = cases[j];
        const sharedDomains = a.domains.filter((d) => b.domains.includes(d));
        const sharedAuthors = a.authors.filter((u) => b.authors.includes(u));
        if (sharedDomains.length > 0) {
          out.push({
            id: `shared-dom:${a.id}-${b.id}`,
            source: a.id,
            target: b.id,
            sourceHandle: 'right',
            targetHandle: 't-left',
            type: 'uedge',
            data: { color: '#38BDF8', label: `Shared source: ${sharedDomains[0]}`, dashed: true },
          });
        } else if (sharedAuthors.length > 0) {
          out.push({
            id: `shared-auth:${a.id}-${b.id}`,
            source: a.id,
            target: b.id,
            sourceHandle: 'right',
            targetHandle: 't-left',
            type: 'uedge',
            data: { color: '#FBBF24', label: `Shared account: @${sharedAuthors[0]}`, dashed: true },
          });
        }
      }
    }
    return out;
  }, [cases]);

  // Gentle bounding-box repulsion so dragging or expanding a case pushes neighbors smoothly aside
  const wakeRepulsion = useCallback((pinnedId?: string | null) => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    let frames = 0;
    const tick = () => {
      frames += 1;
      let maxMove = 0;
      setNodes((prev) => {
        const next = prev.map((n) => ({ ...n, position: { ...n.position } }));
        const dims = next.map((n) =>
          n.type === 'dossier' ? { w: 360, h: 390 } : { w: 245, h: 118 }
        );
        const pad = 28;

        for (let i = 0; i < next.length; i++) {
          for (let j = i + 1; j < next.length; j++) {
            const ni = next[i];
            const nj = next[j];
            const bi = dims[i];
            const bj = dims[j];

            const cix = ni.position.x + bi.w / 2;
            const ciy = ni.position.y + bi.h / 2;
            const cjx = nj.position.x + bj.w / 2;
            const cjy = nj.position.y + bj.h / 2;

            const ox = (bi.w + bj.w) / 2 + pad - Math.abs(cjx - cix);
            const oy = (bi.h + bj.h) / 2 + pad - Math.abs(cjy - ciy);

            if (ox > 0 && oy > 0) {
              const iPin = ni.id === draggingIdRef.current || ni.id === pinnedId;
              const jPin = nj.id === draggingIdRef.current || nj.id === pinnedId;
              const wi = iPin && !jPin ? 0 : !iPin && jPin ? 1 : 0.5;
              const wj = 1 - wi;
              const k = 0.28;

              if (ox < oy) {
                const dir = cjx >= cix ? 1 : -1;
                const push = Math.min(26, ox * k);
                ni.position.x -= dir * push * wi;
                nj.position.x += dir * push * wj;
                maxMove = Math.max(maxMove, push);
              } else {
                const dir = cjy >= ciy ? 1 : -1;
                const push = Math.min(26, oy * k);
                ni.position.y -= dir * push * wi;
                nj.position.y += dir * push * wj;
                maxMove = Math.max(maxMove, push);
              }
            }
          }
        }
        return maxMove > 0.1 ? next : prev;
      });

      if ((maxMove > 0.25 && frames < 75) || draggingIdRef.current !== null) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [setNodes]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Build dossier nodes + optional expanded satellite preview nodes
  useEffect(() => {
    if (cases.length === 0) return;

    const sorted = [...cases];
    if (arrangeMode === 'timeline') {
      sorted.sort((a, b) => a.dateMs - b.dateMs);
    } else if (arrangeMode === 'virality') {
      sorted.sort((a, b) => b.totalLikes - a.totalLikes);
    }

    setNodes((prev) => {
      const prevPos = new Map(prev.map((n) => [n.id, n.position]));
      const dossierNodes: Node[] = sorted.map((c, idx) => {
        let pos: { x: number; y: number };
        if (isExpandActionRef.current && prevPos.has(c.id)) {
          pos = prevPos.get(c.id)!;
        } else if (arrangeMode === 'timeline' || arrangeMode === 'virality') {
          const cols = Math.min(5, Math.max(3, Math.ceil(sorted.length / 2)));
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          pos = { x: 40 + col * 410, y: 80 + row * 460 + (col % 2) * 24 };
        } else {
          pos = computeFreeAnchor(idx);
        }
        return {
          id: c.id,
          type: 'dossier',
          position: pos,
          zIndex: c.id === expandedCaseId ? 30 : 10,
          data: { ...c, expanded: c.id === expandedCaseId } as unknown as Record<string, unknown>,
        };
      });

      const satNodes: Node[] = [];
      const satEdges: Edge[] = [];

      if (expandedCaseId) {
        const host = dossierNodes.find((n) => n.id === expandedCaseId);
        const hostCase = cases.find((c) => c.id === expandedCaseId);
        if (host && hostCase) {
          const offsets = [
            { dx: -285, dy: 20, sH: 'left', tH: 'right' },
            { dx: 395, dy: 20, sH: 'right', tH: 'left' },
            { dx: -285, dy: 220, sH: 'left', tH: 'right' },
            { dx: 395, dy: 220, sH: 'right', tH: 'left' },
          ];
          hostCase.satellites.forEach((sat, idx) => {
            const off = offsets[idx % offsets.length];
            satNodes.push({
              id: sat.id,
              type: 'satellite',
              position: { x: host.position.x + off.dx, y: host.position.y + off.dy },
              zIndex: 25,
              data: sat as unknown as Record<string, unknown>,
            });
            satEdges.push({
              id: `sat-edge:${host.id}->${sat.id}`,
              source: host.id,
              target: sat.id,
              sourceHandle: off.sH,
              targetHandle: off.tH,
              type: 'uedge',
              data: {
                color:
                  sat.accent === 'cyan'
                    ? '#38BDF8'
                    : sat.accent === 'amber'
                    ? '#FBBF24'
                    : '#E62E2D',
              },
            });
          });
        }
      }

      setEdges([...crossCaseEdges, ...satEdges]);
      return [...dossierNodes, ...satNodes];
    });

    const expanding = isExpandActionRef.current;
    isExpandActionRef.current = false;

    setTimeout(() => {
      wakeRepulsion(expanding ? expandedCaseId : null);
      fitView({ padding: 0.14, duration: 350 });
    }, 50);
  }, [cases, expandedCaseId, arrangeMode, resetToken, crossCaseEdges, setNodes, wakeRepulsion, fitView]);

  const totals = useMemo(() => {
    const posts = cases.reduce((a, c) => a + c.nodeCount, 0);
    const likes = cases.reduce((a, c) => a + c.totalLikes, 0);
    const sources = cases.reduce((a, c) => a + c.sourceCount, 0);
    return { posts, likes, sources };
  }, [cases]);

  return (
    <div className="flex-1 h-full relative">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        nodeTypes={universeNodeTypes}
        edgeTypes={universeEdgeTypes}
        nodesDraggable={true}
        onNodeDragStart={(_, node) => {
          draggingIdRef.current = node.id;
          wakeRepulsion();
        }}
        onNodeDrag={() => {
          if (rafRef.current === null) wakeRepulsion();
        }}
        onNodeDragStop={() => {
          draggingIdRef.current = null;
          wakeRepulsion();
        }}
        onPaneClick={() => {
          if (expandedCaseId) {
            isExpandActionRef.current = true;
            setExpandedCaseId(null);
          }
        }}
        fitView
        minZoom={0.25}
        maxZoom={1.75}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} color="#1A2232" gap={32} size={1.2} />
        <Controls showInteractive={false} />
      </ReactFlow>

      {/* Bottom Floating Observatory Control Dock */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-4 px-4 py-2.5 rounded-full bg-[#101622]/92 backdrop-blur-xl border border-white/12 shadow-[0_12px_40px_rgba(0,0,0,0.65)]">
        <div className="flex items-center gap-3 text-xs text-[#94A3B8] pr-3 border-r border-white/10">
          <span className="font-semibold text-white">{cases.length} cases</span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="w-3.5 h-3.5 text-[#38BDF8]" /> {totals.posts} nodes
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#E62E2D]" /> {formatNum(totals.likes)} likes
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <Globe className="w-3.5 h-3.5 text-[#38BDF8]" /> {totals.sources} sources
          </span>
        </div>

        <div className="flex items-center gap-1 text-xs">
          <button
            onClick={() => setArrangeMode('free')}
            className={`px-3 py-1 rounded-full font-medium transition-colors cursor-pointer ${
              arrangeMode === 'free'
                ? 'bg-white/14 text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Free Canvas
          </button>
          <button
            onClick={() => setArrangeMode('timeline')}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-medium transition-colors cursor-pointer ${
              arrangeMode === 'timeline'
                ? 'bg-white/14 text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <Calendar className="w-3 h-3" /> Timeline
          </button>
          <button
            onClick={() => setArrangeMode('virality')}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-medium transition-colors cursor-pointer ${
              arrangeMode === 'virality'
                ? 'bg-white/14 text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <Flame className="w-3 h-3" /> Virality
          </button>
        </div>
      </div>
    </div>
  );
}
