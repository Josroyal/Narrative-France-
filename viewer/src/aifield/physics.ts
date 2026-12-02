import type {
  AiCaseMeta,
  AiPostLite,
  AiSignalItem,
  AiStampFilters,
  AiVerificationState,
} from './types';

export interface PlotRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Spring2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  dampingRatio: number;
  response: number;
}

export function createSpring2D(x: number, y: number, dampingRatio = 1.0, response = 0.42): Spring2D {
  return { x, y, vx: 0, vy: 0, tx: x, ty: y, dampingRatio, response };
}

/**
 * Independent X/Y spring integrator using Apple WWDC damping ratio + response.
 * Sub-steps when dt > 1/90s for rock-solid stability across 60Hz–120Hz displays.
 * Returns true while still moving; false once settled cleanly at target.
 */
export function stepSpring2D(s: Spring2D, dtSec: number): boolean {
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
  const subSteps = clampedDt > 0.012 ? 2 : 1;
  const h = clampedDt / subSteps;
  const omega = (2 * Math.PI) / Math.max(0.08, s.response);
  const k = omega * omega;
  const c = 2 * s.dampingRatio * omega;

  for (let i = 0; i < subSteps; i++) {
    const ax = -k * (s.x - s.tx) - c * s.vx;
    const ay = -k * (s.y - s.ty) - c * s.vy;
    s.vx += ax * h;
    s.vy += ay * h;
    s.x += s.vx * h;
    s.y += s.vy * h;
  }

  const dx = Math.abs(s.tx - s.x);
  const dy = Math.abs(s.ty - s.y);
  const speed = Math.hypot(s.vx, s.vy);
  if (dx < 0.08 && dy < 0.08 && speed < 0.8) {
    s.x = s.tx;
    s.y = s.ty;
    s.vx = 0;
    s.vy = 0;
    return false;
  }
  return true;
}

export class VelocityTracker {
  private samples: { x: number; y: number; t: number }[] = [];

  reset(x: number, y: number, t: number): void {
    this.samples = [{ x, y, t }];
  }

  push(x: number, y: number, t: number): void {
    this.samples.push({ x, y, t });
    if (this.samples.length > 6) this.samples.shift();
  }

  velocity(): Point2D {
    if (this.samples.length < 2) return { x: 0, y: 0 };
    const latest = this.samples[this.samples.length - 1];
    let oldest = this.samples[0];
    for (let i = this.samples.length - 2; i >= 0; i--) {
      if (latest.t - this.samples[i].t <= 110) {
        oldest = this.samples[i];
      } else {
        break;
      }
    }
    const dt = (latest.t - oldest.t) / 1000;
    if (dt < 0.008) return { x: 0, y: 0 };
    const maxV = 2400;
    const vx = Math.max(-maxV, Math.min(maxV, (latest.x - oldest.x) / dt));
    const vy = Math.max(-maxV, Math.min(maxV, (latest.y - oldest.y) / dt));
    return { x: vx, y: vy };
  }
}

/** Apple Designing Fluid Interfaces exponential projection. */
export function projectVelocity(vPxPerSec: number, decelRate = 0.992): number {
  return ((vPxPerSec / 1000) * decelRate) / (1 - decelRate);
}

/** Soft boundary resistance beyond bounds. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  const safeDim = Math.max(1e-4, dimension);
  return (overshoot * safeDim * constant) / (safeDim + constant * Math.abs(overshoot));
}

export interface SpatialItem {
  id: string;
  x: number;
  y: number;
  r: number;
  priority: number;
}

/** O(1) spatial hash grid for hover and pointer hit-testing without DOM reads. */
export class SpatialGrid {
  private readonly cellSize: number;
  private buckets = new Map<number, SpatialItem[]>();

  constructor(cellSize = 56) {
    this.cellSize = cellSize;
  }

  clear(): void {
    this.buckets.clear();
  }

  private key(cx: number, cy: number): number {
    return ((cx + 512) << 16) ^ (cy + 512);
  }

  insert(item: SpatialItem): void {
    const cx = Math.floor(item.x / this.cellSize);
    const cy = Math.floor(item.y / this.cellSize);
    const k = this.key(cx, cy);
    let list = this.buckets.get(k);
    if (!list) {
      list = [];
      this.buckets.set(k, list);
    }
    list.push(item);
  }

  hitTest(px: number, py: number, pad = 9): string | null {
    const cx = Math.floor(px / this.cellSize);
    const cy = Math.floor(py / this.cellSize);
    let bestId: string | null = null;
    let bestScore = Infinity;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = this.buckets.get(this.key(cx + dx, cy + dy));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          const dist = Math.hypot(px - it.x, py - it.y);
          const hitR = it.r + pad;
          if (dist <= hitR) {
            const score = dist - it.priority * 0.8;
            if (score < bestScore) {
              bestScore = score;
              bestId = it.id;
            }
          }
        }
      }
    }
    return bestId;
  }
}

export function signalRadius(s: AiSignalItem): number {
  const logI = Math.log10(Math.max(10, s.impactScore));
  const base = 4.2 + Math.max(0, logI - 1) * 1.75;
  const bonus = s.labeled && s.relation !== 'UNRELATED' ? 1.1 : 0;
  return Math.min(13.5, Math.max(4.2, base + bonus));
}

export function maxImpactLog(signals: AiSignalItem[]): number {
  let maxLog = 5.2;
  for (let i = 0; i < signals.length; i++) {
    const lv = Math.log10(Math.max(10, signals[i].impactScore));
    if (lv > maxLog) maxLog = lv;
  }
  return Math.ceil(maxLog);
}

export function computeTriageTargets(
  signals: AiSignalItem[],
  rect: PlotRect,
  grayLow: number,
  grayHigh: number,
  vigieOn: boolean
): Map<string, Point2D> {
  const maxLog = maxImpactLog(signals);
  const minLog = 1.0; // log10(10)
  const pts: { id: string; x: number; y: number; r: number; minX: number; maxX: number }[] = [];

  for (let i = 0; i < signals.length; i++) {
    const s = signals[i];
    let conf = s.confidence;
    const isPromoted = vigieOn && s.vigieStatus === 'promoted';
    const isSybil = vigieOn && s.vigieStatus === 'sybil_blocked';
    if (isPromoted) {
      const t = Math.max(0, Math.min(1, (s.confidence - 0.5) / 0.31));
      const lo = Math.min(0.92, grayHigh + 0.035);
      const hi = Math.max(lo + 0.025, 0.955);
      conf = Math.min(0.965, Math.max(conf, lo + t * (hi - lo)));
    } else if (isSybil) {
      const t = Math.max(0, Math.min(1, (s.confidence - 0.58) / 0.2));
      const lo = 0.12;
      const hi = Math.max(lo + 0.04, grayLow - 0.12);
      conf = Math.max(0.08, Math.min(conf, lo + t * (hi - lo)));
    }
    const logVal = Math.max(minLog, Math.min(maxLog, Math.log10(Math.max(10, s.impactScore))));
    const normY = (logVal - minLog) / Math.max(0.5, maxLog - minLog);
    const minX = isPromoted
      ? rect.left + Math.min(0.95, grayHigh + 0.022) * rect.width
      : rect.left + 8;
    const maxX = isSybil
      ? rect.left + Math.max(0.05, grayLow - 0.022) * rect.width
      : rect.left + rect.width - 8;
    const x = Math.max(minX, Math.min(maxX, rect.left + conf * rect.width));
    const y = Math.max(rect.top + 8, Math.min(rect.top + rect.height - 8, rect.top + (1 - normY) * rect.height));
    pts.push({ id: s.id, x, y, r: signalRadius(s) + (isPromoted || isSybil ? 11.5 : 2.5), minX, maxX });
  }

  // Fast local de-overlap pass (preserves honest X confidence closely while preventing stacking)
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
          const dist = Math.sqrt(distSq) || 0.01;
          const overlap = (minDist - dist) * 0.44;
          const nx = dx === 0 && dy === 0 ? ((i % 2 === 0 ? 1 : -1) * 0.7) : dx / dist;
          const ny = dx === 0 && dy === 0 ? 0.7 : dy / dist;
          // Bias relaxation toward Y while giving stacked Vigie columns horizontal breathing room
          a.x = Math.max(a.minX, Math.min(a.maxX, a.x - nx * overlap * 0.55));
          b.x = Math.max(b.minX, Math.min(b.maxX, b.x + nx * overlap * 0.55));
          a.y = Math.max(rect.top + 8, Math.min(rect.top + rect.height - 8, a.y - ny * overlap * 1.1));
          b.y = Math.max(rect.top + 8, Math.min(rect.top + rect.height - 8, b.y + ny * overlap * 1.1));
        }
      }
    }
  }

  const out = new Map<string, Point2D>();
  for (let i = 0; i < pts.length; i++) {
    out.set(pts[i].id, { x: pts[i].x, y: pts[i].y });
  }
  return out;
}

export function semanticToScreen(sx: number, sy: number, rect: PlotRect): Point2D {
  return {
    x: rect.left + sx * rect.width,
    y: rect.top + sy * rect.height,
  };
}

export function computeSemanticTargets(
  signals: AiSignalItem[],
  rect: PlotRect
): Map<string, Point2D> {
  const pts = signals.map((s) => {
    const p = semanticToScreen(s.sx, s.sy, rect);
    return { id: s.id, x: p.x, y: p.y, r: signalRadius(s) + 2.2 };
  });

  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i];
        const b = pts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.r + b.r;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.01;
          const overlap = (minDist - dist) * 0.48;
          const nx = dx === 0 && dy === 0 ? ((i % 2 === 0 ? 1 : -1) * 0.7) : dx / dist;
          const ny = dx === 0 && dy === 0 ? 0.7 : dy / dist;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }
    }
  }

  const out = new Map<string, Point2D>();
  for (let i = 0; i < pts.length; i++) {
    out.set(pts[i].id, { x: pts[i].x, y: pts[i].y });
  }
  return out;
}

export function computePostPoints(posts: AiPostLite[], rect: PlotRect): Map<string, Point2D> {
  const out = new Map<string, Point2D>();
  for (let i = 0; i < posts.length; i++) {
    out.set(posts[i].id, semanticToScreen(posts[i].sx, posts[i].sy, rect));
  }
  return out;
}

export function computeBandForSignal(
  s: AiSignalItem,
  grayLow: number,
  grayHigh: number,
  vigieOn: boolean
): 'pruned' | 'gray' | 'auto' {
  if (vigieOn) {
    if (s.vigieStatus === 'promoted') return 'auto';
    if (s.vigieStatus === 'sybil_blocked') return 'pruned';
  }
  if (s.confidence >= grayHigh) return 'auto';
  if (s.confidence >= grayLow) return 'gray';
  return 'pruned';
}

/**
 * Derive one of the 4 living verification states for a probabilistic AI signal:
 * - `contested`: Vigie Sybil-blocked raid (when Vigie SIM is active) or dual-model dispute (Mistral ≠ gpt-oss)
 * - `consensus`: Vigie k>=3 human-cluster promotion ONLY (when Vigie SIM is active)
 * - `uncertain`: below grayLow confidence threshold (needs corroboration)
 * - `unverified_ai`: proposed by Albert in the Gray Zone (or high-confidence unverified match), awaiting human Switchboard consensus
 */
export function deriveVerificationState(
  s: AiSignalItem,
  grayLow: number,
  _grayHigh: number,
  vigieOn: boolean
): AiVerificationState {
  if (vigieOn && s.vigieStatus === 'sybil_blocked') return 'contested';
  if (vigieOn && s.vigieStatus === 'promoted') return 'consensus';
  if (s.disputed) return 'contested';
  if (s.confidence < grayLow) return 'uncertain';
  return 'unverified_ai';
}

export function filterVisibleSignal(
  s: AiSignalItem,
  filters: AiStampFilters,
  searchLower: string,
  caseMap: Map<string, AiCaseMeta>,
  postMap: Map<string, AiPostLite>,
  vigieOn = false
): boolean {
  if (filters.disputedOnly && !s.disputed) return false;
  const keepForVigie = vigieOn && s.vigieStatus !== 'none';
  if (!keepForVigie) {
    if (s.relation === 'TWISTED_IT' && !filters.TWISTED_IT) return false;
    if (s.relation === 'CALLS_IT_OUT' && !filters.CALLS_IT_OUT) return false;
    if (s.relation === 'SAME_STORY' && !filters.SAME_STORY) return false;
    if (s.relation === 'UNLABELED' && !filters.UNLABELED) return false;
    if (s.relation === 'UNRELATED' && !filters.UNRELATED) return false;
  }

  if (!searchLower) return true;
  const c = caseMap.get(s.caseId);
  if (
    c &&
    (c.title.toLowerCase().includes(searchLower) ||
      c.id.toLowerCase().includes(searchLower) ||
      c.num.toLowerCase().includes(searchLower))
  ) {
    return true;
  }
  if (s.sourceAuthor.toLowerCase().includes(searchLower) || s.targetAuthor.toLowerCase().includes(searchLower)) {
    return true;
  }
  if (s.framingShift.toLowerCase().includes(searchLower)) return true;
  if (s.twistedSpans.some((sp) => sp.toLowerCase().includes(searchLower))) return true;
  const pa = postMap.get(s.sourceId);
  const pb = postMap.get(s.targetId);
  if (pa && pa.text.toLowerCase().includes(searchLower)) return true;
  if (pb && pb.text.toLowerCase().includes(searchLower)) return true;
  return false;
}
