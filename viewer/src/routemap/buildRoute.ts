import { currentLang } from '../i18n/i18n';
import { CASE_ANNOTATIONS, type CaseAnnotation } from '../caseAnnotations';
import type { CaseGraph, GraphNodeData } from '../types';

/**
 * Turns an exported case graph into a schematic line diagram ("plan de ligne"):
 * platforms are lanes, posts are stations placed in time order, and the route is
 * the path the story rides from its first post to the Community Note.
 */

export type LaneId = 'telegram' | 'x' | 'note' | 'press';
export type StopKind = 'telegram' | 'x' | 'press' | 'note' | 'shown';

export interface Stop {
  id: string;
  kind: StopKind;
  lane: LaneId;
  x: number;
  y: number;
  timeMs: number;
  /** True when the time is a date only (no hour). */
  dateOnly: boolean;
  name: string;
  onRoute: boolean;
  /** Distance along the route, for stops on it. */
  d: number;
  /** The post that carries the Community Note. */
  noted: boolean;
  node?: GraphNodeData;
}

export interface Leg {
  id: string;
  from: string;
  to: string;
  kind: 'line' | 'cut' | 'note';
  d: string;
  length: number;
  /** Where the leg starts and ends along the whole route. */
  d0: number;
  d1: number;
  /** Distance into this leg where the cut sign sits (cut legs only). */
  cutAt?: number;
  label: string;
  pill: { x: number; y: number } | null;
  sign?: { x: number; y: number };
}

export interface SpreadPost {
  author: string;
  text: string;
  kind: 'quote' | 'reply';
  likes: number;
  views: number;
}

export interface Spread {
  stopId: string;
  /** Number of child reactions captured in the graph sample (quotes + replies + collapsed echoes). */
  total: number;
  quotes: number;
  replies: number;
  shares: number;
  /** Real public quotes + replies from X post metrics, or total if unavailable. */
  realTotal: number;
  realReposts: number;
  realQuotes: number;
  realReplies: number;
  realLikes: number;
  realViews: number;
  avatars: string[];
  posts: SpreadPost[];
}

export interface Cite {
  from: string;
  d: string;
}

export interface Lane {
  id: LaneId;
  y: number;
  sign: string;
}

export interface RouteModel {
  caseId: string;
  title: string;
  width: number;
  height: number;
  axisY: number;
  lanes: Lane[];
  stops: Stop[];
  route: Stop[];
  legs: Leg[];
  cites: Cite[];
  spreads: Spread[];
  routeLength: number;
  journeyMs: number | null;
  platformCount: number;
  seedViews: number;
  totalViews: number;
  seedInteractions: number;
  exposureMs: number | null;
  noteText: string;
  noteSources: string[];
  sourceCount: number;
  annotation: CaseAnnotation;
  links: Record<string, string[]>;
}

const CORNER = 24;
const SIGN_W = 92;

export function timeOf(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
}

function isUnavailable(n: GraphNodeData): boolean {
  return n.kind === 'source' && (!n.text?.trim() || n.title.toLowerCase().includes('deleted or unavailable'));
}

function engagement(n: GraphNodeData): number {
  const m = n.metrics;
  return 3 * (m.quotes || 0) + 2 * (m.retweets || 0) + (m.likes || 0);
}

/** "#8" for an alias, otherwise two letters of the handle. */
export function avatarLabel(author: string): string {
  const alias = author.match(/#\s?(\d+)$/);
  if (alias) return `#${alias[1]}`;
  return author.replace(/^@/, '').slice(0, 2).toUpperCase();
}

export function displayName(n: GraphNodeData): string {
  if (n.platform === 'web') return n.author;
  if (n.author.startsWith('Compte ')) return n.author;
  return n.platform === 'x' ? `@${n.author}` : n.author;
}

/** Orthogonal path from a to b: down/up first, then across, with one rounded corner. */
function elbow(ax: number, ay: number, bx: number, by: number): string {
  if (ay === by) return `M ${ax} ${ay} L ${bx} ${by}`;
  if (ax === bx) return `M ${ax} ${ay} L ${bx} ${by}`;
  const sy = by > ay ? 1 : -1;
  const sx = bx > ax ? 1 : -1;
  const r = Math.min(CORNER, Math.abs(by - ay) / 2, Math.abs(bx - ax) / 2);
  return `M ${ax} ${ay} L ${ax} ${by - sy * r} Q ${ax} ${by} ${ax + sx * r} ${by} L ${bx} ${by}`;
}

function elbowLength(ax: number, ay: number, bx: number, by: number): number {
  if (ay === by || ax === bx) return Math.abs(bx - ax) + Math.abs(by - ay);
  const r = Math.min(CORNER, Math.abs(by - ay) / 2, Math.abs(bx - ax) / 2);
  // Two straight runs plus a quarter curve (a quadratic close to a quarter circle).
  return Math.abs(by - ay) - r + Math.abs(bx - ax) - r + (Math.PI / 2) * r * 0.97;
}

export function formatGap(ms: number): string {
  const fr = currentLang() === 'fr';
  const h = ms / 3_600_000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${fr ? h.toFixed(1).replace('.', ',') : h.toFixed(1)} h`;
  const days = h / 24;
  if (days < 60) return `${Math.round(days)} ${fr ? 'jours' : 'days'}`;
  const years = days / 365;
  if (years < 1.5) return `${Math.round(days / 30)} ${fr ? 'mois' : 'months'}`;
  return `${Math.round(years)} ${fr ? 'ans' : 'years'}`;
}

export function buildRoute(graph: CaseGraph): RouteModel {
  const annotation = CASE_ANNOTATIONS[graph.case.id] ?? {};
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  // 1. The X spine: the noted post and the chain of posts it quotes or replies to.
  const seed =
    graph.nodes.find((n) => n.role === 'seed') ||
    graph.nodes.find((n) => n.has_note && n.kind === 'post') ||
    graph.nodes.find((n) => n.kind === 'post' && n.platform === 'x');
  const chain: GraphNodeData[] = [];
  if (seed) {
    const seen = new Set([seed.id]);
    let cur = seed.id;
    for (let depth = 0; depth < 4; depth++) {
      const e = graph.edges.find(
        (ed) =>
          ed.target === cur &&
          (ed.type === 'QUOTES' || ed.type === 'REPLIES_TO') &&
          byId.get(ed.source)?.kind === 'post' &&
          byId.get(ed.source)?.platform === 'x' &&
          !seen.has(ed.source)
      );
      if (!e) break;
      const parent = byId.get(e.source)!;
      seen.add(parent.id);
      chain.unshift(parent);
      cur = parent.id;
    }
  }
  const xSpine = [...chain, ...(seed ? [seed] : [])];
  const xSpineIds = new Set(xSpine.map((n) => n.id));

  // 2. Telegram posts that are linked to the story (cited by the Note, or the record of a context cut).
  const cut = annotation.cut && byId.has(annotation.cut.fromId) && xSpineIds.has(annotation.cut.toId) ? annotation.cut : undefined;
  const linkedIds = new Set(
    graph.edges.filter((e) => e.type === 'NOTE_CITES' || e.type === 'CITES_SOURCE' || e.type === 'FORWARDED').map((e) => e.source)
  );
  const telegram = graph.nodes
    .filter((n) => n.platform === 'telegram' && n.kind === 'post' && (linkedIds.has(n.id) || n.id === cut?.fromId))
    .slice(0, 2);
  const tgOnRoute = telegram.find(
    (n) =>
      n.id === cut?.fromId ||
      graph.edges.some((e) => e.source === n.id && xSpineIds.has(e.target) && (e.type === 'CITES_SOURCE' || e.type === 'FORWARDED'))
  );

  // 3. Press: the sources the Community Note (or the spine) cites.
  const noteCited = new Set(graph.edges.filter((e) => e.type === 'NOTE_CITES').map((e) => e.source));
  const spineCited = new Set(
    graph.edges.filter((e) => e.type === 'CITES_SOURCE' && xSpineIds.has(e.target)).map((e) => e.source)
  );
  const allPress = graph.nodes.filter((n) => n.kind === 'source' && !isUnavailable(n));
  let press = allPress.filter((n) => noteCited.has(n.id) || spineCited.has(n.id));
  if (press.length === 0) press = allPress.slice(0, 1);
  const sourceCount = new Set([...press.map((n) => n.author)]).size;
  press = [...press]
    .sort((a, b) => (b.image ? 1 : 0) - (a.image ? 1 : 0) || (timeOf(b.time_iso) ?? 0) - (timeOf(a.time_iso) ?? 0))
    .filter((n, i, arr) => arr.findIndex((m) => m.author === n.author) === i)
    .slice(0, 3);

  // 4. The Community Note: written, then shown.
  const noteRaw = graph.case.note?.text ?? '';
  const noteSources = [...noteRaw.matchAll(/https?:\/\/[^\s)]+/g)].map((m) => m[0]);
  const noteText = noteRaw.replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+\s*:\s*https?:\/\/\S+/g, '').replace(/https?:\/\/\S+/g, '').replace(/\s{2,}/g, ' ').trim();
  const writtenMs = timeOf(graph.case.note?.created_iso);
  const shownMs = timeOf(graph.case.note?.first_shown_iso);

  // 5. Stops in time order.
  type Draft = Omit<Stop, 'x' | 'y' | 'd'>;
  const drafts: Draft[] = [];
  const nodeStop = (n: GraphNodeData, kind: StopKind, lane: LaneId, onRoute: boolean): Draft => ({
    id: n.id,
    kind,
    lane,
    timeMs: timeOf(n.time_iso) ?? 0,
    dateOnly: Boolean(n.time_iso?.endsWith('T00:00:00Z')),
    name: displayName(n),
    onRoute,
    noted: n.id === seed?.id,
    node: n,
  });
  telegram.forEach((n) => drafts.push(nodeStop(n, 'telegram', 'telegram', n.id === tgOnRoute?.id)));
  xSpine.forEach((n) => drafts.push(nodeStop(n, 'x', 'x', true)));
  press.forEach((n) => drafts.push(nodeStop(n, 'press', 'press', false)));
  if (seed && noteText) {
    const seedMs = timeOf(seed.time_iso) ?? 0;
    drafts.push({ id: 'note', kind: 'note', lane: 'note', timeMs: writtenMs ?? seedMs + 1, dateOnly: false, name: 'Community Note', onRoute: true, noted: false });
    if (shownMs) drafts.push({ id: 'shown', kind: 'shown', lane: 'note', timeMs: shownMs, dateOnly: false, name: 'Note shown', onRoute: true, noted: false });
  }
  // Route stops keep their story order even when timestamps tie; others sort by time.
  drafts.sort((a, b) => a.timeMs - b.timeMs);

  // 6. Lanes top to bottom; cards stand above their station (press cards hang below).
  const present = new Set(drafts.map((s) => s.lane));
  const lanes: Lane[] = [];
  let y = present.has('telegram') ? 190 : 30;
  if (present.has('telegram')) lanes.push({ id: 'telegram', y, sign: 'TELEGRAM' });
  y += 230;
  lanes.push({ id: 'x', y, sign: 'X' });
  y += 170;
  lanes.push({ id: 'note', y, sign: 'NOTE' });
  if (present.has('press')) {
    y += 76;
    lanes.push({ id: 'press', y, sign: 'PRESS' });
  }
  const laneY = (id: LaneId) => lanes.find((l) => l.id === id)!.y;
  const height = y + (present.has('press') ? 160 : 90);
  const axisY = height - 22;

  // 7. Schematic x: time order, spacing grows gently with the real gap.
  let x = SIGN_W + 90;
  const stops: Stop[] = drafts.map((s, i) => {
    if (i > 0) {
      const gapH = Math.max(0, (s.timeMs - drafts[i - 1].timeMs) / 3_600_000);
      x += 236 + Math.min(110, 26 * Math.log2(1 + gapH));
    }
    return { ...s, x, y: laneY(s.lane), d: 0 };
  });
  const width = x + 190;

  // 8. The route and its legs.
  const route = stops.filter((s) => s.onRoute);
  const legs: Leg[] = [];
  let total = 0;
  route.forEach((s, i) => {
    if (i === 0) return;
    const a = route[i - 1];
    const len = elbowLength(a.x, a.y, s.x, s.y);
    const isCut = cut && a.id === cut.fromId && s.id === cut.toId;
    const kind: Leg['kind'] = s.kind === 'note' || s.kind === 'shown' ? 'note' : isCut ? 'cut' : 'line';
    const gap = s.timeMs - a.timeMs;
    const horizontal = Math.abs(s.x - a.x);
    const leg: Leg = {
      id: `${a.id}->${s.id}`,
      from: a.id,
      to: s.id,
      kind,
      d: elbow(a.x, a.y, s.x, s.y),
      length: len,
      d0: total,
      d1: total + len,
      label: formatGap(gap),
      pill: isCut ? null : horizontal > 110 ? { x: (a.x + s.x) / 2 + (a.y === s.y ? 0 : CORNER / 2), y: s.y } : { x: a.x, y: (a.y + s.y) / 2 },
    };
    if (isCut) {
      const vy = (a.y + s.y) / 2;
      leg.sign = { x: a.x, y: vy };
      leg.cutAt = Math.abs(vy - a.y) - 34;
    }
    legs.push(leg);
    total += len;
    s.d = total;
  });

  // 9. The Note's citations, dotted green: from Telegram along its lane, from press up between the lanes.
  const cites: Cite[] = [];
  const noteStop = stops.find((s) => s.id === 'note');
  if (noteStop) {
    stops
      .filter((s) => s.kind === 'telegram' && noteCited.has(s.id))
      .forEach((s) => cites.push({ from: s.id, d: `${elbow(s.x + 18, s.y, noteStop.x, s.y)} L ${noteStop.x} ${noteStop.y - 162}` }));
    const midY = (laneY('note') + (present.has('press') ? laneY('press') : laneY('note'))) / 2;
    stops
      .filter((s) => s.kind === 'press' && noteCited.has(s.id))
      .forEach((s) => {
        const goesRight = noteStop.x > s.x;
        cites.push({
          from: s.id,
          d: `M ${s.x} ${s.y - 16} L ${s.x} ${midY + 12} Q ${s.x} ${midY} ${s.x + (goesRight ? 12 : -12)} ${midY} L ${noteStop.x + (goesRight ? -12 : 12)} ${midY} Q ${noteStop.x} ${midY} ${noteStop.x} ${midY - 12} L ${noteStop.x} ${noteStop.y + 14}`,
        });
      });
  }

  // 10. Reactions hanging under each post on the X spine.
  const spreads: Spread[] = [];
  for (const s of stops.filter((st) => st.kind === 'x')) {
    let quotes = 0;
    let replies = 0;
    let shares = 0;
    const posts: { n: GraphNodeData; kind: 'quote' | 'reply' }[] = [];
    for (const e of graph.edges) {
      if (e.source !== s.id || xSpineIds.has(e.target)) continue;
      const child = byId.get(e.target);
      if (!child) continue;
      if (child.kind === 'echo') {
        const cnt = parseInt(child.title.match(/\+(\d+)/)?.[1] ?? '0', 10);
        if (child.title.includes('replies')) replies += cnt;
        else shares += cnt;
      } else if (child.kind === 'post' && (e.type === 'QUOTES' || e.type === 'REPLIES_TO')) {
        if (e.type === 'QUOTES') quotes += 1;
        else replies += 1;
        posts.push({ n: child, kind: e.type === 'QUOTES' ? 'quote' : 'reply' });
      }
    }
    const totalReactions = quotes + replies + shares;
    if (totalReactions === 0) continue;
    const m = s.node?.metrics;
    const realReposts = m?.retweets ?? 0;
    const realQuotes = m?.quotes ?? 0;
    const realReplies = m?.replies ?? 0;
    const realLikes = m?.likes ?? 0;
    const realViews = m?.views ?? 0;
    const realResponses = realQuotes + realReplies;
    const realTotal = realResponses > 0 ? Math.max(realResponses, totalReactions) : totalReactions;
    posts.sort((a, b) => engagement(b.n) - engagement(a.n));
    spreads.push({
      stopId: s.id,
      total: totalReactions,
      quotes,
      replies,
      shares,
      realTotal,
      realReposts,
      realQuotes,
      realReplies,
      realLikes,
      realViews,
      avatars: posts.slice(0, 5).map((p) => avatarLabel(p.n.author)),
      posts: posts
        .filter((p) => (p.n.text || p.n.title).trim())
        .slice(0, 10)
        .map((p) => ({
          author: p.n.author,
          text: (p.n.text || p.n.title).trim(),
          kind: p.kind,
          likes: p.n.metrics?.likes ?? 0,
          views: p.n.metrics?.views ?? 0,
        })),
    });
  }

  // 11. What each stop connects to, for hover focus.
  const links: Record<string, string[]> = {};
  const link = (a: string, b: string) => {
    (links[a] ??= []).push(b);
    (links[b] ??= []).push(a);
  };
  legs.forEach((l) => link(l.from, l.to));
  cites.forEach((c) => link(c.from, 'note'));

  const first = route[0]?.timeMs;
  const last = route[route.length - 1]?.timeMs;
  const seedMetrics = seed?.metrics;
  const seedViews = seedMetrics?.views ?? 0;
  const totalViews = graph.nodes
    .filter((n) => n.platform === 'x' && n.kind === 'post')
    .reduce((acc, n) => acc + (n.metrics?.views ?? 0), 0);
  const seedInteractions = seedMetrics
    ? (seedMetrics.likes ?? 0) + (seedMetrics.retweets ?? 0) + (seedMetrics.quotes ?? 0) + (seedMetrics.replies ?? 0)
    : 0;
  const seedTimeMs = seed ? timeOf(seed.time_iso) : null;
  const exposureMs = seedTimeMs != null && shownMs != null && shownMs > seedTimeMs ? shownMs - seedTimeMs : null;

  return {
    caseId: graph.case.id,
    title: graph.case.title,
    width,
    height,
    axisY,
    lanes,
    stops,
    route,
    legs,
    cites,
    spreads,
    routeLength: total,
    journeyMs: first != null && last != null ? last - first : null,
    platformCount: new Set(stops.filter((s) => s.kind !== 'shown').map((s) => (s.kind === 'note' ? 'x' : s.kind))).size,
    seedViews,
    totalViews,
    seedInteractions,
    exposureMs,
    noteText,
    noteSources,
    sourceCount,
    annotation,
    links,
  };
}
