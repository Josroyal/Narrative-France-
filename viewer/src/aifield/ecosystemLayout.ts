import { polygonHull } from 'd3-polygon';
import { HERO_CASE_ID } from '../caseAnnotations';
import { computeBandForSignal, maxImpactLog, signalRadius } from './physics';
import type { AiAtlasData, AiCaseMeta, AiSignalItem } from './types';

export interface AiPoint {
  x: number;
  y: number;
}

export interface AiBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AiCaseHull {
  id: string;
  num: string;
  title: string;
  image: string | null;
  d: string;
  pin: AiPoint;
  centroid: AiPoint;
  twistCount: number;
  calloutCount: number;
  grayCount: number;
  totalLinks: number;
  hero: boolean;
}

export interface AiTriageMetrics {
  plotLeft: number;
  plotTop: number;
  plotWidth: number;
  plotHeight: number;
  maxLog: number;
  minLog: number;
}

export interface AiModeLayout {
  pos: Map<string, AiPoint>;
  pins: Map<string, AiPoint>;
  hulls: AiCaseHull[];
  bounds: AiBox;
  triage?: AiTriageMetrics;
}

export interface AiEcosystemModel {
  ecosystem: AiModeLayout;
  triage: AiModeLayout;
  postPoints: { id: string; caseId: string; x: number; y: number }[];
  crossCaseBridges: { a: string; b: string; sim: number }[];
  caseById: Map<string, AiCaseMeta>;
  signalById: Map<string, AiSignalItem>;
  signalsByCase: Map<string, AiSignalItem[]>;
}

// Continuous Open-Stream bge-m3 world (~1920 × 1240) — zero artificial island separation
const FIELD_LEFT = 90;
const FIELD_TOP = 150;
const FIELD_SPAN_X = 1740;
const FIELD_SPAN_Y = 1020;
const AMBIENT_HULL_PAD = 24;

// Triage Lanes world (1720 × 970) with generous clearance:
// STORIES circle center ~y=72 (pin anchor y=112) -> rail pills y=148 -> plotTop=186 -> plotBot=866
const TRIAGE_PLOT_LEFT = 140;
const TRIAGE_PLOT_TOP = 186;
const TRIAGE_PLOT_WIDTH = 1440;
const TRIAGE_PLOT_HEIGHT = 680;
const TRIAGE_WORLD_W = 1720;
const TRIAGE_WORLD_H = 970;
const TRIAGE_MIN_LOG = 1;
const TRIAGE_PIN_Y = 112;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * Project a normalized real bge-m3 `(sx, sy)` coordinate (`[0..1] × [0..1]`) directly
 * into the continuous Open-Stream SVG field coordinate system (~1850 × 1150).
 * Also used by the stage to plot live multi-platform user submissions on the exact same terrain.
 */
export function projectSemanticToField(sx: number, sy: number): AiPoint {
  return {
    x: FIELD_LEFT + clamp(sx, 0, 1) * FIELD_SPAN_X,
    y: FIELD_TOP + clamp(sy, 0, 1) * FIELD_SPAN_Y,
  };
}

/**
 * Build a soft, organic closed quadratic-spline SVG contour around a topic's core
 * bge-m3 point cloud (naturally overlapping neighboring topics in open-stream space).
 */
function buildSmoothHullPath(
  pts: [number, number][],
  fallbackCenter: AiPoint,
  outwardPad = AMBIENT_HULL_PAD
): {
  d: string;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
} {
  let hull = pts.length >= 3 ? polygonHull(pts) : null;
  if (!hull || hull.length < 3) {
    hull = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      hull.push([fallbackCenter.x + Math.cos(a) * 58, fallbackCenter.y + Math.sin(a) * 48]);
    }
  }

  let hcx = 0;
  let hcy = 0;
  for (let i = 0; i < hull.length; i++) {
    hcx += hull[i][0];
    hcy += hull[i][1];
  }
  hcx /= hull.length;
  hcy /= hull.length;

  const expanded: [number, number][] = hull.map(([vx, vy]) => {
    const dx = vx - hcx;
    const dy = vy - hcy;
    const len = Math.hypot(dx, dy) || 1;
    return [vx + (dx / len) * outwardPad, vy + (dy / len) * outwardPad];
  });

  const n = expanded.length;
  const mids: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const next = expanded[(i + 1) % n];
    mids.push([(expanded[i][0] + next[0]) * 0.5, (expanded[i][1] + next[1]) * 0.5]);
  }

  const start = mids[n - 1];
  const parts: string[] = [`M ${start[0].toFixed(1)} ${start[1].toFixed(1)}`];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < n; i++) {
    const p0 = mids[(i - 1 + n) % n];
    const p1 = expanded[i];
    const p2 = mids[i];
    parts.push(`Q ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`);

    for (let s = 0; s <= 12; s++) {
      const t = s / 12;
      const mt = 1 - t;
      const qx = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0];
      const qy = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1];
      if (qx < minX) minX = qx;
      if (qx > maxX) maxX = qx;
      if (qy < minY) minY = qy;
      if (qy > maxY) maxY = qy;
    }
  }
  parts.push('Z');

  return {
    d: parts.join(' '),
    bbox: { minX, minY, maxX, maxY },
  };
}

/**
 * Exact Pool-Adjacent-Violators (L2-optimal isotonic projection) placing `n`
 * sorted items as close as possible to their `rawX` targets while guaranteeing
 * `x[i+1] - x[i] >= gap` inside `[minX, maxX]`.
 */
function declutterRow1D(rawXs: number[], minX: number, maxX: number, desiredGap: number): number[] {
  const n = rawXs.length;
  if (n === 0) return [];
  if (n === 1) return [clamp(rawXs[0], minX, maxX)];

  const gap = Math.min(desiredGap, (maxX - minX) / (n - 1));
  const blocks: { sum: number; count: number }[] = [];

  for (let i = 0; i < n; i++) {
    const y = rawXs[i] - i * gap;
    blocks.push({ sum: y, count: 1 });
    while (
      blocks.length >= 2 &&
      blocks[blocks.length - 2].sum / blocks[blocks.length - 2].count >
        blocks[blocks.length - 1].sum / blocks[blocks.length - 1].count
    ) {
      const top = blocks.pop()!;
      blocks[blocks.length - 1].sum += top.sum;
      blocks[blocks.length - 1].count += top.count;
    }
  }

  const out: number[] = [];
  let idx = 0;
  for (let b = 0; b < blocks.length; b++) {
    const avg = blocks[b].sum / blocks[b].count;
    for (let k = 0; k < blocks[b].count; k++) {
      out.push(avg + idx * gap);
      idx += 1;
    }
  }

  if (out[0] < minX) {
    const shift = minX - out[0];
    for (let i = 0; i < n; i++) out[i] += shift;
  }
  if (out[n - 1] > maxX) {
    const shift = out[n - 1] - maxX;
    for (let i = 0; i < n; i++) out[i] -= shift;
  }
  for (let i = 0; i < n; i++) {
    out[i] = clamp(out[i], minX + i * gap, maxX - (n - 1 - i) * gap);
  }
  return out;
}

/**
 * Minimal label/beacon-only declutter for the 11 circular photo beacons in Open-Stream space.
 * NEVER touches posts or signals — only nudges colliding photo circles/titles gently away
 * from each other while keeping every beacon anchored close to its true bge-m3 centroid.
 */
function declutterBeacons(
  cases: AiCaseMeta[],
  trueCentroids: Map<string, AiPoint>
): Map<string, AiPoint> {
  interface Beacon {
    id: string;
    titleLen: number;
    cx: number;
    cy: number;
    x: number;
    y: number;
  }

  const beacons: Beacon[] = cases
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((c) => {
      const tc = trueCentroids.get(c.id) ?? { x: FIELD_LEFT + FIELD_SPAN_X * 0.5, y: FIELD_TOP + FIELD_SPAN_Y * 0.5 };
      return {
        id: c.id,
        titleLen: Math.min(c.title.length, 30),
        cx: tc.x,
        cy: tc.y,
        x: tc.x,
        y: tc.y,
      };
    });

  // Reference counter-scale ~1.62 at desktop 1495×797 with generous +20px beacon/title breathing room
  const refInv = 1.62;
  const minCircleDist = 118;
  const boxesOf = (b: Beacon): [number, number, number, number][] => {
    const hw = b.titleLen * 4.5 * refInv + 14;
    return [
      // Circular photo + number badge footprint (+20px breathing margin)
      [b.x - 58, b.y - 114, b.x + 58, b.y + 14],
      // Title above the photo circle (+20px vertical & horizontal clearance)
      [b.x - hw, b.y - 162, b.x + hw, b.y - 108],
    ];
  };

  for (let step = 0; step < 320; step++) {
    const fx = new Array<number>(beacons.length).fill(0);
    const fy = new Array<number>(beacons.length).fill(0);

    for (let i = 0; i < beacons.length; i++) {
      const bi = boxesOf(beacons[i]);
      for (let j = i + 1; j < beacons.length; j++) {
        const bj = boxesOf(beacons[j]);

        // Direct minimum circle-center separation so central-corridor photo beacons always breathe
        const cdx = beacons[j].x - beacons[i].x;
        const cdy = beacons[j].y - beacons[i].y;
        const cdist = Math.hypot(cdx, cdy);
        if (cdist < minCircleDist) {
          const ux = cdist < 0.5 ? Math.cos(i * 2.39996 + j) : cdx / cdist;
          const uy = cdist < 0.5 ? Math.sin(i * 2.39996 + j) : cdy / cdist;
          const cpush = (minCircleDist - cdist) * 0.22;
          fx[i] -= ux * cpush;
          fy[i] -= uy * cpush;
          fx[j] += ux * cpush;
          fy[j] += uy * cpush;
        }

        let bestArea = 0;
        let bestOx = 0;
        let bestOy = 0;
        for (let k1 = 0; k1 < bi.length; k1++) {
          const [ax0, ay0, ax1, ay1] = bi[k1];
          for (let k2 = 0; k2 < bj.length; k2++) {
            const [bx0, by0, bx1, by1] = bj[k2];
            const ox = Math.min(ax1, bx1) - Math.max(ax0, bx0);
            const oy = Math.min(ay1, by1) - Math.max(ay0, by0);
            if (ox > 0 && oy > 0) {
              const area = ox * oy;
              if (area > bestArea) {
                bestArea = area;
                bestOx = ox;
                bestOy = oy;
              }
            }
          }
        }

        if (bestArea > 0) {
          const dx = beacons[j].x - beacons[i].x;
          const dy = beacons[j].y - beacons[i].y;
          // Prefer vertical separation for wide titles so beacons stay aligned to true bge-m3 X
          if (bestOy * 1.65 <= bestOx) {
            const sgn = dy > 0.5 ? 1 : dy < -0.5 ? -1 : i < j ? 1 : -1;
            const push = bestOy * 0.34;
            fy[i] -= sgn * push;
            fy[j] += sgn * push;
          } else {
            const sgn = dx > 0.5 ? 1 : dx < -0.5 ? -1 : i < j ? 1 : -1;
            const push = bestOx * 0.34;
            fx[i] -= sgn * push;
            fx[j] += sgn * push;
          }
        }
      }
    }

    const anchor = step < 200 ? 0.011 : 0;
    for (let i = 0; i < beacons.length; i++) {
      const b = beacons[i];
      const gx = fx[i] + (b.cx - b.x) * anchor;
      const gy = fy[i] + (b.cy - b.y) * anchor;
      b.x = clamp(b.x + gx, 185, FIELD_LEFT + FIELD_SPAN_X - 30);
      b.y = clamp(b.y + gy, 172, FIELD_TOP + FIELD_SPAN_Y + 60);
    }
  }

  const out = new Map<string, AiPoint>();
  for (let i = 0; i < beacons.length; i++) {
    out.set(beacons[i].id, { x: beacons[i].x, y: beacons[i].y });
  }
  return out;
}

function groupSignalsByCase(signals: AiSignalItem[]): Map<string, AiSignalItem[]> {
  const map = new Map<string, AiSignalItem[]>();
  for (let i = 0; i < signals.length; i++) {
    const s = signals[i];
    let list = map.get(s.caseId);
    if (!list) {
      list = [];
      map.set(s.caseId, list);
    }
    list.push(s);
  }
  return map;
}

function summarizeCaseCounts(
  caseSignals: AiSignalItem[],
  grayLow: number,
  grayHigh: number,
  vigieOn: boolean
): { twistCount: number; calloutCount: number; grayCount: number; totalLinks: number } {
  let twistCount = 0;
  let calloutCount = 0;
  let grayCount = 0;
  for (let i = 0; i < caseSignals.length; i++) {
    const s = caseSignals[i];
    if (s.relation === 'TWISTED_IT') twistCount += 1;
    if (s.relation === 'CALLS_IT_OUT') calloutCount += 1;
    if (computeBandForSignal(s, grayLow, grayHigh, vigieOn) === 'gray') grayCount += 1;
  }
  return { twistCount, calloutCount, grayCount, totalLinks: caseSignals.length };
}

/**
 * Build the Triage Lanes layout (1720 × 970):
 * - Top clearance: STORIES photo strip circles centered ~y=72 (`pin.y = 112`),
 *   rail pills (`45%` / `80%` / `100%`) at `y = 148`, `plotTop = 186`, `plotBot = 866`.
 * - X = calibrated AI confidence [0..1] (Vigie promoted bridges cleanly spread across
 *   `[grayHigh + 0.035 .. 0.955]` and Sybil cages across `[0.12 .. grayLow - 0.12]`).
 * - Y = log10 real reach & reactions (10 .. 10M+) with 8 local de-overlap passes and full
 *   outer-ring / Sybil-cage clearance (`extraPad = 11.5`).
 */
export function buildTriageLayout(
  atlas: AiAtlasData,
  grayLow: number,
  grayHigh: number,
  vigieOn: boolean
): AiModeLayout {
  const signals = atlas.signals;
  const maxLog = maxImpactLog(signals);
  const minLog = TRIAGE_MIN_LOG;
  const plotLeft = TRIAGE_PLOT_LEFT;
  const plotTop = TRIAGE_PLOT_TOP;
  const plotWidth = TRIAGE_PLOT_WIDTH;
  const plotHeight = TRIAGE_PLOT_HEIGHT;

  interface TriageNode {
    id: string;
    caseId: string;
    x: number;
    y: number;
    r: number;
    minX: number;
    maxX: number;
  }

  const pts: TriageNode[] = new Array(signals.length);
  for (let i = 0; i < signals.length; i++) {
    const s = signals[i];
    let conf = s.confidence;
    const isPromoted = vigieOn && s.vigieStatus === 'promoted';
    const isSybil = vigieOn && s.vigieStatus === 'sybil_blocked';

    if (isPromoted) {
      const t = clamp((s.confidence - 0.5) / 0.31, 0, 1);
      const lo = Math.min(0.92, grayHigh + 0.035);
      const hi = Math.max(lo + 0.025, 0.955);
      conf = Math.min(0.965, Math.max(conf, lo + t * (hi - lo)));
    } else if (isSybil) {
      const t = clamp((s.confidence - 0.58) / 0.2, 0, 1);
      const lo = 0.12;
      const hi = Math.max(lo + 0.04, grayLow - 0.12);
      conf = Math.max(0.08, Math.min(conf, lo + t * (hi - lo)));
    }

    const logVal = clamp(Math.log10(Math.max(10, s.impactScore)), minLog, maxLog);
    const normY = (logVal - minLog) / Math.max(0.5, maxLog - minLog);
    const x = plotLeft + conf * plotWidth;
    const y = plotTop + (1 - normY) * plotHeight;
    const extraPad = isPromoted || isSybil ? 11.5 : 2.5;
    const minX = isPromoted ? plotLeft + Math.min(0.95, grayHigh + 0.022) * plotWidth : plotLeft + 10;
    const maxX = isSybil ? plotLeft + Math.max(0.05, grayLow - 0.022) * plotWidth : plotLeft + plotWidth - 10;

    pts[i] = {
      id: s.id,
      caseId: s.caseId,
      x: clamp(x, minX, maxX),
      y: clamp(y, plotTop + 10, plotTop + plotHeight - 10),
      r: signalRadius(s) + extraPad,
      minX,
      maxX,
    };
  }

  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i];
        const b = pts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.r + b.r;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          const overlap = (minDist - dist) * 0.44;
          const nx = dist < 0.02 ? (i % 2 === 0 ? 1 : -1) * 0.707 : dx / dist;
          const ny = dist < 0.02 ? 0.707 : dy / dist;
          a.x = clamp(a.x - nx * overlap * 0.55, a.minX, a.maxX);
          b.x = clamp(b.x + nx * overlap * 0.55, b.minX, b.maxX);
          a.y = clamp(a.y - ny * overlap * 1.1, plotTop + 10, plotTop + plotHeight - 10);
          b.y = clamp(b.y + ny * overlap * 1.1, plotTop + 10, plotTop + plotHeight - 10);
        }
      }
    }
  }

  const pos = new Map<string, AiPoint>();
  for (let i = 0; i < pts.length; i++) {
    pos.set(pts[i].id, { x: pts[i].x, y: pts[i].y });
  }

  const signalsByCase = groupSignalsByCase(signals);

  // Top showcase photo-pin strip: ordered by mean confidence, kept cleanly left of the 100% rail
  const orderedStories = atlas.cases
    .map((c) => {
      const list = signalsByCase.get(c.id) ?? [];
      const meanConf = list.length
        ? list.reduce((acc, s) => acc + s.confidence, 0) / list.length
        : 0.5;
      return {
        c,
        list,
        meanConf,
        rawX: plotLeft + meanConf * plotWidth,
      };
    })
    .sort((a, b) => a.meanConf - b.meanConf || a.c.id.localeCompare(b.c.id));

  const declutteredXs = declutterRow1D(
    orderedStories.map((o) => o.rawX),
    plotLeft + 54,
    plotLeft + plotWidth - 96,
    120
  );

  const pins = new Map<string, AiPoint>();
  const pinByCaseId = new Map<string, AiPoint>();
  for (let i = 0; i < orderedStories.length; i++) {
    const p: AiPoint = { x: declutteredXs[i], y: TRIAGE_PIN_Y };
    pins.set(orderedStories[i].c.id, p);
    pinByCaseId.set(orderedStories[i].c.id, p);
  }

  const hulls: AiCaseHull[] = atlas.cases.map((c) => {
    const list = signalsByCase.get(c.id) ?? [];
    const pin = pinByCaseId.get(c.id) ?? { x: plotLeft + plotWidth * 0.5, y: TRIAGE_PIN_Y };
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < list.length; i++) {
      const p = pos.get(list[i].id);
      if (p) {
        sumX += p.x;
        sumY += p.y;
      }
    }
    const centroid: AiPoint = list.length
      ? { x: sumX / list.length, y: sumY / list.length }
      : { x: pin.x, y: plotTop + plotHeight * 0.5 };
    const counts = summarizeCaseCounts(list, grayLow, grayHigh, vigieOn);

    return {
      id: c.id,
      num: c.num,
      title: c.title,
      image: c.image ?? null,
      d: '',
      pin,
      centroid,
      ...counts,
      hero: c.id === HERO_CASE_ID,
    };
  });

  return {
    pos,
    pins,
    hulls,
    bounds: { x: 0, y: 0, w: TRIAGE_WORLD_W, h: TRIAGE_WORLD_H },
    triage: {
      plotLeft,
      plotTop,
      plotWidth,
      plotHeight,
      minLog,
      maxLog,
    },
  };
}

/**
 * Build the true Open-Stream bge-m3 AI Field + Triage model:
 * - Continuous `ecosystem` world (~1850 × 1150) plotting all 756 posts & 220 AI signals
 *   directly from their REAL `bge-m3` `(sx, sy)` coordinates (no fake 11-island puddles!).
 * - Light local node-node de-overlap ONLY on the 220 signal marks so dots stay clickable while
 *   organic topical bleeding across `fr-002` / `fr-005` / `fr-006` stays 100% intact.
 * - Soft overlapping ambient topic density contours (hover/focus lit) + minimal label-only
 *   declutter for the 11 circular photo beacons anchored near their true `bge-m3` centroids.
 */
export function buildAiEcosystemModel(
  atlas: AiAtlasData,
  grayLow: number,
  grayHigh: number,
  vigieOn: boolean
): AiEcosystemModel {
  const caseById = new Map<string, AiCaseMeta>(atlas.cases.map((c) => [c.id, c]));
  const signalById = new Map<string, AiSignalItem>(atlas.signals.map((s) => [s.id, s]));
  const signalsByCase = groupSignalsByCase(atlas.signals);
  const cases = atlas.cases;

  // 1. True un-warped bge-m3 centroids for each story
  const trueCentroids = new Map<string, AiPoint>();
  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    trueCentroids.set(c.id, projectSemanticToField(c.centroidX, c.centroidY));
  }

  // 2. Plot all 756 background posts directly at their TRUE real bge-m3 (sx, sy) coordinates
  const postPoints: { id: string; caseId: string; x: number; y: number }[] = new Array(
    atlas.posts.length
  );
  const postsByCase = new Map<string, [number, number][]>();
  for (let i = 0; i < atlas.posts.length; i++) {
    const p = atlas.posts[i];
    const pt = projectSemanticToField(p.sx, p.sy);
    postPoints[i] = { id: p.id, caseId: p.caseId, x: pt.x, y: pt.y };
    let bucket = postsByCase.get(p.caseId);
    if (!bucket) {
      bucket = [];
      postsByCase.set(p.caseId, bucket);
    }
    bucket.push([pt.x, pt.y]);
  }

  // 3. Plot all 220 AI signals at TRUE bge-m3 (sx, sy) + light local node-node de-overlap ONLY
  interface OpenSigNode {
    id: string;
    caseId: string;
    x: number;
    y: number;
    ox: number;
    oy: number;
    r: number;
  }

  const sigNodes: OpenSigNode[] = atlas.signals.map((s) => {
    const pt = projectSemanticToField(s.sx, s.sy);
    return {
      id: s.id,
      caseId: s.caseId,
      x: pt.x,
      y: pt.y,
      ox: pt.x,
      oy: pt.y,
      r: signalRadius(s),
    };
  });

  // Light local de-overlap: tightly anchored to real bge-m3 (sx, sy) in passes 0..6,
  // pure separation in passes 7..9 so every single mark is cleanly clickable (~11px median drift).
  for (let step = 0; step < 10; step++) {
    for (let i = 0; i < sigNodes.length; i++) {
      for (let j = i + 1; j < sigNodes.length; j++) {
        const a = sigNodes[i];
        const b = sigNodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.r + b.r + 4.8;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          let nx: number;
          let ny: number;
          let overlap: number;
          if (dist < 0.02) {
            const ang = i * 2.39996 + j * 0.7;
            nx = Math.cos(ang);
            ny = Math.sin(ang);
            overlap = minDist * 0.52;
          } else {
            nx = dx / dist;
            ny = dy / dist;
            overlap = (minDist - dist) * 0.52;
          }
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }
    }

    if (step < 7) {
      for (let i = 0; i < sigNodes.length; i++) {
        const p = sigNodes[i];
        p.x += (p.ox - p.x) * 0.14;
        p.y += (p.oy - p.y) * 0.14;
      }
    }
  }

  const ecoPos = new Map<string, AiPoint>();
  const sigPtsByCase = new Map<string, [number, number][]>();
  for (let i = 0; i < sigNodes.length; i++) {
    const p = sigNodes[i];
    ecoPos.set(p.id, { x: p.x, y: p.y });
    let list = sigPtsByCase.get(p.caseId);
    if (!list) {
      list = [];
      sigPtsByCase.set(p.caseId, list);
    }
    list.push([p.x, p.y]);
  }

  // 4. Minimal beacon-only declutter near true bge-m3 centroids + soft overlapping ambient contours
  const ecoPins = declutterBeacons(cases, trueCentroids);
  const ecoHulls: AiCaseHull[] = [];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const tc = trueCentroids.get(c.id)!;
    const pin = ecoPins.get(c.id) ?? tc;

    // Ambient topic density contour around the story's core real bge-m3 points (excluding distant outliers)
    const rawPts: [number, number][] = [
      ...(sigPtsByCase.get(c.id) ?? []),
      ...(postsByCase.get(c.id) ?? []),
    ];
    const dists = rawPts
      .map(([px, py]) => Math.hypot(px - tc.x, py - tc.y))
      .sort((a, b) => a - b);
    const medianDist = dists[Math.floor(dists.length * 0.5)] ?? 80;
    const coreLimit = medianDist * 1.55 + 32;
    const corePts = rawPts.filter(([px, py]) => Math.hypot(px - tc.x, py - tc.y) <= coreLimit);

    const { d, bbox } = buildSmoothHullPath(corePts.length >= 3 ? corePts : rawPts, tc, AMBIENT_HULL_PAD);
    const counts = summarizeCaseCounts(signalsByCase.get(c.id) ?? [], grayLow, grayHigh, vigieOn);

    ecoHulls.push({
      id: c.id,
      num: c.num,
      title: c.title,
      image: c.image ?? null,
      d,
      pin,
      centroid: tc,
      ...counts,
      hero: c.id === HERO_CASE_ID,
    });

    minX = Math.min(minX, bbox.minX, pin.x - 165);
    maxX = Math.max(maxX, bbox.maxX, pin.x + 165);
    minY = Math.min(minY, bbox.minY, pin.y - 135);
    maxY = Math.max(maxY, bbox.maxY, pin.y + 18);
  }

  for (let i = 0; i < postPoints.length; i++) {
    const p = postPoints[i];
    if (p.x - 10 < minX) minX = p.x - 10;
    if (p.x + 10 > maxX) maxX = p.x + 10;
    if (p.y - 10 < minY) minY = p.y - 10;
    if (p.y + 10 > maxY) maxY = p.y + 10;
  }

  ecoPos.forEach((p) => {
    if (p.x - 18 < minX) minX = p.x - 18;
    if (p.x + 18 > maxX) maxX = p.x + 18;
    if (p.y - 18 < minY) minY = p.y - 18;
    if (p.y + 18 > maxY) maxY = p.y + 18;
  });

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 1850;
    maxY = 1150;
  }

  const ecoBounds: AiBox = {
    x: minX - 24,
    y: minY - 12,
    w: maxX - minX + 48,
    h: maxY - minY + 32,
  };

  // 5. Curate top cross-case bge-m3 semantic bridges (sim >= 0.78, top-2 per story deduplicated)
  const simBuckets = new Map<string, { a: string; b: string; sim: number }[]>();
  for (let i = 0; i < atlas.caseSimilarities.length; i++) {
    const cs = atlas.caseSimilarities[i];
    if (cs.sim < 0.78) continue;
    if (!caseById.has(cs.a) || !caseById.has(cs.b) || cs.a === cs.b) continue;
    let la = simBuckets.get(cs.a);
    if (!la) {
      la = [];
      simBuckets.set(cs.a, la);
    }
    la.push(cs);
    let lb = simBuckets.get(cs.b);
    if (!lb) {
      lb = [];
      simBuckets.set(cs.b, lb);
    }
    lb.push(cs);
  }

  const bridgeDedup = new Map<string, { a: string; b: string; sim: number }>();
  simBuckets.forEach((list) => {
    list.sort((x, y) => y.sim - x.sim);
    const limit = Math.min(2, list.length);
    for (let k = 0; k < limit; k++) {
      const cs = list[k];
      const key = cs.a < cs.b ? `${cs.a}|${cs.b}` : `${cs.b}|${cs.a}`;
      if (!bridgeDedup.has(key)) {
        bridgeDedup.set(key, { a: cs.a, b: cs.b, sim: cs.sim });
      }
    }
  });
  const crossCaseBridges = Array.from(bridgeDedup.values()).sort((x, y) => y.sim - x.sim);

  const ecosystem: AiModeLayout = {
    pos: ecoPos,
    pins: ecoPins,
    hulls: ecoHulls,
    bounds: ecoBounds,
  };

  const triage = buildTriageLayout(atlas, grayLow, grayHigh, vigieOn);

  return {
    ecosystem,
    triage,
    postPoints,
    crossCaseBridges,
    caseById,
    signalById,
    signalsByCase,
  };
}

/**
 * Compute an SVG viewBox matching `UniverseView.tsx`'s exact `frame()` geometry so
 * box `b` fits cleanly inside `[leftInset .. wrapW - rightInset] × [topInset .. wrapH - bottomInset]`,
 * allowing the left findings card, narrow top pills, and bottom horizontal `.af-deck` without clipping.
 */
export function frameBox(
  b: AiBox,
  wrapW: number,
  wrapH: number,
  leftInset: number,
  rightInset = 0,
  bottomInset = 0,
  topInset = 0
): AiBox {
  const W = Math.max(320, wrapW || 1200);
  const H = Math.max(260, wrapH || 700);
  const bw = Math.max(1, b.w);
  const bh = Math.max(1, b.h);
  const padX = 40;
  const padY = 36;
  const rawAvailW = W - leftInset - rightInset - padX;
  const rawAvailH = H - topInset - bottomInset - padY;
  const availW = Math.max(160, rawAvailW);
  const availH = Math.max(140, rawAvailH);
  const s = Math.min(availW / bw, availH / bh);

  const leftScreenX =
    rawAvailW >= 160
      ? leftInset + (W - leftInset - rightInset - bw * s) / 2
      : (W - bw * s) / 2;
  const topScreenY =
    rawAvailH >= 140
      ? topInset + (H - topInset - bottomInset - bh * s) / 2
      : (H - bh * s) / 2;

  return {
    x: b.x - leftScreenX / s,
    y: b.y - topScreenY / s,
    w: W / s,
    h: H / s,
  };
}
