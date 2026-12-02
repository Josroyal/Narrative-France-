import type { AiBox, AiPoint } from './ecosystemLayout';
import type { AiCaseMeta, AiSignalItem, AiStamp, AiVerificationState } from './types';

export interface BloomLeaf {
  signal: AiSignalItem;
  angle: number;
  x: number;
  y: number;
  ring: 0 | 1;
  stemPath: string;
  state: AiVerificationState;
  priority: number;
  showMiniCard: boolean;
}

export interface BloomSector {
  key: AiStamp;
  label: string;
  tone: 'cut' | 'note' | 'ink' | 'muted';
  startAngle: number;
  endAngle: number;
  midAngle: number;
  hub: AiPoint;
  trunkPath: string;
  bracketPath: string;
  labelPos: AiPoint;
  labelAlign: 'start' | 'middle' | 'end';
  count: number;
  leaves: BloomLeaf[];
}

export interface BloomLayout {
  caseId: string;
  caseMeta: AiCaseMeta;
  center: AiPoint;
  innerRingR: number;
  outerRingR: number;
  bracketR: number;
  sectors: BloomSector[];
  leaves: BloomLeaf[];
  leafById: Map<string, BloomLeaf>;
  bounds: AiBox;
}

const SECTOR_SPECS: {
  key: AiStamp;
  label: string;
  tone: 'cut' | 'note' | 'ink' | 'muted';
}[] = [
  { key: 'TWISTED_IT', label: 'Wording changed', tone: 'cut' },
  { key: 'CALLS_IT_OUT', label: 'Calls out', tone: 'note' },
  { key: 'SAME_STORY', label: 'Same story', tone: 'ink' },
  { key: 'UNLABELED', label: 'Same topic', tone: 'muted' },
  { key: 'UNRELATED', label: 'Unrelated', tone: 'muted' },
];

const INNER_RING_R = 268;
const OUTER_RING_R = 334;
const SINGLE_RING_R = 286;
const HUB_R = 126;
const BRACKET_R = 392;
const LABEL_R = 420;
const SECTOR_GAP = 0.24;

function polar(cx: number, cy: number, r: number, angle: number): AiPoint {
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle),
  };
}

function signalPriority(s: AiSignalItem, state: AiVerificationState): number {
  const relBonus =
    s.relation === 'TWISTED_IT'
      ? 400
      : s.relation === 'CALLS_IT_OUT'
        ? 320
        : s.relation === 'SAME_STORY'
          ? 240
          : s.relation === 'UNLABELED'
            ? 80
            : 10;
  const stateBonus =
    state === 'consensus'
      ? 90
      : state === 'contested'
        ? 75
        : state === 'unverified_ai'
          ? 35
          : 0;
  return relBonus + stateBonus + s.confidence * 50 + Math.log10(Math.max(10, s.impactScore));
}

function sectorPhrase(count: number, label: string): string {
  if (count === 1) {
    if (label === 'Framing twists') return '1 framing twist';
    if (label === 'Topic matches') return '1 topic match';
    if (label === 'Calls out') return '1 call-out';
  }
  return `${count} ${label.toLowerCase()}`;
}

/**
 * Computes a non-overlapping botanical radial bloom layout (inspired by dandelion /
 * organic fan diagrams) around a story anchor so clicking any story or signal
 * smoothly reorganizes overlapping dots into breathable sectors and mini post-it cards.
 */
export function buildRadialBloomLayout(
  caseMeta: AiCaseMeta,
  signals: AiSignalItem[],
  stateBySignalId: Map<string, AiVerificationState>,
  focusedSignalId: string | null = null,
  center: AiPoint = { x: 960, y: 580 }
): BloomLayout {
  const byStamp = new Map<AiStamp, AiSignalItem[]>();
  for (const spec of SECTOR_SPECS) byStamp.set(spec.key, []);
  for (const s of signals) {
    const arr = byStamp.get(s.relation);
    if (arr) arr.push(s);
  }

  const activeSpecs = SECTOR_SPECS.map((spec) => {
    const list = [...(byStamp.get(spec.key) ?? [])].sort((a, b) => {
      const pa = signalPriority(a, stateBySignalId.get(a.id) ?? 'unverified_ai');
      const pb = signalPriority(b, stateBySignalId.get(b.id) ?? 'unverified_ai');
      return pb - pa;
    });
    return { ...spec, signals: list };
  }).filter((g) => g.signals.length > 0);

  const sectors: BloomSector[] = [];
  const leaves: BloomLeaf[] = [];
  const leafById = new Map<string, BloomLeaf>();

  if (activeSpecs.length > 0) {
    const isSingleSector = activeSpecs.length === 1;
    const totalGap = isSingleSector ? 0.55 : activeSpecs.length * SECTOR_GAP;
    const usableArc = Math.PI * 2 - totalGap;
    const weights = activeSpecs.map((g) => Math.max(1.8, Math.pow(g.signals.length, 0.72)));
    const totalWeight = weights.reduce((acc, w) => acc + w, 0);

    // Start at top-right (-110 deg) so framing twists land cleanly top/right first
    let cursor = -Math.PI * 0.62;

    activeSpecs.forEach((group, gIdx) => {
      const span = Math.max(0.32, (weights[gIdx] / totalWeight) * usableArc);
      const startAngle = cursor;
      const endAngle = cursor + span;
      const midAngle = (startAngle + endAngle) * 0.5;
      cursor = endAngle + (isSingleSector ? 0 : SECTOR_GAP);

      const hub = polar(center.x, center.y, HUB_R, midAngle);
      // Slight perpendicular bow on trunk for organic botanical grace
      const perp = midAngle + Math.PI / 2;
      const trunkCtrl = {
        x: (center.x + hub.x) * 0.5 + Math.cos(perp) * 18,
        y: (center.y + hub.y) * 0.5 + Math.sin(perp) * 18,
      };
      const trunkPath = `M ${center.x.toFixed(1)} ${center.y.toFixed(1)} Q ${trunkCtrl.x.toFixed(1)} ${trunkCtrl.y.toFixed(1)}, ${hub.x.toFixed(1)} ${hub.y.toFixed(1)}`;

      const bStart = polar(center.x, center.y, BRACKET_R, startAngle);
      const bEnd = polar(center.x, center.y, BRACKET_R, endAngle);
      const largeArc = span > Math.PI ? 1 : 0;
      const bracketPath = `M ${bStart.x.toFixed(1)} ${bStart.y.toFixed(1)} A ${BRACKET_R} ${BRACKET_R} 0 ${largeArc} 1 ${bEnd.x.toFixed(1)} ${bEnd.y.toFixed(1)}`;

      const labelPos = polar(center.x, center.y, LABEL_R, midAngle);
      const cosM = Math.cos(midAngle);
      const labelAlign: 'start' | 'middle' | 'end' =
        Math.abs(cosM) < 0.25 ? 'middle' : cosM > 0 ? 'start' : 'end';

      const n = group.signals.length;
      const dense = n > 6 || span / Math.max(1, n) < 0.22;
      const sectorLeaves: BloomLeaf[] = group.signals.map((sig, idx) => {
        const t = n === 1 ? 0.5 : idx / (n - 1);
        const edgePad = Math.min(0.08, span * 0.14);
        const angle =
          n === 1 ? midAngle : startAngle + edgePad + t * Math.max(0.04, span - edgePad * 2);
        const ring: 0 | 1 = dense ? (idx % 2 === 0 ? 0 : 1) : 0;
        const r = dense ? (ring === 0 ? INNER_RING_R : OUTER_RING_R) : SINGLE_RING_R;
        const pt = polar(center.x, center.y, r, angle);

        const c1 = polar(center.x, center.y, HUB_R + (r - HUB_R) * 0.36, midAngle);
        const c2 = polar(center.x, center.y, HUB_R + (r - HUB_R) * 0.68, angle);
        const stemPath = `M ${hub.x.toFixed(1)} ${hub.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;

        const state = stateBySignalId.get(sig.id) ?? 'unverified_ai';
        const leaf: BloomLeaf = {
          signal: sig,
          angle,
          x: pt.x,
          y: pt.y,
          ring,
          stemPath,
          state,
          priority: signalPriority(sig, state),
          showMiniCard: false,
        };
        leaves.push(leaf);
        leafById.set(sig.id, leaf);
        return leaf;
      });

      sectors.push({
        key: group.key,
        label: sectorPhrase(n, group.label),
        tone: group.tone,
        startAngle,
        endAngle,
        midAngle,
        hub,
        trunkPath,
        bracketPath,
        labelPos,
        labelAlign,
        count: n,
        leaves: sectorLeaves,
      });
    });

    // Select up to 6 priority leaves for simultaneous non-overlapping mini post-it cards
    const angularDist = (a: number, b: number): number => {
      const d = Math.abs(a - b) % (Math.PI * 2);
      return d > Math.PI ? Math.PI * 2 - d : d;
    };
    const chosenAngles: number[] = [];
    const focusedLeaf = focusedSignalId ? leafById.get(focusedSignalId) : undefined;
    if (focusedLeaf) {
      focusedLeaf.showMiniCard = true;
      chosenAngles.push(focusedLeaf.angle);
    }

    const sortedCandidates = [...leaves].sort((a, b) => b.priority - a.priority);
    const maxCards = 5;
    for (const cand of sortedCandidates) {
      if (chosenAngles.length >= maxCards) break;
      if (cand.showMiniCard) continue;
      if (chosenAngles.some((ang) => angularDist(ang, cand.angle) < 0.44)) continue;
      cand.showMiniCard = true;
      chosenAngles.push(cand.angle);
    }
  }

  return {
    caseId: caseMeta.id,
    caseMeta,
    center,
    innerRingR: INNER_RING_R,
    outerRingR: OUTER_RING_R,
    bracketR: BRACKET_R,
    sectors,
    leaves,
    leafById,
    bounds: {
      x: center.x - 530,
      y: center.y - 475,
      w: 1060,
      h: 950,
    },
  };
}
