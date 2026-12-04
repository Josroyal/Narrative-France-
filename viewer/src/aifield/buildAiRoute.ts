import { CASE_ANNOTATIONS, type CaseAnnotation } from '../caseAnnotations';
import { currentLang } from '../i18n/i18n';
import type { CaseGraph, GraphNodeData } from '../types';
import { deriveVerificationState } from './physics';
import type {
  AiAtlasData,
  AiCaseMeta,
  AiExtendedPlatform,
  AiPostLite,
  AiSignalItem,
  AiStamp,
  AiUserSubmission,
  AiVerificationState,
} from './types';

export type { AiExtendedPlatform };

export interface AiRouteStop {
  id: string;
  track: 'source' | 'target' | 'note';
  platform: AiExtendedPlatform | 'note';
  author: string;
  displayAuthor: string;
  avatar: string;
  text: string;
  headline: string | null;
  translation: string | null;
  lang: string;
  image: string | null;
  url: string | null;
  createdIso?: string | null;
  timeMs: number;
  dateOnly: boolean;
  chronologyTag?: 'prior' | 'same_day' | 'later_coverage' | 'archive';
  views: number;
  likes: number;
  retweets: number;
  replies: number;
  engagement: number;
  /** Verbatim twisted spans aggregated from all incoming bridges targeting this post. */
  twistedSpans: string[];
  /** Whether any connected bridge has a dual-model dispute (Mistral ≠ gpt-oss). */
  hasDispute: boolean;
  /** Whether this stop is the Community Note anchor or carries a deterministic Community Note. */
  noted: boolean;
  /** True when created from a live user submission via Feed a Signal. */
  isUserSubmission: boolean;
  x: number;
  y: number;
  cardWidth: number;
  bridgeIds: string[];
}

export interface AiRouteBridge {
  id: string;
  sourceId: string;
  targetId: string;
  sourcePlatform: AiExtendedPlatform;
  targetPlatform: AiExtendedPlatform;
  sourceAuthor: string;
  targetAuthor: string;
  sourceCreatedIso?: string | null;
  targetCreatedIso?: string | null;
  confidence: number;
  bgeSim: number;
  rerankScore: number;
  deltaTMs: number | null;
  relation: AiStamp;
  mediumRelation: string | null;
  largeRelation: string | null;
  disputed: boolean;
  twistedSpans: string[];
  framingShift: string;
  techniques: string[];
  vigieStatus: 'promoted' | 'sybil_blocked' | 'none';
  vigieRawVotes: number;
  vigieEffWeight: number;
  vigieK: number;
  /** Real verification state derived from Albert + Vigie (or user submission stage). */
  state: AiVerificationState;
  isUserSubmission: boolean;
  submissionStage?: AiUserSubmission['stage'];
  /** SVG cubic Bezier geometry in stage coordinates. */
  x1: number;
  y1: number;
  cx1: number;
  cy1: number;
  cx2: number;
  cy2: number;
  x2: number;
  y2: number;
  d: string;
  /** De-overlapped midpoint label anchor inside the middle AI Field corridor. */
  pillX: number;
  pillY: number;
  /** Point directly on the Bezier curve nearest to the pill (for subtle leader tick if shifted). */
  curveX: number;
  curveY: number;
}

export interface AiNoteCitation {
  fromId: string;
  d: string;
}

export interface AiRouteModel {
  caseId: string;
  caseNum: string;
  title: string;
  caseMeta: AiCaseMeta;
  annotation: CaseAnnotation;
  width: number;
  height: number;
  topLaneY: number;
  bridgeBandTop: number;
  bridgeBandBot: number;
  bridgeMidY: number;
  botLaneY: number;
  axisY: number;
  sourceStops: AiRouteStop[];
  targetStops: AiRouteStop[];
  noteStop: AiRouteStop | null;
  bridges: AiRouteBridge[];
  noteCitations: AiNoteCitation[];
  /** Total Albert bridges available in ai_atlas.json for this case. */
  totalCaseSignals: number;
  /** Default bridge spotlighted by the interactive 4-State Demo Bar. */
  defaultSpotlightId: string | null;
  /** Real counts across the visible bridges. */
  counts: {
    consensus: number;
    unverified: number;
    contested: number;
    uncertain: number;
    twisted: number;
    callsOut: number;
    userSubmitted: number;
  };
  noteText: string | null;
  noteSources: string[];
  noteDelayHours: number | null;
  /** Adjacency lookup for crisp hover focus dimming. */
  connectedByStop: Record<string, string[]>;
  /** All user submissions count on other cases so we can surface a subtle jump chip. */
  otherCaseSubmissionIds: string[];
}

export interface BuildAiRouteOptions {
  atlas: AiAtlasData;
  caseId: string;
  graph?: CaseGraph | null;
  userSubmissions?: AiUserSubmission[];
  showAll?: boolean;
  grayLow?: number;
  grayHigh?: number;
  vigieOn?: boolean;
}

export interface HighlightChunk {
  text: string;
  highlighted: boolean;
}

export const PLATFORM_LABEL: Record<AiExtendedPlatform | 'note', string> = {
  telegram: 'TELEGRAM',
  web: 'PRESS',
  x: 'X',
  instagram: 'INSTAGRAM',
  facebook: 'FACEBOOK',
  tiktok: 'TIKTOK',
  note: 'NOTE',
};

export const STAMP_LABEL: Record<AiStamp, string> = {
  TWISTED_IT: 'WORDING CHANGED',
  CALLS_IT_OUT: 'CALLS OUT',
  SAME_STORY: 'SAME STORY',
  UNRELATED: 'UNRELATED',
  UNLABELED: 'TOPIC MATCH',
};

export function semanticBadgeFor(
  relation: AiStamp,
  confidence: number,
  /** Vigie's two readings disagree: say so instead of showing one of them */
  disputed = false
): { label: string; tone: 'cut' | 'note' | 'ink' | 'muted' } {
  if (disputed) return { label: 'UNSURE', tone: 'muted' };
  if (relation === 'TWISTED_IT') return { label: 'WORDING CHANGED', tone: 'cut' };
  if (relation === 'CALLS_IT_OUT') return { label: 'CALLS OUT', tone: 'note' };
  if (relation === 'SAME_STORY') return { label: 'SAME STORY', tone: 'ink' };
  if (relation === 'UNRELATED') return { label: 'UNRELATED', tone: 'muted' };
  if (confidence < 0.55) return { label: 'WEAK TOPIC MATCH', tone: 'muted' };
  return { label: 'TOPIC MATCH', tone: 'muted' };
}

export const VERIFICATION_STATE_META: Record<
  AiVerificationState,
  { label: string; shortLabel: string; tip: string }
> = {
  uncertain: {
    label: 'Weak match',
    shortLabel: 'WEAK MATCH',
    tip: 'Narro is less than 45% sure, so it is not sent to people to check.',
  },
  unverified_ai: {
    label: 'Needs a person',
    shortLabel: 'NEEDS A PERSON',
    tip: 'Narro is fairly sure, but no person has checked it yet.',
  },
  consensus: {
    label: '✓ Confirmed',
    shortLabel: '✓ CONFIRMED',
    tip: 'Separate groups of volunteers agreed (simulated).',
  },
  contested: {
    label: '✕ Disputed',
    shortLabel: '✕ DISPUTED',
    tip: 'Volunteers or Narro’s two readings disagree, so it is not confirmed.',
  },
};

export interface ConsensusBreakdown {
  headline: string;
  detail: string;
  quorumPct: number;
  weightPct: number;
}

export function formatConsensusBreakdown(
  state: AiVerificationState,
  rawVotes: number,
  effWeight: number,
  clustersReached: number,
  isSybil: boolean,
  disputed: boolean,
  isPreview = false
): ConsensusBreakdown {
  if (state === 'consensus') {
    const k = clustersReached >= 3 ? clustersReached : 3;
    const raw = !isPreview && rawVotes > 0 ? rawVotes : 12;
    const eff = !isPreview && effWeight > 0 ? effWeight : 12;
    const quorumPct = Math.min(100, Math.round((k / 3) * 100));
    const weightPct = raw > 0 ? Math.round((eff / raw) * 100) : 100;
    const effLabel = Number.isInteger(eff) ? String(eff) : eff.toFixed(1);
    return {
      quorumPct,
      weightPct,
      headline: `Confirmed by ${k} separate volunteer groups (simulated)`,
      detail: `${effLabel} of ${raw} simulated votes counted`,
    };
  }
  if (state === 'contested') {
    if (isSybil || !disputed || isPreview) {
      const k = Math.max(1, clustersReached || 1);
      const raw = !isPreview && rawVotes > 0 ? rawVotes : 200;
      const eff = !isPreview && effWeight > 0 ? effWeight : 1;
      const quorumPct = Math.round((k / 3) * 100);
      const weightPct = raw > 0 ? Math.round((eff / raw) * 1000) / 10 : 0.5;
      return {
        quorumPct,
        weightPct,
        headline: 'Blocked: looks like a fake-account attack (simulated)',
        detail: `${raw} coordinated votes counted as ${eff.toFixed(1)}`,
      };
    }
    return {
      quorumPct: 0,
      weightPct: 0,
      headline: 'Narro’s two readings disagree',
      detail: 'No person has checked it yet.',
    };
  }
  if (state === 'uncertain') {
    return {
      quorumPct: 0,
      weightPct: 0,
      headline: 'Too weak to show to people',
      detail: 'Kept back unless another source backs it up.',
    };
  }
  return {
    quorumPct: 0,
    weightPct: 0,
    headline: 'Not checked by people yet',
    detail: 'Narro suggested this link. Three volunteer groups need to check it.',
  };
}

/** Detects whether a social post begins with a reply mention (raw alias or scrubbed) without exposing private handles. */
export function isReplyPost(text: string | null | undefined): boolean {
  if (!text) return false;
  return /^(?:@Compte\s+X\s+#\d+|@[A-Za-z0-9_]{2,30}\b|\[Compte\s+X\s+#\d+\]|\[compte\])/i.test(
    text.trim()
  );
}

const TOP_LANE_Y = 204;
const BRIDGE_BAND_TOP = 222;
const BRIDGE_BAND_BOT = 386;
const BRIDGE_MID_Y = (BRIDGE_BAND_TOP + BRIDGE_BAND_BOT) / 2;
const BOT_LANE_Y = 404;
const AXIS_Y = 678;
const STAGE_HEIGHT = 710;
const LEFT_RAIL_X = 92;

/** Strips raw model dispute bracket annotations so editorial prose reads cleanly. */
export function cleanFramingShift(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\s*\[Model dispute:[^\]]*\]\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Sanitizes LLM prompt leakage ("Post A" / "Post B") into actual display labels. */
export function humanizeFramingShift(
  raw: string | null | undefined,
  sourceLabel: string,
  targetLabel: string
): string {
  const cleaned = cleanFramingShift(raw);
  if (!cleaned) return '';
  return cleaned
    .replace(/\bPost A['’]s\b/gi, `${sourceLabel}'s`)
    .replace(/\bPost B['’]s\b/gi, `${targetLabel}'s`)
    .replace(/\bPost A\b/gi, sourceLabel)
    .replace(/\bPost B\b/gi, targetLabel)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function avatarMonogram(author: string): string {
  const alias = author.match(/#\s?(\d+)$/);
  if (alias) return `#${alias[1]}`;
  const clean = author.replace(/^@/, '').replace(/^www\./i, '').trim();
  return clean.slice(0, 2).toUpperCase() || '??';
}

export function formatDisplayAuthor(author: string, platform: AiExtendedPlatform | 'note'): string {
  if (platform === 'note') return 'Community Note';
  if (platform === 'web') return author.replace(/^www\./i, '');
  if (author.startsWith('Compte ')) return author;
  if (platform === 'x' || platform === 'instagram' || platform === 'tiktok') {
    return author.startsWith('@') ? author : `@${author}`;
  }
  return author;
}

export function formatTimeLag(deltaMs: number | null): string | null {
  if (deltaMs == null || !Number.isFinite(deltaMs)) return null;
  const abs = Math.abs(deltaMs);
  if (abs < 60_000) return '< 1 min';
  const mins = Math.round(abs / 60_000);
  if (mins < 60) return `${mins} min`;
  const hrs = abs / 3_600_000;
  if (hrs < 48) return `${hrs.toFixed(1)} h`;
  const days = Math.round(hrs / 24);
  if (days < 60) return `${days} d`;
  const months = Math.round(days / 30);
  if (months < 18) return `${months} mo`;
  return `${Math.round(days / 365)} yr`;
}

export function formatShortUtc(ms: number, dateOnly = false): string {
  if (!ms || !Number.isFinite(ms)) return 'Undated';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const d = new Date(ms);
  const base = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  if (dateOnly) return base;
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${base} · ${hh}:${mm}`;
}

export function formatAxisUtc(ms: number, dateOnly = false): string {
  if (!ms || !Number.isFinite(ms)) return 'Undated';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const d = new Date(ms);
  const day = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  if (dateOnly) return `${day} ${d.getUTCFullYear()}`;
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${day} ${hh}:${mm}`;
}

export interface EditorialTimeGap {
  label: string;
  isNonCausal: boolean;
  isArchive: boolean;
}

export function formatEditorialTimeGap(
  sourceIso: string | null | undefined,
  targetIso: string | null | undefined,
  deltaMs: number | null
): EditorialTimeGap | null {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const srcDateOnly = Boolean(sourceIso?.endsWith('T00:00:00Z'));
  const srcMs = sourceIso ? Date.parse(sourceIso) : NaN;
  const tgtMs = targetIso ? Date.parse(targetIso) : NaN;

  if (
    srcDateOnly &&
    sourceIso &&
    targetIso &&
    sourceIso.slice(0, 10) === targetIso.slice(0, 10)
  ) {
    return { label: 'Same-day coverage', isNonCausal: true, isArchive: false };
  }

  const resolvedDelta =
    deltaMs != null && Number.isFinite(deltaMs)
      ? deltaMs
      : !Number.isNaN(srcMs) && !Number.isNaN(tgtMs)
        ? tgtMs - srcMs
        : null;

  if (resolvedDelta == null || !Number.isFinite(resolvedDelta)) return null;

  if (resolvedDelta < -60_000) {
    return { label: 'Published after post', isNonCausal: true, isArchive: false };
  }

  const abs = Math.abs(resolvedDelta);
  if (abs >= 365 * 86_400_000) {
    if (!Number.isNaN(srcMs)) {
      const sd = new Date(srcMs);
      return {
        label: `Archive · ${MONTHS[sd.getUTCMonth()]} ${sd.getUTCFullYear()}`,
        isNonCausal: false,
        isArchive: true,
      };
    }
    const yrs = (abs / (365 * 86_400_000)).toFixed(1);
    return { label: `${yrs} yr earlier`, isNonCausal: false, isArchive: true };
  }

  if (abs < 60_000) {
    return { label: srcDateOnly ? 'Same-day coverage' : 'Same time', isNonCausal: srcDateOnly, isArchive: false };
  }
  const mins = Math.round(abs / 60_000);
  if (mins < 60) {
    return { label: `+${mins}m later`, isNonCausal: false, isArchive: false };
  }
  const hrs = Math.round((mins / 60) * 10) / 10;
  if (hrs < 48) {
    return { label: `+${hrs}h later`, isNonCausal: false, isArchive: false };
  }
  const days = Math.round(abs / 86_400_000);
  if (days < 60) {
    return { label: `+${days}d later`, isNonCausal: false, isArchive: false };
  }
  const months = Math.round(days / 30);
  return { label: `+${months} mo later`, isNonCausal: false, isArchive: false };
}

export function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString(currentLang() === 'fr' ? 'fr-FR' : 'en-US');
}

function normalizeForMatch(s: string): string {
  return s.toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"').replace(/\u00A0/g, ' ');
}

/**
 * Returns a clean card excerpt windowed around the first verbatim twisted_span
 * when the span starts deep in the post, so card clamping never hides highlighted twists.
 */
export function excerptAroundSpans(text: string, spans: string[], maxLeadChars = 72): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean || !spans || spans.length === 0) return clean;
  const normText = normalizeForMatch(clean);
  let earliest = Infinity;
  for (const sp of spans) {
    const trimmed = sp.trim();
    if (trimmed.length < 3) continue;
    const idx = normText.indexOf(normalizeForMatch(trimmed));
    if (idx !== -1 && idx < earliest) earliest = idx;
  }
  if (!Number.isFinite(earliest) || earliest <= maxLeadChars) return clean;
  let start = Math.max(0, earliest - 34);
  if (start > 0) {
    const spaceIdx = clean.indexOf(' ', start);
    if (spaceIdx !== -1 && spaceIdx < earliest - 4) start = spaceIdx + 1;
    return `…${clean.slice(start)}`;
  }
  return clean;
}

/** Splits post text into plain and highlighted chunks matching verbatim Albert `twisted_spans`. */
export function highlightTwistedSpans(text: string, spans: string[]): HighlightChunk[] {
  if (!text || !spans || spans.length === 0) return [{ text, highlighted: false }];
  const normText = normalizeForMatch(text);
  const ranges: Array<[number, number]> = [];

  for (const rawSpan of spans) {
    const clean = rawSpan.trim();
    if (clean.length < 3) continue;
    const normSpan = normalizeForMatch(clean);
    let idx = normText.indexOf(normSpan);
    while (idx !== -1) {
      ranges.push([idx, idx + normSpan.length]);
      idx = normText.indexOf(normSpan, idx + normSpan.length);
    }
  }

  if (ranges.length === 0) return [{ text, highlighted: false }];
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);

  const merged: Array<[number, number]> = [];
  for (const r of ranges) {
    const prev = merged[merged.length - 1];
    if (!prev || r[0] > prev[1]) {
      merged.push([r[0], r[1]]);
    } else if (r[1] > prev[1]) {
      prev[1] = r[1];
    }
  }

  const out: HighlightChunk[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) out.push({ text: text.slice(cursor, start), highlighted: false });
    out.push({ text: text.slice(start, end), highlighted: true });
    cursor = end;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor), highlighted: false });
  return out;
}

function parseIsoMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
}

function evalCubic(
  x1: number,
  y1: number,
  cx1: number,
  cy1: number,
  cx2: number,
  cy2: number,
  x2: number,
  y2: number,
  t: number
): { x: number; y: number } {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * x1 + 3 * uu * t * cx1 + 3 * u * tt * cx2 + ttt * x2,
    y: uuu * y1 + 3 * uu * t * cy1 + 3 * u * tt * cy2 + ttt * y2,
  };
}

function signalEditorialPriority(s: AiSignalItem): number {
  let score = 0;
  if (s.relation === 'TWISTED_IT') score += 1000;
  else if (s.relation === 'CALLS_IT_OUT') score += 820;
  else if (s.relation === 'SAME_STORY') score += 620;
  else if (s.relation === 'UNLABELED') score += 320;
  else score += 140;

  if (s.vigieStatus === 'promoted') score += 280;
  if (s.vigieStatus === 'sybil_blocked') score += 260;
  if (s.disputed) score += 210;
  if (s.twistedSpans.length > 0) score += 180;
  score += Math.min(120, Math.log10(Math.max(10, s.impactScore)) * 22);
  score += s.confidence * 60;
  return score;
}

function selectCuratedSignals(
  signals: AiSignalItem[],
  grayLow: number,
  grayHigh: number,
  vigieOn: boolean
): AiSignalItem[] {
  if (signals.length <= 5) return signals.slice();
  const MAX_TARGETS = 5;
  const MAX_BRIDGES = 6;
  const picked = new Map<string, AiSignalItem>();
  const usedTargets = new Set<string>();

  const canAdd = (s: AiSignalItem): boolean => {
    if (picked.has(s.id) || picked.size >= MAX_BRIDGES) return false;
    if (!usedTargets.has(s.targetId) && usedTargets.size >= MAX_TARGETS) return false;
    return true;
  };
  const add = (s: AiSignalItem): boolean => {
    if (!canAdd(s)) return false;
    picked.set(s.id, s);
    usedTargets.add(s.targetId);
    return true;
  };

  const sorted = signals.slice().sort((a, b) => signalEditorialPriority(b) - signalEditorialPriority(a));
  const stateOf = (s: AiSignalItem) => deriveVerificationState(s, grayLow, grayHigh, vigieOn);
  const hasState = (st: AiVerificationState) => Array.from(picked.values()).some((s) => stateOf(s) === st);

  // 1. Prioritize distinct TWISTED_IT targets first (up to 2 so all 4 states still have room)
  let twistTargets = 0;
  for (const s of sorted) {
    if (s.relation === 'TWISTED_IT' && !usedTargets.has(s.targetId) && twistTargets < 2) {
      if (add(s)) twistTargets++;
    }
  }

  // 2. Guarantee representation of every verification state present in this case
  const stateOrder: AiVerificationState[] = ['contested', 'consensus', 'unverified_ai', 'uncertain'];
  for (const st of stateOrder) {
    if (hasState(st)) continue;
    const cand =
      sorted.find((s) => stateOf(s) === st && !usedTargets.has(s.targetId) && canAdd(s)) ??
      sorted.find((s) => stateOf(s) === st && canAdd(s));
    if (cand) add(cand);
  }

  // 3. Fill remaining target slots up to MAX_TARGETS preferring CALLS_IT_OUT, TWISTED_IT, and high-impact posts
  for (const s of sorted) {
    if (usedTargets.size >= MAX_TARGETS) break;
    if (!usedTargets.has(s.targetId)) add(s);
  }

  // 4. Allow one high-signal cross-source bridge onto an already-selected target (e.g. CALLS_IT_OUT)
  for (const s of sorted) {
    if (picked.size >= MAX_BRIDGES) break;
    if (usedTargets.has(s.targetId) && (s.relation === 'CALLS_IT_OUT' || s.relation === 'TWISTED_IT')) {
      add(s);
    }
  }

  return Array.from(picked.values());
}

function cleanHeadline(rawTitle: string | undefined, fallbackText: string): string | null {
  if (rawTitle && rawTitle.trim()) {
    return rawTitle.replace(/\s+-\s+[^-]+$/, '').trim();
  }
  const firstLine = fallbackText.split('\n')[0]?.trim();
  if (firstLine && firstLine.length <= 140) return firstLine;
  return null;
}

export function buildAiRoute(options: BuildAiRouteOptions): AiRouteModel {
  const {
    atlas,
    caseId,
    graph = null,
    userSubmissions = [],
    showAll = false,
    grayLow = atlas.meta.triageThresholds?.grayLow ?? 0.45,
    grayHigh = atlas.meta.triageThresholds?.grayHigh ?? 0.8,
    vigieOn = true,
  } = options;

  const caseMeta = atlas.cases.find((c) => c.id === caseId) ?? atlas.cases[0];
  const activeCaseId = caseMeta.id;
  const annotation = CASE_ANNOTATIONS[activeCaseId] ?? {};

  const postMap = new Map<string, AiPostLite>();
  for (const p of atlas.posts) postMap.set(p.id, p);

  const graphNodeMap = new Map<string, GraphNodeData>();
  if (graph && graph.case.id === activeCaseId) {
    for (const n of graph.nodes) graphNodeMap.set(n.id, n);
  }

  const allCaseSignals = atlas.signals.filter((s) => s.caseId === activeCaseId);
  const chosenSignals = showAll
    ? allCaseSignals.slice().sort((a, b) => signalEditorialPriority(b) - signalEditorialPriority(a))
    : selectCuratedSignals(allCaseSignals, grayLow, grayHigh, vigieOn);

  const caseSubs = userSubmissions.filter((sub) => sub.caseId === activeCaseId);
  const otherCaseSubmissionIds = userSubmissions
    .filter((sub) => sub.caseId !== activeCaseId)
    .map((sub) => sub.caseId);

  // Build unified bridge specs (real Albert signals + live user submissions)
  interface RawBridgeSpec {
    id: string;
    sourceId: string;
    targetId: string;
    sourcePlatform: AiExtendedPlatform;
    targetPlatform: AiExtendedPlatform;
    sourceAuthor: string;
    targetAuthor: string;
    confidence: number;
    bgeSim: number;
    rerankScore: number;
    deltaTMs: number | null;
    relation: AiStamp;
    mediumRelation: string | null;
    largeRelation: string | null;
    disputed: boolean;
    twistedSpans: string[];
    framingShift: string;
    techniques: string[];
    vigieStatus: 'promoted' | 'sybil_blocked' | 'none';
    vigieRawVotes: number;
    vigieEffWeight: number;
    vigieK: number;
    state: AiVerificationState;
    isUserSubmission: boolean;
    submissionStage?: AiUserSubmission['stage'];
    sourceTextOverride?: string;
    sourceUrlOverride?: string;
    targetTextOverride?: string;
  }

  const rawBridges: RawBridgeSpec[] = chosenSignals.map((s) => {
    const srcDisp = formatDisplayAuthor(s.sourceAuthor, s.sourcePlatform);
    const tgtDisp = formatDisplayAuthor(s.targetAuthor, s.targetPlatform);
    return {
      id: s.id,
      sourceId: s.sourceId,
      targetId: s.targetId,
      sourcePlatform: s.sourcePlatform,
      targetPlatform: s.targetPlatform,
      sourceAuthor: s.sourceAuthor,
      targetAuthor: s.targetAuthor,
      confidence: s.confidence,
      bgeSim: s.bgeSim,
      rerankScore: s.rerankScore,
      deltaTMs: s.deltaTMs,
      relation: s.relation,
      mediumRelation: s.mediumRelation,
      largeRelation: s.largeRelation,
      disputed: s.disputed,
      twistedSpans: s.twistedSpans,
      framingShift: humanizeFramingShift(s.framingShift, srcDisp, tgtDisp),
      techniques: s.techniques,
      vigieStatus: s.vigieStatus,
      vigieRawVotes: s.vigieRawVotes,
      vigieEffWeight: s.vigieEffWeight,
      vigieK: s.vigieK,
      state: deriveVerificationState(s, grayLow, grayHigh, vigieOn),
      isUserSubmission: false,
    };
  });

  caseSubs.forEach((sub, idx) => {
    const srcId = `user:src:${sub.id}`;
    const tgtId = `user:tgt:${sub.id}`;
    const srcDisp = formatDisplayAuthor(sub.sourceAuthor, sub.sourcePlatform);
    const tgtDisp = formatDisplayAuthor(sub.targetAuthor, sub.targetPlatform);
    rawBridges.push({
      id: `USER:${sub.id}`,
      sourceId: srcId,
      targetId: tgtId,
      sourcePlatform: sub.sourcePlatform,
      targetPlatform: sub.targetPlatform,
      sourceAuthor: sub.sourceAuthor,
      targetAuthor: sub.targetAuthor,
      confidence: sub.confidence,
      bgeSim: sub.bgeSim,
      rerankScore: sub.confidence,
      deltaTMs: (idx + 1) * 3_600_000,
      relation: sub.twistedSpans.length > 0 ? 'TWISTED_IT' : 'SAME_STORY',
      mediumRelation: sub.twistedSpans.length > 0 ? 'TWISTED_IT' : 'SAME_STORY',
      largeRelation: sub.verificationState === 'contested' ? 'UNRELATED' : sub.twistedSpans.length > 0 ? 'TWISTED_IT' : 'SAME_STORY',
      disputed: sub.verificationState === 'contested' && sub.rawVotes < 50,
      twistedSpans: sub.twistedSpans,
      framingShift: humanizeFramingShift(sub.framingShift, srcDisp, tgtDisp),
      techniques: ['Live multi-platform feed'],
      vigieStatus:
        sub.verificationState === 'consensus'
          ? 'promoted'
          : sub.verificationState === 'contested'
            ? 'sybil_blocked'
            : 'none',
      vigieRawVotes: sub.rawVotes,
      vigieEffWeight: sub.effWeight,
      vigieK: sub.clustersReached,
      state: sub.verificationState,
      isUserSubmission: true,
      submissionStage: sub.stage,
      sourceTextOverride: sub.sourceText,
      sourceUrlOverride: sub.sourceUrl,
      targetTextOverride: sub.targetText,
    });
  });

  // Collect unique top-track sources and bottom-track targets
  const sourceIds = new Set<string>();
  const targetIds = new Set<string>();
  const targetSpans = new Map<string, Set<string>>();
  const targetDisputed = new Map<string, boolean>();
  const bridgeMapByStop = new Map<string, string[]>();

  for (const b of rawBridges) {
    sourceIds.add(b.sourceId);
    targetIds.add(b.targetId);
    if (!targetSpans.has(b.targetId)) targetSpans.set(b.targetId, new Set());
    for (const sp of b.twistedSpans) targetSpans.get(b.targetId)!.add(sp);
    if (b.disputed) targetDisputed.set(b.targetId, true);
    if (!bridgeMapByStop.has(b.sourceId)) bridgeMapByStop.set(b.sourceId, []);
    bridgeMapByStop.get(b.sourceId)!.push(b.id);
    if (!bridgeMapByStop.has(b.targetId)) bridgeMapByStop.set(b.targetId, []);
    bridgeMapByStop.get(b.targetId)!.push(b.id);
  }

  const seedGraphNode =
    graph && graph.case.id === activeCaseId
      ? graph.nodes.find((n) => n.role === 'seed' || (n.has_note && n.kind === 'post'))
      : undefined;

  const makeStop = (
    id: string,
    track: 'source' | 'target',
    fallbackPlatform: AiExtendedPlatform,
    fallbackAuthor: string,
    overrideText?: string,
    overrideUrl?: string,
    isUserSubmission = false
  ): AiRouteStop => {
    const p = postMap.get(id);
    const gn = graphNodeMap.get(id);
    const platform: AiExtendedPlatform = p?.platform ?? fallbackPlatform;
    const author = p?.author ?? gn?.author ?? fallbackAuthor;
    const rawText = (overrideText ?? gn?.text ?? p?.text ?? gn?.title ?? '').trim();
    const iso = p?.createdIso ?? gn?.time_iso ?? null;
    const timeMs = parseIsoMs(iso) ?? (isUserSubmission ? Date.now() : 0);
    const dateOnly = Boolean(iso?.endsWith('T00:00:00Z'));
    const image = p?.image ?? gn?.image ?? null;
    const url = overrideUrl ?? gn?.url ?? null;
    const spans = Array.from(targetSpans.get(id) ?? []);
    const hasDispute = Boolean(targetDisputed.get(id));
    const views = Math.max(p?.views ?? 0, gn?.metrics?.views ?? 0);
    const likes = Math.max(p?.likes ?? 0, gn?.metrics?.likes ?? 0);
    const retweets = Math.max(p?.retweets ?? 0, gn?.metrics?.retweets ?? 0);
    const replies = Math.max(p?.replies ?? 0, gn?.metrics?.replies ?? 0);
    const engagement = p?.engagement ?? likes + 2 * retweets;
    const lang = annotation.langs?.[id] ?? (/[а-яА-ЯёЁ]{4,}/.test(rawText) ? 'ru' : 'fr');
    const translation = annotation.translations?.[id] ?? null;
    const cardWidth =
      track === 'source'
        ? platform === 'telegram'
          ? showAll ? 268 : 254
          : showAll ? 256 : 242
        : showAll
          ? spans.length > 0 || image
            ? 248
            : 236
          : 208;

    return {
      id,
      track,
      platform,
      author,
      displayAuthor: formatDisplayAuthor(author, platform),
      avatar: avatarMonogram(author),
      text: rawText,
      headline: platform === 'web' ? cleanHeadline(gn?.title, rawText) : null,
      translation,
      lang,
      image,
      url,
      createdIso: iso,
      timeMs,
      dateOnly,
      views,
      likes,
      retweets,
      replies,
      engagement,
      twistedSpans: spans,
      hasDispute,
      noted: Boolean(gn?.has_note || (seedGraphNode && seedGraphNode.id === id)),
      isUserSubmission,
      x: 0,
      y: track === 'source' ? TOP_LANE_Y : BOT_LANE_Y,
      cardWidth,
      bridgeIds: bridgeMapByStop.get(id) ?? [],
    };
  };

  const targetDrafts: AiRouteStop[] = [];
  for (const tid of targetIds) {
    const sample = rawBridges.find((b) => b.targetId === tid)!;
    targetDrafts.push(
      makeStop(
        tid,
        'target',
        sample.targetPlatform,
        sample.targetAuthor,
        sample.targetTextOverride,
        undefined,
        sample.isUserSubmission
      )
    );
  }

  // Sort bottom targets chronologically (user submissions right-aligned at the end of real posts)
  targetDrafts.sort((a, b) => {
    if (a.isUserSubmission !== b.isUserSubmission) return a.isUserSubmission ? 1 : -1;
    if (a.timeMs && b.timeMs && a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
    return b.engagement - a.engagement;
  });

  // Assign crisp horizontal coordinates along bottom track (curated fits cleanly <= 1430px!)
  const BOT_STEP = showAll ? 266 : 220;
  let curX = LEFT_RAIL_X + (showAll ? 142 : 112);
  const targetStops: AiRouteStop[] = targetDrafts.map((st, idx) => {
    const x = idx === 0 ? curX : curX + BOT_STEP;
    curX = x;
    return { ...st, x, y: BOT_LANE_Y };
  });

  // Optional Community Note benchmark stop at the end of the bottom line
  const noteRaw = graph?.case.id === activeCaseId ? graph.case.note?.text ?? caseMeta.noteText : caseMeta.noteText;
  const noteSources = noteRaw ? [...noteRaw.matchAll(/https?:\/\/[^\s)]+/g)].map((m) => m[0]) : [];
  const cleanNoteText = noteRaw
    ? noteRaw
        .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+\s*:\s*https?:\/\/\S+/g, '')
        .replace(/https?:\/\/\S+/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
    : null;

  let noteStop: AiRouteStop | null = null;
  if (cleanNoteText) {
    const noteStep = showAll ? 254 : 210;
    const noteCardW = showAll ? 228 : 194;
    const noteX = (targetStops.length > 0 ? curX : LEFT_RAIL_X + 112) + noteStep;
    const noteTimeMs =
      parseIsoMs(graph?.case.id === activeCaseId ? graph.case.note?.created_iso : null) ??
      (targetStops.length > 0 ? targetStops[targetStops.length - 1].timeMs + (caseMeta.noteDelayHours ?? 6) * 3_600_000 : 0);
    noteStop = {
      id: 'ai-note-benchmark',
      track: 'note',
      platform: 'note',
      author: 'Community Note',
      displayAuthor: 'Community Note',
      avatar: 'CN',
      text: cleanNoteText,
      headline: 'Human Community Note benchmark',
      translation: annotation.translations?.note ?? null,
      lang: annotation.langs?.note ?? 'fr',
      image: null,
      url: noteSources[0] ?? null,
      timeMs: noteTimeMs,
      dateOnly: false,
      views: 0,
      likes: 0,
      retweets: 0,
      replies: 0,
      engagement: 0,
      twistedSpans: [],
      hasDispute: false,
      noted: true,
      isUserSubmission: false,
      x: noteX,
      y: BOT_LANE_Y,
      cardWidth: noteCardW,
      bridgeIds: [],
    };
    curX = noteX;
  }

  const targetById = new Map(targetStops.map((s) => [s.id, s]));

  // Build top-track source stops with barycenter X over their connected targets, then de-overlap cleanly
  const sourceDrafts: Array<AiRouteStop & { desiredX: number }> = [];
  for (const sid of sourceIds) {
    const sample = rawBridges.find((b) => b.sourceId === sid)!;
    const st = makeStop(
      sid,
      'source',
      sample.sourcePlatform,
      sample.sourceAuthor,
      sample.sourceTextOverride,
      sample.sourceUrlOverride,
      sample.isUserSubmission
    );
    const connectedTargets = rawBridges
      .filter((b) => b.sourceId === sid)
      .map((b) => targetById.get(b.targetId))
      .filter((t): t is AiRouteStop => Boolean(t));
    const desiredX =
      connectedTargets.length > 0
        ? connectedTargets.reduce((acc, t) => acc + t.x, 0) / connectedTargets.length
        : LEFT_RAIL_X + 150;
    sourceDrafts.push({ ...st, desiredX });
  }

  sourceDrafts.sort((a, b) => a.desiredX - b.desiredX || a.timeMs - b.timeMs);

  const SRC_MIN_GAP = showAll ? 284 : 264;
  const minSrcX = LEFT_RAIL_X + (showAll ? 146 : 134);
  const placedSrcX: number[] = [];
  for (let i = 0; i < sourceDrafts.length; i++) {
    let x = Math.max(minSrcX, sourceDrafts[i].desiredX);
    if (i > 0 && x < placedSrcX[i - 1] + SRC_MIN_GAP) {
      x = placedSrcX[i - 1] + SRC_MIN_GAP;
    }
    placedSrcX.push(x);
  }
  const earliestTargetMs =
    targetStops.reduce((min, t) => (t.timeMs > 0 && t.timeMs < min ? t.timeMs : min), Infinity);

  const sourceStops: AiRouteStop[] = sourceDrafts.map(({ desiredX: _dx, ...st }, i) => {
    const connTargets = rawBridges
      .filter((b) => b.sourceId === st.id)
      .map((b) => targetById.get(b.targetId))
      .filter((t): t is AiRouteStop => Boolean(t));
    let chronologyTag: AiRouteStop['chronologyTag'] = 'prior';
    if (st.timeMs > 0 && Number.isFinite(earliestTargetMs)) {
      const refTgtMs = connTargets.length > 0
        ? connTargets.reduce((min, t) => (t.timeMs > 0 && t.timeMs < min ? t.timeMs : min), earliestTargetMs)
        : earliestTargetMs;
      if (st.createdIso && connTargets.some((t) => t.createdIso && st.dateOnly && t.createdIso.slice(0, 10) === st.createdIso!.slice(0, 10))) {
        chronologyTag = 'same_day';
      } else if (refTgtMs - st.timeMs >= 365 * 86_400_000) {
        chronologyTag = 'archive';
      } else if (st.timeMs > refTgtMs + 60_000) {
        chronologyTag = 'later_coverage';
      }
    }
    return {
      ...st,
      chronologyTag,
      x: placedSrcX[i],
      y: TOP_LANE_Y,
    };
  });
  const sourceById = new Map(sourceStops.map((s) => [s.id, s]));

  const maxBotEdge = noteStop
    ? noteStop.x + noteStop.cardWidth / 2
    : targetStops.length > 0
      ? targetStops[targetStops.length - 1].x + targetStops[targetStops.length - 1].cardWidth / 2
      : LEFT_RAIL_X + 320;
  const maxSrcEdge =
    sourceStops.length > 0
      ? sourceStops[sourceStops.length - 1].x + sourceStops[sourceStops.length - 1].cardWidth / 2
      : LEFT_RAIL_X + 320;
  const width = Math.max(1180, Math.ceil(Math.max(maxBotEdge, maxSrcEdge) + 22));

  // Port spreading for multi-wire stations so curves depart/land cleanly without stacking
  const outBySource = new Map<string, RawBridgeSpec[]>();
  const inByTarget = new Map<string, RawBridgeSpec[]>();
  for (const b of rawBridges) {
    if (!outBySource.has(b.sourceId)) outBySource.set(b.sourceId, []);
    outBySource.get(b.sourceId)!.push(b);
    if (!inByTarget.has(b.targetId)) inByTarget.set(b.targetId, []);
    inByTarget.get(b.targetId)!.push(b);
  }
  for (const list of outBySource.values()) {
    list.sort((a, b) => (targetById.get(a.targetId)?.x ?? 0) - (targetById.get(b.targetId)?.x ?? 0));
  }
  for (const list of inByTarget.values()) {
    list.sort((a, b) => (sourceById.get(a.sourceId)?.x ?? 0) - (sourceById.get(b.sourceId)?.x ?? 0));
  }

  // Construct cubic Bezier bridges + stagger initial pill anchors
  const bridges: AiRouteBridge[] = rawBridges.map((b) => {
    const src = sourceById.get(b.sourceId)!;
    const tgt = targetById.get(b.targetId)!;
    const outList = outBySource.get(b.sourceId) ?? [b];
    const inList = inByTarget.get(b.targetId) ?? [b];
    const outIdx = outList.indexOf(b);
    const inIdx = inList.indexOf(b);

    const outSpread = outList.length > 1 ? ((outIdx / (outList.length - 1)) - 0.5) * Math.min(28, (outList.length - 1) * 7) : 0;
    const inSpread = inList.length > 1 ? ((inIdx / (inList.length - 1)) - 0.5) * Math.min(24, (inList.length - 1) * 10) : 0;

    const x1 = src.x + outSpread;
    const y1 = TOP_LANE_Y + 14;
    const x2 = tgt.x + inSpread;
    const y2 = BOT_LANE_Y - 14;
    const dy = y2 - y1;

    const cx1 = x1;
    const cy1 = y1 + dy * 0.48;
    const cx2 = x2;
    const cy2 = y2 - dy * 0.48;
    const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;

    // Pick initial t staggered by target order so pills fan naturally across the corridor
    const tgtOrder = targetStops.findIndex((t) => t.id === b.targetId);
    const tPattern = [0.46, 0.62, 0.36, 0.56, 0.42, 0.64, 0.38, 0.54];
    const t = tPattern[(tgtOrder + inIdx * 2) % tPattern.length];
    const pt = evalCubic(x1, y1, cx1, cy1, cx2, cy2, x2, y2, t);

    return {
      id: b.id,
      sourceId: b.sourceId,
      targetId: b.targetId,
      sourcePlatform: b.sourcePlatform,
      targetPlatform: b.targetPlatform,
      sourceAuthor: b.sourceAuthor,
      targetAuthor: b.targetAuthor,
      sourceCreatedIso: src.createdIso ?? null,
      targetCreatedIso: tgt.createdIso ?? null,
      confidence: b.confidence,
      bgeSim: b.bgeSim,
      rerankScore: b.rerankScore,
      deltaTMs: b.deltaTMs,
      relation: b.relation,
      mediumRelation: b.mediumRelation,
      largeRelation: b.largeRelation,
      disputed: b.disputed,
      twistedSpans: b.twistedSpans,
      framingShift: b.framingShift,
      techniques: b.techniques,
      vigieStatus: b.vigieStatus,
      vigieRawVotes: b.vigieRawVotes,
      vigieEffWeight: b.vigieEffWeight,
      vigieK: b.vigieK,
      state: b.state,
      isUserSubmission: b.isUserSubmission,
      submissionStage: b.submissionStage,
      x1,
      y1,
      cx1,
      cy1,
      cx2,
      cy2,
      x2,
      y2,
      d,
      pillX: pt.x,
      pillY: pt.y,
      curveX: pt.x,
      curveY: pt.y,
    };
  });

  // Sort bridges left-to-right by target X for natural replay & route-strip order
  bridges.sort((a, b) => a.x2 - b.x2 || a.x1 - b.x1);

  // Fast deterministic 2D pill de-overlap inside [BRIDGE_BAND_TOP + 22, BRIDGE_BAND_BOT - 22]
  const PILL_W = 148;
  const PILL_H = 38;
  const minPillY = BRIDGE_BAND_TOP + 22;
  const maxPillY = BRIDGE_BAND_BOT - 22;
  for (let pass = 0; pass < 30; pass++) {
    for (let i = 0; i < bridges.length; i++) {
      for (let j = i + 1; j < bridges.length; j++) {
        const a = bridges[i];
        const b = bridges[j];
        const dx = b.pillX - a.pillX;
        const dy = b.pillY - a.pillY;
        const ox = PILL_W - Math.abs(dx);
        const oy = PILL_H - Math.abs(dy);
        if (ox > 0 && oy > 0) {
          const atYWall =
            (a.pillY <= minPillY + 2 && dy >= 0) ||
            (b.pillY >= maxPillY - 2 && dy >= 0) ||
            (b.pillY <= minPillY + 2 && dy <= 0) ||
            (a.pillY >= maxPillY - 2 && dy <= 0);
          if (!atYWall && oy < ox * 0.72) {
            const push = (oy / 2 + 2.5) * (dy >= 0 ? 1 : -1);
            a.pillY -= push;
            b.pillY += push;
          } else {
            const dirX = dx === 0 ? (i % 2 === 0 ? -1 : 1) : dx > 0 ? 1 : -1;
            const pushX = (ox / 2 + 4) * dirX;
            a.pillX -= pushX * 0.72;
            b.pillX += pushX * 0.72;
            if (!atYWall) {
              const pushY = (oy / 2 + 2) * (i % 2 === 0 ? -1 : 1);
              a.pillY += pushY * 0.45;
              b.pillY -= pushY * 0.45;
            }
          }
        }
      }
      const br = bridges[i];
      br.pillX = Math.max(LEFT_RAIL_X + 74, Math.min(width - 82, br.pillX));
      br.pillY = Math.max(minPillY, Math.min(maxPillY, br.pillY));
    }
  }

  // Optional deterministic Note citations (dotted emerald lines from sources cited by Community Note)
  const noteCitations: AiNoteCitation[] = [];
  if (noteStop && graph && graph.case.id === activeCaseId) {
    const citedIds = new Set(graph.edges.filter((e) => e.type === 'NOTE_CITES').map((e) => e.source));
    for (const src of sourceStops) {
      if (!citedIds.has(src.id)) continue;
      const sy = TOP_LANE_Y;
      const nx = noteStop.x;
      const ny = BOT_LANE_Y - 14;
      const topArcY = BRIDGE_BAND_TOP + 6;
      noteCitations.push({
        fromId: src.id,
        d: `M ${src.x + 16} ${sy} L ${nx - 16} ${sy} Q ${nx} ${sy} ${nx} ${sy + 16} L ${nx} ${topArcY} L ${nx} ${ny}`,
      });
    }
  }

  // Build hover adjacency map
  const connectedByStop: Record<string, string[]> = {};
  const addLink = (a: string, b: string) => {
    (connectedByStop[a] ??= []).push(b);
    (connectedByStop[b] ??= []).push(a);
  };
  for (const br of bridges) {
    addLink(br.sourceId, br.targetId);
    addLink(br.sourceId, br.id);
    addLink(br.targetId, br.id);
  }
  for (const c of noteCitations) {
    if (noteStop) addLink(c.fromId, noteStop.id);
  }

  // Pick default spotlight bridge: first TWISTED_IT with verbatim spans, else highest-priority bridge
  const defaultSpotlight =
    bridges.find((b) => b.relation === 'TWISTED_IT' && b.twistedSpans.length > 0) ??
    bridges.find((b) => b.relation === 'TWISTED_IT') ??
    bridges.find((b) => b.state === 'consensus') ??
    bridges[0] ??
    null;

  const counts = {
    consensus: bridges.filter((b) => b.state === 'consensus').length,
    unverified: bridges.filter((b) => b.state === 'unverified_ai').length,
    contested: bridges.filter((b) => b.state === 'contested').length,
    uncertain: bridges.filter((b) => b.state === 'uncertain').length,
    twisted: bridges.filter((b) => b.relation === 'TWISTED_IT').length,
    callsOut: bridges.filter((b) => b.relation === 'CALLS_IT_OUT').length,
    userSubmitted: bridges.filter((b) => b.isUserSubmission).length,
  };

  return {
    caseId: activeCaseId,
    caseNum: caseMeta.num,
    title: caseMeta.title,
    caseMeta,
    annotation,
    width,
    height: STAGE_HEIGHT,
    topLaneY: TOP_LANE_Y,
    bridgeBandTop: BRIDGE_BAND_TOP,
    bridgeBandBot: BRIDGE_BAND_BOT,
    bridgeMidY: BRIDGE_MID_Y,
    botLaneY: BOT_LANE_Y,
    axisY: AXIS_Y,
    sourceStops,
    targetStops,
    noteStop,
    bridges,
    noteCitations,
    totalCaseSignals: allCaseSignals.length,
    defaultSpotlightId: defaultSpotlight?.id ?? null,
    counts,
    noteText: cleanNoteText,
    noteSources,
    noteDelayHours: caseMeta.noteDelayHours,
    connectedByStop,
    otherCaseSubmissionIds: Array.from(new Set(otherCaseSubmissionIds)),
  };
}
