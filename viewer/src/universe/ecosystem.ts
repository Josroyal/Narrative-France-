import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import { polygonHull } from 'd3-polygon';
import { CASE_ANNOTATIONS, HERO_CASE_ID } from '../caseAnnotations';
import { buildRoute, formatGap, type RouteModel } from '../routemap/buildRoute';
import type { CaseGraph } from '../types';

/**
 * Universe: the whole ecosystem the collector has seen. Nodes are accounts and sources,
 * links are who quoted, replied to or cited whom. Curated cases are routes through it.
 * Everything here is computed from the data, so it keeps working as the data grows.
 */

export interface EcoNodeRaw {
  id: string;
  kind: 'x' | 'web' | 'telegram';
  public: boolean;
  label: string | null;
  posts: number;
  cases: string[];
  roles: string[];
  firstMs: number | null;
  followers?: number;
  synthetic: boolean;
}

export interface EcoLinkRaw {
  s: string;
  t: string;
  type: 'QUOTES' | 'REPLIES_TO' | 'CITES_SOURCE' | 'NOTE_CITES';
  w: number;
  cases: string[];
  synthetic?: boolean;
}

export interface EcoCaseRaw {
  id: string;
  path: string[];
  noteSources: string[];
  seedMs: number | null;
  noteCreatedMs: number | null;
  noteShownMs: number | null;
}

export interface EcosystemFile {
  generatedMs: number;
  nodes: EcoNodeRaw[];
  links: EcoLinkRaw[];
  cases: EcoCaseRaw[];
  meta: { accounts: number; sources: number; private: number; synthetic: number };
}

export interface EcoNode extends EcoNodeRaw {
  r: number;
  home: string;
  name: string;
  noted: boolean;
  origin: boolean;
  noteSource: boolean;
  notesBacked: number;
  recurring: boolean;
  interchange: boolean;
  degree: number;
  important: boolean;
}

export interface EcoTransferArc {
  id: string;
  hubId: string;
  caseId: string;
  kind: 'account' | 'note_source';
}

export interface EcoCase extends EcoCaseRaw {
  file: string;
  title: string;
  category: 'politics' | 'tech';
  image: string | null;
  route: RouteModel;
  hero: boolean;
  /** Telegram node the claim was cut from, when the case has a context cut. */
  cutFrom: string | null;
  correctionMs: number | null;
  views: number;
  interactions: number;
  seedMetrics: { views: number; likes: number; retweets: number; quotes: number; replies: number };
  nodeCount: number;
  noteSourcesCount: number;
  noteText: string;
}

export interface EcoRaceRow {
  id: string;
  num: string;
  file: string;
  title: string;
  image: string | null;
  seedMs: number;
  noteCreatedMs: number | null;
  noteShownMs: number | null;
  correctionMs: number | null;
  views: number;
  hasCut: boolean;
  nodeCount: number;
  noteSourcesCount: number;
  sharedActors: number;
  noteText: string;
}

export interface EcoRaceModel {
  rows: EcoRaceRow[];
  maxMs: number;
  ticksHours: number[];
  medianMs: number | null;
  within12h: number;
  totalViews: number;
}

export interface Finding {
  id: string;
  figure: string;
  text: string;
  ids: string[];
  cases: string[];
  tone?: 'note' | 'cut';
}

export interface EcoLayout {
  pos: Map<string, { x: number; y: number }>;
  hulls: { id: string; d: string; pin: { x: number; y: number } }[];
  axis: { x: number; label: string; sub: string }[];
  bounds: { x: number; y: number; w: number; h: number };
}

export interface EcoModel {
  nodes: EcoNode[];
  links: EcoLinkRaw[];
  cases: EcoCase[];
  transferArcs: EcoTransferArc[];
  race: EcoRaceModel;
  byId: Map<string, EcoNode>;
  neighbors: Map<string, Set<string>>;
  findings: Finding[];
  meta: EcosystemFile['meta'];
  network: EcoLayout;
  timeline: EcoLayout;
}

export function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(n);
}

/** Smooth a closed convex hull polygon via midpoint quadratic Bézier curves. */
function smoothClosedPath(pts: [number, number][]): string {
  if (pts.length < 3) return '';
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const m0 = mid(pts[pts.length - 1], pts[0]);
  const cmds: string[] = [`M ${m0[0].toFixed(1)} ${m0[1].toFixed(1)}`];
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const m = mid(curr, next);
    cmds.push(`Q ${curr[0].toFixed(1)} ${curr[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`);
  }
  cmds.push('Z');
  return cmds.join(' ');
}

function circlePath(cx: number, cy: number, r: number): string {
  return `M ${(cx - r).toFixed(1)} ${cy.toFixed(1)} A ${r} ${r} 0 1 0 ${(cx + r).toFixed(1)} ${cy.toFixed(1)} A ${r} ${r} 0 1 0 ${(cx - r).toFixed(1)} ${cy.toFixed(1)} Z`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

export function buildEcosystem(file: EcosystemFile, graphs: { file: string; graph: CaseGraph }[]): EcoModel {
  const graphById = new Map(graphs.map((g) => [g.graph.case.id, g]));

  // Cases: the exported route of each curated case, joined to its place in the ecosystem.
  const cases: EcoCase[] = file.cases
    .filter((c) => graphById.has(c.id))
    .map((c) => {
      const { file: f, graph } = graphById.get(c.id)!;
      const route = buildRoute(graph);
      const seed = route.stops.find((s) => s.noted)?.node;
      const cut = CASE_ANNOTATIONS[c.id]?.cut;
      const cutFrom = cut ? file.nodes.find((n) => n.kind === 'telegram' && n.cases.includes(c.id))?.id ?? null : null;
      const maxViews = graph.nodes.reduce((m, gn) => Math.max(m, gn.metrics?.views ?? 0), 0);
      const totalViews = graph.nodes
        .filter((gn) => gn.platform === 'x' && gn.kind === 'post')
        .reduce((acc, gn) => acc + (gn.metrics?.views ?? 0), 0);
      const nodeCount = file.nodes.filter((n) => !n.synthetic && n.cases.includes(c.id)).length;
      const sm = seed?.metrics;
      const seedViews = sm?.views || maxViews;
      const seedMetrics = {
        views: seedViews,
        likes: sm?.likes ?? 0,
        retweets: sm?.retweets ?? 0,
        quotes: sm?.quotes ?? 0,
        replies: sm?.replies ?? 0,
      };
      const interactions = seedMetrics.likes + seedMetrics.retweets + seedMetrics.quotes + seedMetrics.replies;
      return {
        ...c,
        file: f,
        title: graph.case.title,
        category: c.id.startsWith('tech-') ? ('tech' as const) : ('politics' as const),
        image: seed?.image ?? graph.nodes.find((n) => n.image && n.kind === 'post')?.image ?? graph.nodes.find((n) => n.image)?.image ?? null,
        route,
        hero: c.id === HERO_CASE_ID,
        cutFrom,
        correctionMs: c.seedMs && c.noteShownMs ? c.noteShownMs - c.seedMs : null,
        views: totalViews || seedViews,
        interactions,
        seedMetrics,
        nodeCount,
        noteSourcesCount: c.noteSources.length,
        noteText: route.noteText ?? '',
      };
    })
    .sort((a, b) => (a.seedMs ?? 0) - (b.seedMs ?? 0));

  const notesBacked = new Map<string, number>();
  cases.forEach((c) => c.noteSources.forEach((s) => notesBacked.set(s, (notesBacked.get(s) ?? 0) + 1)));
  const degree = new Map<string, number>();
  file.links.filter((l) => !l.synthetic).forEach((l) => {
    degree.set(l.s, (degree.get(l.s) ?? 0) + l.w);
    degree.set(l.t, (degree.get(l.t) ?? 0) + l.w);
  });
  const topDegree = [...degree.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => id);

  const nodes: EcoNode[] = file.nodes.map((n) => {
    const noted = n.roles.includes('noted');
    const origin = n.roles.includes('origin');
    const noteSource = n.roles.includes('note_source');
    const recurring = n.cases.length > 1;
    const backedCount = notesBacked.get(n.id) ?? 0;
    const interchange = !n.synthetic && ((recurring && n.kind !== 'web') || backedCount > 1);
    const r = n.synthetic
      ? 2.2
      : n.kind === 'web' ? 5.5 + Math.min(4, backedCount * 1.4) : n.kind === 'telegram' ? 8 : n.public ? 2.8 + Math.min(7, Math.max(0, Math.log10((n.followers ?? 3000) + 1) - 3) * 2.6) : 2.4;
    return {
      ...n,
      r: noted ? Math.max(r, 10) : r,
      home: n.cases[0],
      name: n.synthetic ? 'Synthetic account' : n.label ?? (n.kind === 'x' ? 'Private account' : n.id),
      noted,
      origin,
      noteSource,
      notesBacked: backedCount,
      recurring,
      interchange,
      degree: degree.get(n.id) ?? 0,
      important: !n.synthetic && (noted || origin || backedCount > 1 || (recurring && n.public) || (n.public && topDegree.includes(n.id)) || n.kind === 'telegram'),
    };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const neighbors = new Map<string, Set<string>>(nodes.map((n) => [n.id, new Set<string>()]));
  file.links.forEach((l) => {
    neighbors.get(l.s)?.add(l.t);
    neighbors.get(l.t)?.add(l.s);
  });

  const validCaseIds = new Set(cases.map((c) => c.id));
  const transferArcs: EcoTransferArc[] = [];
  nodes.forEach((n) => {
    if (!n.interchange) return;
    const kind: EcoTransferArc['kind'] = n.notesBacked > 1 && n.kind === 'web' ? 'note_source' : 'account';
    n.cases.forEach((cid) => {
      if (validCaseIds.has(cid)) {
        transferArcs.push({ id: `${n.id}|${cid}`, hubId: n.id, caseId: cid, kind });
      }
    });
  });

  const sharedByCase = new Map<string, number>();
  nodes.forEach((n) => {
    if (!n.interchange) return;
    n.cases.forEach((cid) => sharedByCase.set(cid, (sharedByCase.get(cid) ?? 0) + 1));
  });

  const caseNum = (id: string) => (id.startsWith('tech-') ? `T${Number(id.slice(5))}` : id.replace('fr-', ''));
  const raceRows: EcoRaceRow[] = cases.map((c) => ({
    id: c.id,
    num: caseNum(c.id),
    file: c.file,
    title: c.title,
    image: c.image,
    seedMs: c.seedMs ?? 0,
    noteCreatedMs: c.noteCreatedMs,
    noteShownMs: c.noteShownMs,
    correctionMs: c.correctionMs,
    views: c.views,
    hasCut: Boolean(c.cutFrom),
    nodeCount: c.nodeCount,
    noteSourcesCount: c.noteSourcesCount,
    sharedActors: sharedByCase.get(c.id) ?? 0,
    noteText: c.noteText,
  }));
  const raceDurations = raceRows.map((r) => r.correctionMs).filter((m): m is number => m != null && m > 0).sort((a, b) => a - b);
  const rawMaxMs = Math.max(12 * 3_600_000, ...raceDurations);
  const stepHours = rawMaxMs / 3_600_000 > 60 ? 24 : 12;
  const maxHours = Math.ceil(rawMaxMs / 3_600_000 / stepHours) * stepHours;
  const ticksHours: number[] = [];
  for (let h = 0; h <= maxHours; h += stepHours) ticksHours.push(h);
  const race: EcoRaceModel = {
    rows: raceRows,
    maxMs: maxHours * 3_600_000,
    ticksHours,
    medianMs: raceDurations.length ? raceDurations[Math.floor(raceDurations.length / 2)] : null,
    within12h: raceDurations.filter((ms) => ms <= 12 * 3_600_000).length,
    totalViews: raceRows.reduce((acc, r) => acc + r.views, 0),
  };

  let timelineCache: EcoLayout | undefined;
  return {
    nodes,
    links: file.links,
    cases,
    transferArcs,
    race,
    byId,
    neighbors,
    findings: findingsFor(nodes.filter((n) => !n.synthetic), cases, file.meta, nodes.filter((n) => n.synthetic).map((n) => n.id)),
    meta: file.meta,
    network: layout(nodes, file.links, cases, 'network'),
    // the timeline layout is only computed the first time someone switches to it
    get timeline() {
      return (timelineCache ??= layout(nodes, file.links, cases, 'timeline'));
    },
  };
}

/* What the map shows, stated from the data. Each finding lights its nodes on the map. */
function findingsFor(nodes: EcoNode[], cases: EcoCase[], meta: EcosystemFile['meta'], syntheticIds: string[]): Finding[] {
  const out: Finding[] = [];
  const recurring = nodes.filter((n) => n.recurring && n.kind !== 'web');
  if (recurring.length) {
    out.push({
      id: 'recurring',
      figure: String(recurring.length),
      text: 'accounts spread more than one story. They have a double ring.',
      ids: recurring.map((n) => n.id),
      cases: [...new Set(recurring.flatMap((n) => n.cases))],
    });
  }
  const backers = nodes.filter((n) => n.notesBacked > 1).sort((a, b) => b.notesBacked - a.notesBacked);
  const allSources = nodes.filter((n) => n.noteSource);
  if (allSources.length) {
    out.push({
      id: 'sources',
      figure: String(allSources.length),
      text: `sources are cited by Community Notes${backers.length ? `; ${backers.slice(0, 2).map((n) => `${n.name} backs ${n.notesBacked}`).join(', ')}` : ''}.`,
      ids: allSources.map((n) => n.id),
      cases: [...new Set(allSources.flatMap((n) => n.cases))],
      tone: 'note',
    });
  }
  const timed = cases.filter((c) => c.correctionMs != null).sort((a, b) => a.correctionMs! - b.correctionMs!);
  if (timed.length > 1) {
    const fast = timed[0];
    const slow = timed[timed.length - 1];
    out.push({
      id: 'speed',
      figure: `${formatGap(fast.correctionMs!)} – ${formatGap(slow.correctionMs!)}`,
      text: 'before a Community Note appeared, from the fastest story to the slowest.',
      ids: nodes.filter((n) => n.cases.includes(fast.id) || n.cases.includes(slow.id)).map((n) => n.id),
      cases: [fast.id, slow.id],
      tone: 'note',
    });
  }
  const loud = nodes.filter((n) => n.noted && n.public && n.followers).sort((a, b) => (b.followers ?? 0) - (a.followers ?? 0))[0];
  if (loud) {
    const loudNum = loud.home.startsWith('tech-') ? `T${Number(loud.home.slice(5))}` : loud.home.replace('fr-', '');
    out.push({
      id: 'reach',
      figure: fmtCompact(loud.followers ?? 0),
      text: `followers: the largest audience behind a noted post, ${loud.name} in case ${loudNum}.`,
      ids: nodes.filter((n) => n.cases.includes(loud.home)).map((n) => n.id),
      cases: loud.cases,
    });
  }
  const cut = cases.filter((c) => c.cutFrom);
  if (cut.length) {
    out.push({
      id: 'cut',
      figure: String(cut.length),
      text: `${cut.length === 1 ? 'story lost' : 'stories lost'} its context moving from Telegram to X.`,
      ids: cut.flatMap((c) => [c.cutFrom!, ...c.path]),
      cases: cut.map((c) => c.id),
      tone: 'cut',
    });
  }
  const realX = nodes.filter((n) => n.kind === 'x').length;
  out.push({
    id: 'private',
    figure: `${meta.private}`,
    text: `of ${realX} real X accounts are private: shown as small dots, never named.`,
    ids: nodes.filter((n) => !n.public && n.kind === 'x').map((n) => n.id),
    cases: [],
  });
  if (syntheticIds.length) {
    out.push({
      id: 'synthetic',
      figure: String(syntheticIds.length),
      text: 'synthetic accounts can fill the map to show scale. Drawn hollow and excluded from findings.',
      ids: syntheticIds,
      cases: [],
    });
  }
  return out;
}

type Sim = SimulationNodeDatum & { id: string; r: number; home: string; cases: string[]; important: boolean };

/** Where each case's neighbourhood sits: by shared accounts (network) or by date (timeline). */
function caseCentres(cases: EcoCase[], nodes: EcoNode[], mode: 'network' | 'timeline'): Map<string, { x: number; y: number }> {
  const centres = new Map<string, { x: number; y: number }>();
  if (mode === 'timeline') {
    let x = 0;
    cases.forEach((c, i) => {
      if (i > 0) {
        const days = ((c.seedMs ?? 0) - (cases[i - 1].seedMs ?? 0)) / 86_400_000;
        x += 140 + Math.min(70, 14 * Math.log2(1 + Math.max(0, days)));
      }
      centres.set(c.id, { x, y: i % 2 ? 210 : -210 });
    });
    const mid = x / 2;
    centres.forEach((p) => (p.x -= mid));
    return centres;
  }
  // Network: a small layout of the cases themselves, pulled together by the accounts they share.
  type C = SimulationNodeDatum & { id: string; r: number; category: 'politics' | 'tech' };
  // each story's room grows with its crowd, so more data spreads the map instead of piling it up
  const size = (id: string) => nodes.filter((n) => n.home === id).length;
  const cs: C[] = cases.map((c, i) => ({
    id: c.id,
    r: 70 + Math.sqrt(size(c.id)) * 11,
    category: c.category,
    x: (c.category === 'tech' ? 340 : -60) + Math.cos(i) * 260,
    y: Math.sin(i) * 260,
  }));
  const shared = new Map<string, number>();
  nodes.filter((n) => n.cases.length > 1).forEach((n) => {
    for (let i = 0; i < n.cases.length; i++)
      for (let j = i + 1; j < n.cases.length; j++) {
        const k = [n.cases[i], n.cases[j]].sort().join('|');
        shared.set(k, (shared.get(k) ?? 0) + 1);
      }
  });
  const techCases = cases.filter((c) => c.category === 'tech').map((c) => c.id).sort();
  for (let i = 0; i < techCases.length; i++) {
    for (let j = i + 1; j < techCases.length; j++) {
      const k = `${techCases[i]}|${techCases[j]}`;
      shared.set(k, Math.max(shared.get(k) ?? 0, 2));
    }
  }
  const ls = [...shared.entries()].map(([k, w]) => ({ source: k.split('|')[0], target: k.split('|')[1], w }));
  const sim = forceSimulation<C>(cs)
    .force('link', forceLink<C, SimulationLinkDatum<C> & { w: number }>(ls).id((d) => d.id).distance((l) => (l.source as C).r + (l.target as C).r + 40).strength((l) => Math.min(0.6, 0.15 * l.w)))
    .force('charge', forceManyBody<C>().strength(-1600))
    .force('x', forceX<C>((d) => (d.category === 'tech' ? 340 : -60)).strength(0.07))
    .force('y', forceY<C>(0).strength(0.09))
    .force('collide', forceCollide<C>().radius((d) => d.r + 30))
    .stop();
  for (let i = 0; i < 400; i++) sim.tick();
  // Screens are wide: spread the neighbourhoods sideways.
  cs.forEach((c) => centres.set(c.id, { x: (c.x ?? 0) * 1.3, y: (c.y ?? 0) * 0.62 }));
  return centres;
}

function layout(nodes: EcoNode[], links: EcoLinkRaw[], cases: EcoCase[], mode: 'network' | 'timeline'): EcoLayout {
  const centres = caseCentres(cases, nodes, mode);
  const target = (n: { cases: string[]; home: string }) => {
    const ps = n.cases.map((c) => centres.get(c)).filter((p): p is { x: number; y: number } => Boolean(p));
    if (!ps.length) return { x: 0, y: 0 };
    return { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length };
  };
  // Only real accounts go through the simulation, whose cost grows faster than the node count.
  // Synthetic accounts are placed directly around the account they react to.
  const real = nodes.filter((n) => !n.synthetic);
  const realIds = new Set(real.map((n) => n.id));
  const sim: Sim[] = real.map((n, i) => {
    const t = target(n);
    const a = i * 2.39996;
    return { id: n.id, r: n.r, home: n.home, cases: n.cases, important: n.important, x: t.x + Math.cos(a) * (8 + (i % 60)), y: t.y + Math.sin(a) * (8 + (i % 60)) };
  });
  const homeOf = new Map(nodes.map((n) => [n.id, n.home]));
  // Links inside a story hold its crowd together; links across stories only lean.
  const simLinks = links
    .filter((l) => realIds.has(l.s) && realIds.has(l.t))
    .map((l) => ({ source: l.s, target: l.t, same: homeOf.get(l.s) === homeOf.get(l.t) }));
  const simulation = forceSimulation<Sim>(sim)
    .force('link', forceLink<Sim, SimulationLinkDatum<Sim> & { same: boolean }>(simLinks).id((d) => d.id).distance(22).strength((l) => (l.same ? 0.35 : 0.03)))
    .force('charge', forceManyBody<Sim>().strength((d) => (d.important ? -70 : -14)).distanceMax(260))
    .force('collide', forceCollide<Sim>().radius((d) => d.r + (d.important ? 6 : 1.5)))
    .force('x', forceX<Sim>((d) => target(d).x).strength((d) => (d.cases.length > 1 ? 0.05 : 0.14)))
    .force('y', forceY<Sim>((d) => target(d).y).strength((d) => (d.cases.length > 1 ? 0.05 : 0.14)))
    .stop();
  for (let i = 0; i < 360; i++) simulation.tick();
  const pos = new Map(sim.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]));
  const parentOf = new Map<string, string>();
  links.forEach((l) => {
    if (realIds.has(l.s) && !realIds.has(l.t) && !parentOf.has(l.t)) parentOf.set(l.t, l.s);
  });
  const placed = new Map<string, number>();
  const byIdLocal = new Map(nodes.map((n) => [n.id, n]));
  nodes.forEach((n) => {
    if (!n.synthetic) return;
    const parent = parentOf.get(n.id);
    const anchor = (parent && pos.get(parent)) || target(n);
    const k = placed.get(parent ?? n.home) ?? 0;
    placed.set(parent ?? n.home, k + 1);
    const r = (parent ? byIdLocal.get(parent)!.r : 0) + 7 + 4.2 * Math.sqrt(k);
    const a = k * 2.39996;
    pos.set(n.id, { x: anchor.x + Math.cos(a) * r, y: anchor.y + Math.sin(a) * r });
  });

  // Each case's neighbourhood: a smooth contour around the accounts that belong to it alone.
  const hulls: EcoLayout['hulls'] = [];
  for (const c of cases) {
    // The shaded area follows the crowd's core, not the odd account pulled far out by a link.
    const all = nodes.filter((n) => n.home === c.id && n.cases.length === 1);
    const fallbackCentre = centres.get(c.id) ?? { x: 0, y: 0 };
    if (!all.length) {
      hulls.push({ id: c.id, d: circlePath(fallbackCentre.x, fallbackCentre.y, 44), pin: { x: fallbackCentre.x, y: fallbackCentre.y - 50 } });
      continue;
    }
    const cx0 = all.reduce((a, n) => a + pos.get(n.id)!.x, 0) / Math.max(1, all.length);
    const cy0 = all.reduce((a, n) => a + pos.get(n.id)!.y, 0) / Math.max(1, all.length);
    const dist = (n: EcoNode) => Math.hypot(pos.get(n.id)!.x - cx0, pos.get(n.id)!.y - cy0);
    const sorted = all.map(dist).sort((a, b) => a - b);
    const limit = (sorted[Math.floor(sorted.length / 2)] ?? 0) * 2.2 + 40;
    const own = all.filter((n) => dist(n) <= limit);
    const pts: [number, number][] = [];
    own.forEach((n) => {
      const p = pos.get(n.id)!;
      for (let k = 0; k < 8; k++) pts.push([p.x + Math.cos((k / 8) * Math.PI * 2) * (n.r + 18), p.y + Math.sin((k / 8) * Math.PI * 2) * (n.r + 18)]);
    });
    const hull = pts.length > 2 ? polygonHull(pts) : null;
    if (!hull) {
      hulls.push({ id: c.id, d: circlePath(cx0, cy0, 44), pin: { x: cx0, y: cy0 - 50 } });
      continue;
    }
    const top = hull.reduce((m, p) => (p[1] < m[1] ? p : m), hull[0]);
    const cx = hull.reduce((a, p) => a + p[0], 0) / hull.length;
    hulls.push({ id: c.id, d: smoothClosedPath(hull), pin: { x: cx, y: top[1] - 6 } });
  }

  const axis: EcoLayout['axis'] =
    mode === 'timeline'
      ? cases.map((c) => ({ x: centres.get(c.id)!.x, label: fmtDay(c.seedMs ?? 0), sub: String(new Date(c.seedMs ?? 0).getUTCFullYear()) }))
      : [];

  if (pos.size === 0) {
    return { pos, hulls, axis, bounds: { x: -400, y: -300, w: 800, h: 600 } };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  pos.forEach((p) => {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  });
  minY -= 110; // room for the story pins
  if (mode === 'timeline') maxY += 90;
  return { pos, hulls, axis, bounds: { x: minX - 30, y: minY - 20, w: maxX - minX + 60, h: maxY - minY + 50 } };
}
