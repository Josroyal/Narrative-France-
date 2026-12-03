import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ACTION_META } from '../../switchboard/data';
import { SoundFX } from '../../switchboard/sfx';
import type { CaseGraphLayout, GraphEdgeItem, GraphNodeItem, StampAction } from '../../switchboard/types';
import { PixelIcon, PixelText } from './PixelIcon';
import { useT } from '../../i18n/i18n';

export interface CaseBoardGraphProps {
  layout: CaseGraphLayout;
  mode: 'beat' | 'full' | 'live';
  /** 0-based card index (0..4) that was just stamped and should animate slowly in 'beat' mode. */
  activeCardIndex?: number;
  /** Number of links stamped/pinned so far in 'live' mode (0..totalLinks). */
  revealedCount?: number;
  /** 0-based card index currently playing its slow pin animation in 'live' mode. */
  activeAnimateStep?: number | null;
  /** 0-based card index currently on the Signal Desk awaiting a stamp in 'live' mode. */
  pendingCardIndex?: number | null;
  /** Hovered/focused stamp key on the Signal Desk to dynamically tint/style the ghost wire in 'live' mode. */
  liveHoveredAction?: StampAction | null;
  /** Sleek compact CRT debrief note shown at the bottom of the live board once pinning settles. */
  compactBeatNote?: string | null;
  /** Total links in the shift (default 5). */
  totalLinks?: number;
  /** True when activeCardIndex is the final link of the shift. */
  isFinalLink?: boolean;
  /** Editorial beat note revealed once the node pins onto the drafting board. */
  beatNote?: string;
  /** Clicking any unlocked node opens NodeInspectModal. */
  onInspectNode?: (nodeIdx: number) => void;
  /** Advances from the beat screen to the next link or end-of-shift debrief. */
  onContinue?: () => void;
  /** Optional callback fired when the pin lands (e.g. for confetti / particle bursts). */
  onPinLanded?: (color: string) => void;
  /** Compact height variant for archive dossier modals. */
  compact?: boolean;
}

interface SvgPt {
  x: number;
  y: number;
}

const VB_W = 800;
const VB_H = 540;

// Deliberately paced ~0.95s plotter wire draw -> 8-bit pixel thumbtack drop -> Origin-to-Node propagation pulse
const EDGE_DELAY_MS = 180;
const EDGE_DRAW_MS = 950;
const TACK_DROP_MS = 280;
const TACK_RECOIL_MS = 140;
const PIN_TOUCHDOWN_MS = EDGE_DELAY_MS + EDGE_DRAW_MS + TACK_DROP_MS;
const BEAT_READY_MS = PIN_TOUCHDOWN_MS + TACK_RECOIL_MS;
const PULSE_START_MS = PIN_TOUCHDOWN_MS + 40;
const CUT_SPARK_START_MS = EDGE_DELAY_MS + EDGE_DRAW_MS * 0.78;
const CUT_SPARK_MS = 520;

// Deterministic 8-bit spark rays for UNRELATED scissor-cut pop
const CUT_SPARK_VECTORS: ReadonlyArray<{ dx: number; dy: number; size: number; color: string }> = [
  { dx: -26, dy: -22, size: 5, color: '#E1000F' },
  { dx: 26, dy: -20, size: 5, color: '#1C1C1C' },
  { dx: -28, dy: 16, size: 4, color: '#55534D' },
  { dx: 24, dy: 22, size: 5, color: '#E1000F' },
  { dx: 0, dy: -30, size: 4, color: '#E1000F' },
  { dx: 0, dy: 28, size: 4, color: '#1C1C1C' },
  { dx: -34, dy: -2, size: 4, color: '#1C1C1C' },
  { dx: 34, dy: 2, size: 4, color: '#55534D' },
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInQuad(t: number): number {
  const x = clamp01(t);
  return x * x;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function toSvgCoords(pt: { x: number; y: number }): SvgPt {
  return {
    x: (pt.x / 100) * VB_W,
    y: (pt.y / 100) * VB_H,
  };
}

/**
 * Generates semantic 8-bit blueprint wire polyline points:
 * - TWISTED_IT: sharp zigzag distortion wire (immediately recognizable mutation!)
 * - UNRELATED: dashed snipped noise branch
 * - SAME_STORY / CALLS_IT_OUT: crisp direct blueprint signal wire
 */
function buildSemanticEdgePoints(
  edge: Pick<GraphEdgeItem, 'from' | 'to' | 'action'>,
  overrideAction?: StampAction,
): SvgPt[] {
  const p1 = toSvgCoords(edge.from);
  const p2 = toSvgCoords(edge.to);
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const action = overrideAction ?? edge.action;

  if (action === 'TWISTED_IT') {
    const amp = 15;
    return [
      p1,
      { x: p1.x + dx * 0.22 + nx * amp, y: p1.y + dy * 0.22 + ny * amp },
      { x: p1.x + dx * 0.42 - nx * amp, y: p1.y + dy * 0.42 - ny * amp },
      { x: p1.x + dx * 0.62 + nx * amp, y: p1.y + dy * 0.62 + ny * amp },
      { x: p1.x + dx * 0.8 - nx * (amp * 0.7), y: p1.y + dy * 0.8 - ny * (amp * 0.7) },
      p2,
    ];
  }

  return [p1, p2];
}

function pointsToPathD(pts: SvgPt[]): string {
  if (pts.length === 0) return '';
  return (
    `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} ` +
    pts
      .slice(1)
      .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ')
  );
}

interface PolylineSampler {
  points: SvgPt[];
  cumLengths: number[];
  totalLength: number;
}

function createPolylineSampler(points: SvgPt[]): PolylineSampler {
  const cumLengths: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    cumLengths.push(total);
  }
  return { points, cumLengths, totalLength: total };
}

function samplePolyline(sampler: PolylineSampler, t: number): SvgPt | null {
  const { points, cumLengths, totalLength } = sampler;
  if (points.length === 0) return null;
  if (points.length === 1 || totalLength <= 0.001) return points[0];

  const target = clamp01(t) * totalLength;
  for (let i = 1; i < cumLengths.length; i++) {
    if (target <= cumLengths[i] || i === cumLengths.length - 1) {
      const segStart = cumLengths[i - 1];
      const segLen = Math.max(0.0001, cumLengths[i] - segStart);
      const localT = clamp01((target - segStart) / segLen);
      const a = points[i - 1];
      const b = points[i];
      return {
        x: a.x + (b.x - a.x) * localT,
        y: a.y + (b.y - a.y) * localT,
      };
    }
  }
  return points[points.length - 1];
}

function getActionColor(action: StampAction): string {
  if (action === 'SAME_STORY') return '#1C1C1C';
  if (action === 'UNRELATED') return '#55534D';
  return ACTION_META[action].color;
}

function getLiveHoverColor(action: StampAction | null | undefined): string {
  if (!action) return '#1C1C1C';
  if (action === 'SAME_STORY') return '#1C1C1C';
  if (action === 'TWISTED_IT') return '#E1000F';
  if (action === 'CALLS_IT_OUT') return '#0E7C55';
  return '#55534D';
}

function getTwistedEvidenceWord(node?: GraphNodeItem): string | null {
  if (!node || node.action !== 'TWISTED_IT') return null;
  const raw =
    (node.highlightedWords && node.highlightedWords.length > 0
      ? node.highlightedWords[0]
      : node.bullseyeWords?.[0]) ?? '';
  const cleaned = raw.trim().replace(/^[^a-zA-Z0-9À-ÿ'-]+|[^a-zA-Z0-9À-ÿ'-]+$/g, '');
  if (!cleaned) return null;
  return cleaned.toUpperCase().slice(0, 16);
}

/**
 * Authentic crispEdges 8-bit pixel thumbtack / push-pin SVG with Z-depth shadow.
 * When dropping onto the board, the tack plunges from above while its pixel shadow shrinks into place.
 */
const PixelThumbtack: React.FC<{
  accent: string;
  dropProgress: number; // 0..1 while plunging, 1 = settled
  recoilProgress: number; // 0..1 brief impact recoil after touchdown
  visible?: boolean;
}> = ({ accent, dropProgress, recoilProgress, visible = true }) => {
  if (!visible) return null;

  const t = clamp01(dropProgress);
  const dropCurve = easeInQuad(t);
  const recoilOffset = t >= 1 ? Math.sin(clamp01(recoilProgress) * Math.PI) * 2.5 : 0;

  const tackY = -36 * (1 - dropCurve) + recoilOffset;
  const tackScale = 1 + 0.36 * (1 - dropCurve);

  // Pixel shadow anchored to the card top-center: starts wide & offset, shrinks tightly on touchdown
  const shadowScale = 1 + 0.85 * (1 - dropCurve);
  const shadowOffsetX = 6 * (1 - dropCurve);
  const shadowOffsetY = 4 * (1 - dropCurve);
  const shadowOpacity = 0.22 + 0.56 * dropCurve;

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 w-5 h-6 flex items-end justify-center z-20"
    >
      {/* Anchored pixel shadow underneath thumbtack (shrinks into place as Z-height closes) */}
      <svg
        viewBox="0 0 16 6"
        shapeRendering="crispEdges"
        className="absolute bottom-[1px] left-1/2 w-4 h-1.5"
        style={{
          opacity: shadowOpacity,
          transform: `translate(calc(-50% + ${shadowOffsetX.toFixed(1)}px), ${shadowOffsetY.toFixed(1)}px) scale(${shadowScale.toFixed(2)})`,
        }}
      >
        <rect x="3" y="1" width="10" height="4" fill="#E4E0D5" />
        <rect x="1" y="2" width="14" height="2" fill="#E4E0D5" />
      </svg>

      {/* 8-bit Pixel Thumbtack Sprite */}
      <svg
        viewBox="0 0 16 20"
        shapeRendering="crispEdges"
        className="w-5 h-6 relative overflow-visible"
        style={{
          transform: `translateY(${tackY.toFixed(1)}px) scale(${tackScale.toFixed(3)})`,
          transformOrigin: 'center bottom',
        }}
      >
        {/* Outer pixel silhouette */}
        <rect x="4" y="0" width="8" height="2" fill="#E5E1D7" />
        <rect x="2" y="2" width="12" height="5" fill="#E5E1D7" />
        <rect x="4" y="7" width="8" height="3" fill="#E5E1D7" />
        <rect x="2" y="10" width="12" height="4" fill="#E5E1D7" />
        {/* Colored push-pin dome head */}
        <rect x="4" y="2" width="8" height="4" fill={accent} />
        <rect x="3" y="3" width="10" height="3" fill={accent} />
        {/* Crisp specular pixel shine */}
        <rect x="4" y="2" width="3" height="2" fill="#1C1C1C" fillOpacity={0.85} />
        <rect x="7" y="2" width="1" height="1" fill="#1C1C1C" fillOpacity={0.5} />
        {/* Pin waist & collar */}
        <rect x="5" y="7" width="6" height="3" fill={accent} fillOpacity={0.82} />
        <rect x="3" y="11" width="10" height="2" fill={accent} />
        <rect x="4" y="11" width="3" height="1" fill="#1C1C1C" fillOpacity={0.65} />
        {/* Steel pixel needle */}
        <rect x="7" y="14" width="2" height="5" fill="#1C1C1C" />
        <rect x="7" y="14" width="1" height="4" fill="#1C1C1C" />
        <rect x="7" y="18" width="2" height="2" fill="#E5E1D7" />
      </svg>
    </span>
  );
};

export const CaseBoardGraph: React.FC<CaseBoardGraphProps> = ({
  layout,
  mode,
  activeCardIndex = -1,
  revealedCount,
  activeAnimateStep = null,
  pendingCardIndex = null,
  liveHoveredAction = null,
  compactBeatNote = null,
  totalLinks = 5,
  isFinalLink = false,
  beatNote,
  onInspectNode,
  onContinue,
  onPinLanded,
  compact = false,
}) => {
  const tx = useT();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const pixGlowId = `sb-pixglow-${uid}`;

  const isBeat = mode === 'beat';
  const isLive = mode === 'live';

  const nodeByIdx = useMemo(() => {
    const map = new Map<number, GraphNodeItem>();
    for (const n of layout.nodes) {
      map.set(n.nodeIdx, n);
    }
    return map;
  }, [layout.nodes]);

  const unlockedLinkNodes = useMemo(
    () => layout.nodes.filter((n) => n.unlocked && n.nodeIdx > 0),
    [layout.nodes],
  );
  const pinnedCount = revealedCount ?? unlockedLinkNodes.length;
  const latestUnlockedNodeIdx =
    unlockedLinkNodes.length > 0 ? unlockedLinkNodes[unlockedLinkNodes.length - 1].nodeIdx : -1;

  // Target node that auto-animates when entering 'beat' mode or right when a stamp lands in 'live' mode
  const autoTargetNodeIdx = useMemo(() => {
    if (isBeat && activeCardIndex >= 0) {
      return activeCardIndex + 1;
    }
    if (isLive && activeAnimateStep !== null && activeAnimateStep >= 0) {
      const candidateIdx = activeAnimateStep + 1;
      if (nodeByIdx.get(candidateIdx)?.unlocked) {
        return candidateIdx;
      }
    }
    return -1;
  }, [isBeat, isLive, activeCardIndex, activeAnimateStep, nodeByIdx]);

  // Context key invalidates any previous manual Replay Pin as soon as the shift/card/mode advances
  const animContextKey = `${mode}:${layout.caseNum}:${activeCardIndex}:${activeAnimateStep ?? 'none'}:${pendingCardIndex ?? 'none'}:${pinnedCount}`;

  const [manualReplay, setManualReplay] = useState<{
    seq: number;
    nodeIdx: number;
    contextKey: string;
  }>({ seq: 0, nodeIdx: -1, contextKey: '' });

  const activeManualReplay = manualReplay.contextKey === animContextKey ? manualReplay : null;

  // Effective node currently playing the slow ~0.95s plotter wire trace -> thumbtack drop -> pulse
  const effectiveAnimatedNodeIdx = useMemo(() => {
    if (activeManualReplay && activeManualReplay.nodeIdx > 0) {
      return activeManualReplay.nodeIdx;
    }
    return autoTargetNodeIdx;
  }, [activeManualReplay, autoTargetNodeIdx]);

  const currentAnimKey = `${animContextKey}:${activeManualReplay?.seq ?? 0}:${effectiveAnimatedNodeIdx}`;

  const [animState, setAnimState] = useState<{ key: string; elapsedMs: number }>(() => ({
    key: '',
    elapsedMs: isBeat ? 0 : 9999,
  }));

  const rafIdRef = useRef<number | null>(null);
  const pinTriggeredRef = useRef(false);
  const onPinLandedRef = useRef(onPinLanded);
  onPinLandedRef.current = onPinLanded;

  const activeNode: GraphNodeItem | undefined = useMemo(
    () =>
      effectiveAnimatedNodeIdx >= 0 ? nodeByIdx.get(effectiveAnimatedNodeIdx) : undefined,
    [nodeByIdx, effectiveAnimatedNodeIdx],
  );

  const activeEdge: GraphEdgeItem | undefined = useMemo(
    () =>
      effectiveAnimatedNodeIdx > 0
        ? layout.edges.find((e) => e.toNodeIdx === effectiveAnimatedNodeIdx && e.unlocked)
        : undefined,
    [layout.edges, effectiveAnimatedNodeIdx],
  );

  const activeAction: StampAction | null =
    activeNode && activeNode.action !== 'ORIGIN' ? activeNode.action : null;

  const activeMeta = activeAction ? ACTION_META[activeAction] : null;
  const activeColor = activeAction ? getActionColor(activeAction) : '#1C1C1C';

  // Active edge polyline sampler for glowing 8-bit plotter head
  const activeEdgeSampler = useMemo(
    () => (activeEdge ? createPolylineSampler(buildSemanticEdgePoints(activeEdge)) : null),
    [activeEdge],
  );

  // Origin (node 0) -> ancestor chain -> newly pinned node polyline for signal propagation packet
  const propagationChain = useMemo(() => {
    if (effectiveAnimatedNodeIdx <= 0 || activeAction === 'UNRELATED') return null;

    const edgeByTo = new Map<number, GraphEdgeItem>();
    for (const e of layout.edges) {
      if (e.unlocked) edgeByTo.set(e.toNodeIdx, e);
    }

    const chainEdges: GraphEdgeItem[] = [];
    const visited = new Set<number>();
    let curr = effectiveAnimatedNodeIdx;

    while (curr > 0 && !visited.has(curr)) {
      visited.add(curr);
      const incoming = edgeByTo.get(curr);
      if (!incoming) break;
      chainEdges.unshift(incoming);
      curr = incoming.fromNodeIdx;
    }

    if (chainEdges.length === 0) return null;

    const combinedPoints: SvgPt[] = [];
    const nodeWaypoints: Array<{ nodeIdx: number; pos: SvgPt; dist: number }> = [];
    let runningDist = 0;

    chainEdges.forEach((edge, idx) => {
      const pts = buildSemanticEdgePoints(edge);
      if (idx === 0) {
        combinedPoints.push(pts[0]);
        nodeWaypoints.push({ nodeIdx: edge.fromNodeIdx, pos: pts[0], dist: 0 });
      }
      for (let i = 1; i < pts.length; i++) {
        const prev = combinedPoints[combinedPoints.length - 1];
        runningDist += Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y);
        combinedPoints.push(pts[i]);
      }
      nodeWaypoints.push({
        nodeIdx: edge.toNodeIdx,
        pos: pts[pts.length - 1],
        dist: runningDist,
      });
    });

    const sampler = createPolylineSampler(combinedPoints);
    const total = Math.max(1, sampler.totalLength);
    const durationMs = Math.min(1150, 560 + chainEdges.length * 185);

    return {
      sampler,
      durationMs,
      hopCount: chainEdges.length,
      waypoints: nodeWaypoints.map((w) => ({
        nodeIdx: w.nodeIdx,
        pos: w.pos,
        fraction: w.dist / total,
      })),
    };
  }, [effectiveAnimatedNodeIdx, activeAction, layout.edges]);

  const totalAnimMs = useMemo(() => {
    if (propagationChain) {
      return Math.max(BEAT_READY_MS + 350, PULSE_START_MS + propagationChain.durationMs + 220);
    }
    return BEAT_READY_MS + 420;
  }, [propagationChain]);

  const shouldAnimate = effectiveAnimatedNodeIdx > 0;
  const reducedMotion = prefersReducedMotion();

  // Zero-flicker elapsed time: on the first render of a new animation key, immediately start at 0ms
  const elapsedMs = !shouldAnimate || reducedMotion
    ? totalAnimMs
    : animState.key === currentAnimKey
      ? animState.elapsedMs
      : 0;

  // Run slow deliberate ~0.95s plotter wire trace -> thumbtack drop -> signal propagation pulse
  useEffect(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (!shouldAnimate) {
      setAnimState({ key: currentAnimKey, elapsedMs: totalAnimMs });
      return;
    }

    if (prefersReducedMotion()) {
      pinTriggeredRef.current = true;
      setAnimState({ key: currentAnimKey, elapsedMs: totalAnimMs });
      return;
    }

    pinTriggeredRef.current = false;
    setAnimState({ key: currentAnimKey, elapsedMs: 0 });
    SoundFX.plotterDraw();

    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      setAnimState({ key: currentAnimKey, elapsedMs: elapsed });

      // Trigger tactile pinThunk & particle burst right on 8-bit thumbtack touchdown!
      if (!pinTriggeredRef.current && elapsed >= PIN_TOUCHDOWN_MS) {
        pinTriggeredRef.current = true;
        SoundFX.pinThunk();
        onPinLandedRef.current?.(activeColor);
      }

      if (elapsed < totalAnimMs) {
        rafIdRef.current = requestAnimationFrame(step);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(step);
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [shouldAnimate, currentAnimKey, activeColor, totalAnimMs]);

  const isAnimatingNow = shouldAnimate && elapsedMs < totalAnimMs;

  // Allow pressing Enter to continue in 'beat' mode once the thumbtack touches down and settles
  const isPinSettled = !shouldAnimate || elapsedMs >= BEAT_READY_MS;
  const isBeatReady = !isBeat || isPinSettled;

  useEffect(() => {
    if (!isBeat || !isBeatReady || !onContinue) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (document.querySelector('dialog[open]')) return;
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'BUTTON' || activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
        e.preventDefault();
        SoundFX.keyClick();
        onContinue();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isBeat, isBeatReady, onContinue]);

  const handleReplayPin = useCallback(() => {
    const replayIdx = autoTargetNodeIdx > 0 ? autoTargetNodeIdx : latestUnlockedNodeIdx;
    if (replayIdx <= 0) return;
    SoundFX.keyClick();
    setManualReplay((prev) => ({
      seq: prev.seq + 1,
      nodeIdx: replayIdx,
      contextKey: animContextKey,
    }));
  }, [autoTargetNodeIdx, latestUnlockedNodeIdx, animContextKey]);

  const handleSkipAnimation = useCallback(() => {
    if (!isAnimatingNow) return;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (!pinTriggeredRef.current) {
      pinTriggeredRef.current = true;
      SoundFX.pinThunk();
      onPinLandedRef.current?.(activeColor);
    } else {
      SoundFX.keyClick();
    }
    setAnimState({ key: currentAnimKey, elapsedMs: totalAnimMs });
  }, [isAnimatingNow, activeColor, currentAnimKey, totalAnimMs]);

  const edgeDrawProgress = shouldAnimate
    ? easeOutCubic((elapsedMs - EDGE_DELAY_MS) / EDGE_DRAW_MS)
    : 1;

  // Plotter tip position while wire draws
  const tipPoint = useMemo(() => {
    if (!activeEdgeSampler || !isAnimatingNow) return null;
    if (edgeDrawProgress <= 0.01 || edgeDrawProgress >= 0.995) return null;
    return samplePolyline(activeEdgeSampler, edgeDrawProgress);
  }, [activeEdgeSampler, isAnimatingNow, edgeDrawProgress]);

  // Card reveal & 8-bit pixel thumbtack Z-depth drop timings
  const cardAppearRaw = clamp01((elapsedMs - (EDGE_DELAY_MS + EDGE_DRAW_MS - 60)) / 180);
  const tackDropRaw = clamp01((elapsedMs - (EDGE_DELAY_MS + EDGE_DRAW_MS)) / TACK_DROP_MS);
  const tackRecoilRaw = clamp01((elapsedMs - PIN_TOUCHDOWN_MS) / TACK_RECOIL_MS);

  const cardPinScale =
    cardAppearRaw === 0 ? 1.14 : 1 + (1 - easeOutBack(cardAppearRaw)) * 0.14;
  const cardPinOpacity = cardAppearRaw === 0 ? 0 : Math.min(1, cardAppearRaw * 2.2);
  const cardImpactOffsetY =
    tackDropRaw >= 1 && tackRecoilRaw < 1 ? Math.sin(tackRecoilRaw * Math.PI) * 2.5 : 0;

  // Sonar ring expands from the newly pinned node right on thumbtack touchdown
  const sonarProgress = clamp01((elapsedMs - PIN_TOUCHDOWN_MS) / 860);

  // Origin-to-Node propagating 8-bit pixel signal packet (non-UNRELATED edges)
  const pulseRaw = propagationChain
    ? (elapsedMs - PULSE_START_MS) / propagationChain.durationMs
    : -1;
  const isPulseActive = propagationChain !== null && pulseRaw >= 0 && pulseRaw <= 1.08;
  const pulseHead = useMemo(() => {
    if (!propagationChain || !isPulseActive || pulseRaw > 1) return null;
    return samplePolyline(propagationChain.sampler, pulseRaw);
  }, [propagationChain, isPulseActive, pulseRaw]);

  const pulseTrail = useMemo(() => {
    if (!propagationChain || !isPulseActive) return [];
    const offsets = [0.032, 0.068, 0.105, 0.145];
    const pts: Array<{ pt: SvgPt; opacity: number; size: number }> = [];
    offsets.forEach((off, i) => {
      const sampleT = pulseRaw - off;
      if (sampleT >= 0 && sampleT <= 1) {
        const pt = samplePolyline(propagationChain.sampler, sampleT);
        if (pt) {
          pts.push({
            pt,
            opacity: Math.max(0.18, 0.85 - i * 0.19),
            size: Math.max(4, 8 - i),
          });
        }
      }
    });
    return pts;
  }, [propagationChain, isPulseActive, pulseRaw]);

  // Scissor-cut red/slate spark pop for UNRELATED noise edges
  const cutSparkRaw =
    activeAction === 'UNRELATED' && activeEdge
      ? (elapsedMs - CUT_SPARK_START_MS) / CUT_SPARK_MS
      : -1;
  const cutSparkOrigin =
    activeAction === 'UNRELATED' && activeEdge && cutSparkRaw > 0.01 && cutSparkRaw < 0.99
      ? toSvgCoords(activeEdge.mid)
      : null;

  const resolvedBeatNote =
    tx(beatNote ?? activeNode?.beatNote ?? 'Stamped wire pinned to the Case Board.');

  const pendingNodeIdx =
    isLive && pendingCardIndex !== null && pendingCardIndex >= 0 ? pendingCardIndex + 1 : -1;
  const pendingEdge = useMemo(
    () =>
      pendingNodeIdx > 0
        ? layout.edges.find((e) => e.toNodeIdx === pendingNodeIdx && !e.unlocked)
        : undefined,
    [layout.edges, pendingNodeIdx],
  );
  const liveHoverColor = getLiveHoverColor(liveHoveredAction);
  const liveHoverMeta = liveHoveredAction ? ACTION_META[liveHoveredAction] : null;
  const hasAnyPinnedLink = layout.edges.some((e) => e.unlocked);

  const boardHeightClass = isLive
    ? 'flex-1 min-h-[380px]'
    : compact
      ? 'h-[350px] sm:h-[375px]'
      : isBeat
        ? 'h-[400px] sm:h-[440px]'
        : 'h-[385px] sm:h-[420px]';

  const activeNodeSvgPos = activeNode ? toSvgCoords(activeNode.pos) : null;

  return (
    <section
      aria-label={tx('Case Board Graph for Case #{c}', { c: layout.caseNum })}
      className={
        isLive
          ? 'console-panel flex-1 flex flex-col min-h-0 p-3'
          : 'console-panel animate-board-in p-3.5 sm:p-5'
      }
    >
      {/* 8-Bit Arcade Console Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          isLive ? 'mb-2.5 shrink-0' : 'gap-2.5 mb-3'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`w-2.5 h-2.5 border border-[#1C1C1C] shrink-0 ${
                (isBeat && !isBeatReady) || (isLive && isAnimatingNow)
                  ? 'bg-[#1C1C1C] animate-ping'
                  : 'bg-[#1C1C1C] shadow-[0_0_8px_#CFCAC0]'
              }`}
            />
            <span
              className={`font-arcade text-[#1C1C1C] ${
                isLive ? 'text-[8.5px] xl:text-[9.5px]' : 'text-[9px] sm:text-[10px]'
              }`}
            >
              <PixelText text={tx(isLive
                ? '📋 LIVE CASE BOARD'
                : isBeat
                  ? '📋 CASE BOARD UPDATE'
                  : '📋 YOUR CASE MAP')} />
            </span>
          </div>
          <div
            className={`font-arcade text-[#1C1C1C] truncate ${
              isLive ? 'text-[9px] xl:text-[10px] mt-1' : 'text-[10px] sm:text-xs mt-1.5'
            }`}
          >
            {tx('CASE #{c}', { c: layout.caseNum })} · {tx(layout.title)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
          {isLive && (
            <span className="crt-well px-2 py-1 font-arcade text-[7.5px] xl:text-[8px] text-[#0E7C55]">
              {tx('{n} / {t} PINNED', { n: pinnedCount, t: totalLinks })}
            </span>
          )}

          {isBeat && activeCardIndex >= 0 && (
            <span className="crt-well px-2.5 py-1.5 font-arcade text-[8px] sm:text-[9px] text-[#0E7C55]">
              {tx('LINK {n} OF {t} PINNED', { n: activeCardIndex + 1, t: totalLinks })}
            </span>
          )}

          {isAnimatingNow && (
            <button
              type="button"
              onClick={handleSkipAnimation}
              className={`mech-key bg-[#EFEDE7] text-[#55534D] hover:text-[#1C1C1C] font-arcade text-[7.5px] inline-flex items-center gap-1 ${
                isLive ? 'px-2 py-1' : 'px-2 py-1.5'
              }`}
              title={tx('Skip pinning animation and settle immediately')}
            >
              <span>{tx('SKIP >>')}</span>
            </button>
          )}

          {(isBeat || hasAnyPinnedLink) && (
            <button
              type="button"
              onClick={handleReplayPin}
              className={`mech-key bg-[#F4F2EE] text-[#1C1C1C] font-arcade inline-flex items-center gap-1 ${
                isLive ? 'px-2 py-1 text-[7.5px]' : 'px-2.5 py-1.5 text-[8px] gap-1.5'
              }`}
              title={tx('Replay slow wire-draw, thumbtack drop, and signal pulse')}
            >
              <span>{tx('↺ REPLAY PIN')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Chunky 8-Bit Blueprint Drafting Board Canvas */}
      <div
        onClick={isAnimatingNow ? handleSkipAnimation : undefined}
        title={isAnimatingNow ? tx('Click background to skip pinning animation') : undefined}
        className={`drafting-board relative w-full ${boardHeightClass} overflow-hidden select-none ${
          isAnimatingNow ? 'cursor-pointer' : ''
        }`}
        style={{
          backgroundColor: '#EAE7E0',
          backgroundImage: [
            'radial-gradient(circle at 50% 42%, rgba(28, 28, 28, 0.02) 0%, rgba(28, 28, 28, 0.00) 68%)',
            'linear-gradient(rgba(28, 28, 28, 0.02) 1px, transparent 1px)',
            'linear-gradient(90deg, rgba(28, 28, 28, 0.02) 1px, transparent 1px)',
          ].join(', '),
          backgroundSize: '100% 100%, 20px 20px, 20px 20px',
          border: '3px solid #C9C4B8',
          boxShadow: 'inset 0 0 42px rgba(28, 28, 28, 0.12)',
        }}
      >
        {/* Pixel Registration Corner Markers */}
        <div className="pointer-events-none absolute top-2 left-2.5 font-arcade text-[7px] text-[#1C1C1C]/55">
          GRID·FR-0{layout.caseNum}
        </div>
        <div className="pointer-events-none absolute top-2 right-2.5 font-arcade text-[7px] text-[#55534D]/80">
          <PixelText text={tx(isAnimatingNow ? '⚡ TAP BOARD TO SKIP' : '👆 TAP NODE TO INSPECT')} />
        </div>

        {/* SVG Signal Wires, Pixel Plotter Head, Signal Propagation Packet & Sonar Rings */}
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <filter id={pixGlowId} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Ghost Blueprint Wires for Unverified Slots */}
          {layout.edges
            .filter((e) => !e.unlocked)
            .map((edge) => {
              const isLivePendingEdge = isLive && edge.toNodeIdx === pendingNodeIdx;
              if (isLivePendingEdge) {
                const ghostPts = buildSemanticEdgePoints(
                  edge,
                  liveHoveredAction ?? 'SAME_STORY',
                );
                const ghostD = pointsToPathD(ghostPts);
                const dashPattern =
                  liveHoveredAction === 'UNRELATED'
                    ? '10 9'
                    : liveHoveredAction === 'SAME_STORY'
                      ? '8 5'
                      : '6 6';
                return (
                  <g key={`ghost-pending-${edge.id}`}>
                    {/* Soft reactive glow behind active pending ghost wire */}
                    <path
                      d={ghostD}
                      fill="none"
                      stroke={liveHoverColor}
                      strokeWidth={liveHoveredAction ? 9 : 6}
                      strokeLinecap="square"
                      strokeLinejoin="miter"
                      strokeOpacity={liveHoveredAction ? 0.24 : 0.14}
                      strokeDasharray={dashPattern}
                    />
                    <path
                      d={ghostD}
                      fill="none"
                      stroke={liveHoverColor}
                      strokeWidth={liveHoveredAction ? 3.5 : 2.6}
                      strokeLinecap="square"
                      strokeLinejoin="miter"
                      strokeOpacity={liveHoveredAction ? 0.92 : 0.72}
                      style={{ strokeDasharray: dashPattern }}
                      className={reducedMotion ? undefined : 'wire-dashed'}
                    />
                  </g>
                );
              }

              const p1 = toSvgCoords(edge.from);
              const p2 = toSvgCoords(edge.to);
              return (
                <line
                  key={`ghost-${edge.id}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#F9F9F7"
                  strokeWidth={2}
                  strokeDasharray="6 6"
                />
              );
            })}

          {/* Unlocked Semantic Signal Wires */}
          {layout.edges
            .filter((e) => e.unlocked)
            .map((edge) => {
              const isAnimating = edge.toNodeIdx === effectiveAnimatedNodeIdx;
              const d = pointsToPathD(buildSemanticEdgePoints(edge));
              const color = getActionColor(edge.action);
              const isCut = edge.action === 'UNRELATED';
              const drawT = isAnimating ? edgeDrawProgress : 1;
              const isDashedCut = isCut && (!isAnimating || drawT >= 0.995);

              return (
                <g key={edge.id}>
                  {/* Outer neon glow trace */}
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={isAnimating ? 10 : 7}
                    strokeLinecap="square"
                    strokeLinejoin="miter"
                    strokeOpacity={isCut ? 0.14 : isAnimating ? 0.34 : 0.2}
                    pathLength={isDashedCut ? undefined : 1}
                    strokeDasharray={isDashedCut ? '10 8' : '1'}
                    strokeDashoffset={isDashedCut ? 0 : isAnimating ? 1 - drawT : 0}
                  />
                  {/* Crisp main arcade signal wire */}
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={isAnimating ? 5 : 3.8}
                    strokeLinecap="square"
                    strokeLinejoin="miter"
                    strokeOpacity={isCut ? 0.78 : 0.98}
                    pathLength={isDashedCut ? undefined : 1}
                    strokeDasharray={isDashedCut ? '10 8' : '1'}
                    strokeDashoffset={isDashedCut ? 0 : isAnimating ? 1 - drawT : 0}
                    filter={`url(#${pixGlowId})`}
                  />
                </g>
              );
            })}

          {/* Glowing 8-Bit Pixel Plotter Head while Wire Draws */}
          {tipPoint && (
            <g shapeRendering="crispEdges">
              <rect
                x={Math.round(tipPoint.x - 11)}
                y={Math.round(tipPoint.y - 11)}
                width={22}
                height={22}
                fill={activeColor}
                fillOpacity={0.32}
              />
              <rect
                x={Math.round(tipPoint.x - 7)}
                y={Math.round(tipPoint.y - 7)}
                width={14}
                height={14}
                fill="#E5E1D7"
                stroke={activeColor}
                strokeWidth={2.5}
              />
              <rect
                x={Math.round(tipPoint.x - 3)}
                y={Math.round(tipPoint.y - 3)}
                width={6}
                height={6}
                fill="#1C1C1C"
              />
              <rect x={Math.round(tipPoint.x - 14)} y={Math.round(tipPoint.y - 1)} width={5} height={2} fill="#1C1C1C" />
              <rect x={Math.round(tipPoint.x + 9)} y={Math.round(tipPoint.y - 1)} width={5} height={2} fill="#1C1C1C" />
              <rect x={Math.round(tipPoint.x - 1)} y={Math.round(tipPoint.y - 14)} width={2} height={5} fill="#1C1C1C" />
              <rect x={Math.round(tipPoint.x - 1)} y={Math.round(tipPoint.y + 9)} width={2} height={5} fill="#1C1C1C" />
            </g>
          )}

          {/* Origin-to-Node Propagating 8-Bit Pixel Signal Packet & Trailing Glow Dots */}
          {isPulseActive && propagationChain && (
            <g shapeRendering="crispEdges">
              {/* Waypoint relay pulse rings as the rumor packet passes each ancestor node */}
              {propagationChain.waypoints.map((wp) => {
                const localAge = (pulseRaw - wp.fraction) / 0.24;
                if (localAge <= 0 || localAge >= 1) return null;
                const r = 14 + easeOutCubic(localAge) * 34;
                return (
                  <rect
                    key={`wp-${wp.nodeIdx}`}
                    x={Math.round(wp.pos.x - r)}
                    y={Math.round(wp.pos.y - r * 0.65)}
                    width={Math.round(r * 2)}
                    height={Math.round(r * 1.3)}
                    fill="none"
                    stroke={wp.nodeIdx === 0 ? '#1C1C1C' : activeColor}
                    strokeWidth={2.5}
                    strokeOpacity={(1 - localAge) * 0.8}
                  />
                );
              })}

              {/* Trailing 8-bit pixel glow dots */}
              {pulseTrail.map((dot, idx) => (
                <g key={`trail-${idx}`}>
                  <rect
                    x={Math.round(dot.pt.x - dot.size)}
                    y={Math.round(dot.pt.y - dot.size)}
                    width={dot.size * 2}
                    height={dot.size * 2}
                    fill={activeColor}
                    fillOpacity={dot.opacity * 0.38}
                  />
                  <rect
                    x={Math.round(dot.pt.x - dot.size / 2)}
                    y={Math.round(dot.pt.y - dot.size / 2)}
                    width={dot.size}
                    height={dot.size}
                    fill={idx === 0 ? '#1C1C1C' : '#1C1C1C'}
                    fillOpacity={dot.opacity}
                  />
                </g>
              ))}

              {/* Bright glowing 8-bit pixel signal packet lead */}
              {pulseHead && (
                <g filter={`url(#${pixGlowId})`}>
                  <rect
                    x={Math.round(pulseHead.x - 13)}
                    y={Math.round(pulseHead.y - 13)}
                    width={26}
                    height={26}
                    fill={activeColor}
                    fillOpacity={0.36}
                  />
                  <rect
                    x={Math.round(pulseHead.x - 8)}
                    y={Math.round(pulseHead.y - 8)}
                    width={16}
                    height={16}
                    fill="#E5E1D7"
                    stroke="#1C1C1C"
                    strokeWidth={2.5}
                  />
                  <rect
                    x={Math.round(pulseHead.x - 5)}
                    y={Math.round(pulseHead.y - 5)}
                    width={10}
                    height={10}
                    fill="#1C1C1C"
                  />
                  <rect
                    x={Math.round(pulseHead.x - 2)}
                    y={Math.round(pulseHead.y - 2)}
                    width={4}
                    height={4}
                    fill="#1C1C1C"
                  />
                </g>
              )}
            </g>
          )}

          {/* Sharp Red/Slate 8-Bit Spark Pop at Scissor Cut for UNRELATED Noise Nodes */}
          {cutSparkOrigin && (
            <g shapeRendering="crispEdges">
              {/* Crisp red scissor-flash core */}
              {cutSparkRaw < 0.45 && (
                <rect
                  x={Math.round(cutSparkOrigin.x - 12 * (1 - cutSparkRaw))}
                  y={Math.round(cutSparkOrigin.y - 12 * (1 - cutSparkRaw))}
                  width={Math.round(24 * (1 - cutSparkRaw))}
                  height={Math.round(24 * (1 - cutSparkRaw))}
                  fill="#E1000F"
                  fillOpacity={(0.45 - cutSparkRaw) * 1.4}
                />
              )}
              {CUT_SPARK_VECTORS.map((vec, idx) => {
                const spread = easeOutCubic(cutSparkRaw);
                const px = Math.round(cutSparkOrigin.x + vec.dx * spread - vec.size / 2);
                const py = Math.round(cutSparkOrigin.y + vec.dy * spread - vec.size / 2);
                const opacity = Math.max(0, 1 - cutSparkRaw * 1.05);
                return (
                  <rect
                    key={`cut-spark-${idx}`}
                    x={px}
                    y={py}
                    width={vec.size}
                    height={vec.size}
                    fill={vec.color}
                    fillOpacity={opacity}
                  />
                );
              })}
            </g>
          )}

          {/* Glowing #1C1C1C / #1C1C1C Sonar Rings when Newly Pinned Node Lands */}
          {effectiveAnimatedNodeIdx > 0 &&
            activeNodeSvgPos &&
            sonarProgress > 0.01 &&
            sonarProgress < 0.99 && (
              <g>
                <circle
                  cx={activeNodeSvgPos.x}
                  cy={activeNodeSvgPos.y}
                  r={22 + easeOutCubic(sonarProgress) * 74}
                  fill="none"
                  stroke="#1C1C1C"
                  strokeWidth={3}
                  strokeDasharray="8 4"
                  strokeOpacity={(1 - sonarProgress) * 0.85}
                />
                <circle
                  cx={activeNodeSvgPos.x}
                  cy={activeNodeSvgPos.y}
                  r={12 + easeOutCubic(clamp01(sonarProgress * 1.25 - 0.1)) * 50}
                  fill="none"
                  stroke="#1C1C1C"
                  strokeWidth={2.5}
                  strokeOpacity={(1 - sonarProgress) * 0.72}
                />
              </g>
            )}
        </svg>

        {/* Live Mode Hover Preview Pill on Pending Ghost Wire */}
        {isLive && pendingEdge && liveHoverMeta && (
          <div
            style={{
              left: `${pendingEdge.mid.x}%`,
              top: `${pendingEdge.mid.y}%`,
              transform: 'translate(-50%, -50%)',
              borderColor: liveHoverColor,
            }}
            className="pointer-events-none absolute z-20 flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#E6E3D9]/95 border-2 border-dashed shadow-[2px_2px_0_#1C1C1C]"
          >
            <span className="text-[10px] leading-none" aria-hidden="true">
              <PixelText text={liveHoverMeta.emoji} />
            </span>
            <span className="font-arcade text-[6.5px]" style={{ color: liveHoverColor }}>
              {tx(liveHoverMeta.stamp)}?
            </span>
          </div>
        )}

        {/* Midpoint Relationship Badges & Twisted-Word Red-Marker Evidence Tags */}
        {layout.edges
          .filter((e) => e.unlocked)
          .map((edge) => {
            const isAnimating = edge.toNodeIdx === effectiveAnimatedNodeIdx;
            const isCut = edge.action === 'UNRELATED';
            const meta = ACTION_META[edge.action];
            const color = getActionColor(edge.action);
            const toNode = nodeByIdx.get(edge.toNodeIdx);
            const evidenceWord = getTwistedEvidenceWord(toNode);

            const badgeT = isAnimating
              ? clamp01((elapsedMs - (EDGE_DELAY_MS + EDGE_DRAW_MS * 0.72)) / 300)
              : 1;
            if (badgeT <= 0.01) return null;

            const evidenceT = isAnimating
              ? clamp01((elapsedMs - (EDGE_DELAY_MS + EDGE_DRAW_MS * 0.86)) / 280)
              : 1;

            return (
              <div
                key={`badge-${edge.id}`}
                style={{
                  left: `${edge.mid.x}%`,
                  top: `${edge.mid.y}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="pointer-events-none absolute z-20 flex flex-col items-center gap-1"
              >
                <div
                  style={{
                    borderColor: isCut ? '#E1000F' : color,
                    opacity: Math.min(1, badgeT * 1.6),
                    transform: `scale(${(0.45 + 0.55 * easeOutBack(badgeT)).toFixed(3)})`,
                  }}
                  className={`flex items-center gap-1 rounded bg-[#E6E3D9] border-2 shadow-[2px_2px_0_#1C1C1C] ${
                    isLive ? 'px-1.5 py-0.5' : 'px-2 py-0.5'
                  }`}
                >
                  {isCut ? (
                    <>
                      <span className="text-[11px] leading-none" aria-hidden="true">
                        <PixelIcon g="✂" />
                      </span>
                      <span className="font-arcade text-[7px] text-[#E1000F]">{tx('NOISE')}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] leading-none" aria-hidden="true">
                        <PixelText text={meta.emoji} />
                      </span>
                      <span className="font-arcade text-[7px]" style={{ color }}>
                        {tx(meta.stamp)}
                      </span>
                    </>
                  )}
                </div>

                {/* Red-Marker Twisted-Word Evidence Tag snapped onto TWISTED_IT wire */}
                {evidenceWord && evidenceT > 0.01 && (
                  <div
                    style={{
                      opacity: Math.min(1, evidenceT * 1.7),
                      transform: `rotate(-2deg) scale(${(0.4 + 0.6 * easeOutBack(evidenceT)).toFixed(3)})`,
                      borderColor: toNode?.hitBullseye ? '#1C1C1C' : '#E5E1D7',
                    }}
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded-sm bg-[#E1000F] text-[#F7F6F1] border-2 shadow-[2px_2px_0_#1C1C1C] whitespace-nowrap"
                  >
                    <span className="text-[10px] leading-none" aria-hidden="true">
                      <PixelIcon g="🖍" />
                    </span>
                    <span className="font-arcade text-[6.5px] leading-none tracking-tight">
                      &ldquo;{evidenceWord}&rdquo;
                    </span>
                  </div>
                )}
              </div>
            );
          })}

        {/* Chunky 8-Bit Pixel-Bordered 6-Node Cards */}
        {layout.nodes.map((node) => {
          const num = String(node.nodeIdx + 1).padStart(2, '0');
          const isOrigin = node.action === 'ORIGIN';

          // Locked / Unverified Blueprint Slot (or Pulsing ? ACTIVE LINK Ghost Card in 'live' mode)
          if (!node.unlocked) {
            const isPendingGhost = isLive && node.nodeIdx === pendingNodeIdx;
            if (isPendingGhost) {
              return (
                <div
                  key={`node-${node.nodeIdx}`}
                  style={{
                    left: `${node.pos.x}%`,
                    top: `${node.pos.y}%`,
                    transform: 'translate(-50%, -50%)',
                    borderColor: liveHoverColor,
                    boxShadow: `0 0 14px ${liveHoverColor}44, 3px 3px 0 #E4E0D5`,
                  }}
                  className={`absolute z-10 w-[126px] xl:w-[144px] bg-[#ECE9E2]/95 border-2 border-dashed rounded-md px-2 py-1.5 text-center transition-colors duration-150 ${
                    reducedMotion ? '' : 'animate-pulse'
                  }`}
                >
                  <div
                    className="font-arcade text-[6.5px] leading-tight truncate"
                    style={{ color: liveHoverColor }}
                  >
                    {tx('{n} · ? ACTIVE LINK', { n: num })}
                  </div>
                  <div className="font-pixel text-[11px] font-bold text-[#1C1C1C] leading-tight mt-0.5 truncate">
                    <PixelText text={liveHoverMeta
                      ? `${liveHoverMeta.emoji} ${tx(liveHoverMeta.shortLabel)}?`
                      : tx('AWAITING STAMP')} />
                  </div>
                </div>
              );
            }

            return (
              <div
                key={`node-${node.nodeIdx}`}
                style={{
                  left: `${node.pos.x}%`,
                  top: `${node.pos.y}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className={`absolute z-0 bg-[#EBE8E0]/90 border-2 border-dashed border-[#9A968D] rounded-md px-2 py-1.5 text-center ${
                  isLive ? 'w-[122px] xl:w-[140px]' : 'w-[124px] sm:w-[146px]'
                }`}
              >
                <div className="font-arcade text-[6.5px] text-[#55534D]">{num} · ???</div>
                <div className="font-pixel text-xs font-bold text-[#6B6862] leading-tight mt-0.5">
                  {tx('NOT LINKED YET')}
                </div>
              </div>
            );
          }

          const isAnimating = node.nodeIdx === effectiveAnimatedNodeIdx;
          const isCut = node.action === 'UNRELATED';
          const stampAction: StampAction | null =
            node.action === 'ORIGIN' ? null : node.action;
          const meta = stampAction ? ACTION_META[stampAction] : null;
          const accent = stampAction ? getActionColor(stampAction) : '#1C1C1C';

          const animTransform = isAnimating
            ? `translate(-50%, calc(-50% + ${cardImpactOffsetY.toFixed(1)}px)) scale(${cardPinScale.toFixed(3)})`
            : 'translate(-50%, -50%)';
          const animOpacity = isAnimating ? cardPinOpacity : 1;

          return (
            <button
              key={`node-${node.nodeIdx}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                SoundFX.keyClick();
                onInspectNode?.(node.nodeIdx);
              }}
              style={{
                left: `${node.pos.x}%`,
                top: `${node.pos.y}%`,
                transform: animTransform,
                opacity: animOpacity,
                borderColor: accent,
                boxShadow:
                  isAnimating && tackDropRaw >= 0.95
                    ? `0 0 18px ${accent}77, 4px 4px 0 #E4E0D5`
                    : '4px 4px 0 #E4E0D5',
              }}
              className={`group absolute z-10 rounded-md border-[3px] text-left cursor-pointer transition-[filter] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C1C1C] ${
                isLive
                  ? 'w-[140px] xl:w-[162px] px-2.5 py-1.5'
                  : 'w-[140px] sm:w-[166px] px-2.5 py-2'
              } ${
                isOrigin
                  ? 'bg-[#EFEDE7] text-[#1C1C1C]'
                  : isCut
                    ? 'bg-[#F1EFE9]/95 text-[#55534D] opacity-85'
                    : 'bg-[#FFFFFF] text-[#1C1C1C]'
              }`}
              aria-label={tx('Inspect node {n}: {l}', { n: num, l: tx(node.label) })}
            >
              {/* Crisp 8-Bit Pixel Thumbtack (Drops from above with shrinking shadow on new pin) */}
              <PixelThumbtack
                accent={accent}
                dropProgress={isAnimating ? tackDropRaw : 1}
                recoilProgress={isAnimating ? tackRecoilRaw : 1}
                visible={!isAnimating || cardAppearRaw > 0.15}
              />

              <div className="flex items-center justify-between gap-1">
                <span
                  className="font-arcade text-[6.5px] leading-tight truncate uppercase"
                  style={{ color: isCut ? '#55534D' : isOrigin ? '#1C1C1C' : accent }}
                >
                  {isOrigin ? tx('{n} ORIGIN', { n: num }) : `${num} · ${tx(meta?.stamp ?? '')}`}
                </span>
                {node.hitBullseye && (
                  <span className="text-[11px] leading-none shrink-0" title={tx('Bull’s-eye hit!')}>
                    <PixelIcon g="🎯" />
                  </span>
                )}
              </div>

              <div
                className={`font-pixel font-bold leading-tight mt-0.5 truncate flex items-center gap-1 ${
                  isLive ? 'text-[12px] xl:text-[13px]' : 'text-[13px] sm:text-sm'
                } ${isCut ? 'line-through text-[#55534D]' : ''}`}
              >
                <span aria-hidden="true" className="shrink-0">
                  <PixelText text={node.icon} />
                </span>
                <span className="truncate">{tx(node.label)}</span>
              </div>

              {node.post && (
                <div
                  className={`font-pixel truncate mt-0.5 ${
                    isLive ? 'text-[10.5px]' : 'text-[11px]'
                  } ${
                    isOrigin
                      ? 'text-[#55534D]'
                      : isCut
                        ? 'text-[#6B6862]'
                        : 'text-[#55534D]'
                  }`}
                >
                  {tx(node.post.source)} · {node.post.time}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Sleek Compact CRT Debrief Footer & Micro Wire Legend ('live' mode — zero Continue button) */}
      {isLive && (
        <div className="mt-2.5 shrink-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1">
            {(
              [
                { color: '#1C1C1C', label: '🔗 Same' },
                { color: '#E1000F', label: '🖍️ Twisted' },
                { color: '#0E7C55', label: '🛡️ Calls Out' },
                { color: '#55534D', label: '✂️ Noise', dashed: true },
              ] as const
            ).map((item) => (
              <span
                key={item.label}
                className="inline-flex items-center gap-1 font-pixel text-[11px] font-bold text-[#55534D]"
              >
                <span
                  className="inline-block w-3 h-0.5"
                  style={{
                    backgroundColor: 'dashed' in item ? 'transparent' : item.color,
                    borderTop: 'dashed' in item ? `2px dashed ${item.color}` : undefined,
                  }}
                />
                <PixelText text={tx(item.label)} />
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Semantic Wire Legend Strip (Full Mode) */}
      {!isBeat && !isLive && (
        <div className="mt-3 crt-well px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {(
              [
                { color: '#1C1C1C', label: '🔗 Same Story' },
                { color: '#E1000F', label: '🖍️ Twisted It' },
                { color: '#0E7C55', label: '🛡️ Calls It Out' },
                { color: '#55534D', label: '✂️ Noise Cut', dashed: true },
              ] as const
            ).map((item) => (
              <span
                key={item.label}
                className="inline-flex items-center gap-1.5 font-pixel text-xs font-bold text-[#1C1C1C]"
              >
                <span
                  className="inline-block w-4 h-1"
                  style={{
                    backgroundColor: 'dashed' in item ? 'transparent' : item.color,
                    borderTop: 'dashed' in item ? `3px dashed ${item.color}` : undefined,
                  }}
                />
                <PixelText text={tx(item.label)} />
              </span>
            ))}
          </div>
          <span className="font-arcade text-[7px] text-[#1C1C1C]">{tx('6-NODE TOPOLOGY')}</span>
        </div>
      )}

      {/* Between-Round CRT Debrief Well & Chunky Green Arcade Continue Key ('beat' mode) */}
      {isBeat && (
        <div className="mt-3.5 space-y-3">
          <div
            className="crt-well px-3.5 py-3 flex items-center justify-between gap-3 border-l-4"
            style={{ borderLeftColor: isBeatReady ? '#0E7C55' : '#1C1C1C' }}
          >
            <div className="min-w-0">
              <div className="font-arcade text-[7px] uppercase mb-1 text-[#55534D]">
                <PixelText text={tx(isBeatReady ? '✓ CASE BOARD DEBRIEF' : '📡 PLOTTER TELEMETRY')} />
              </div>
              <p
                className={`font-pixel text-sm sm:text-base font-bold leading-snug m-0 ${
                  isBeatReady ? 'text-[#0E7C55]' : 'text-[#1C1C1C]'
                }`}
              >
                {isBeatReady
                  ? resolvedBeatNote
                  : tx('Plotting {e} {s} wire onto Case Board...', { e: activeMeta?.emoji ?? '📡', s: tx(activeMeta?.stamp ?? 'SIGNAL') })}
              </p>
            </div>

            <span
              aria-hidden="true"
              className={`w-3 h-3 border-2 border-[#1C1C1C] shrink-0 ${
                isBeatReady
                  ? 'bg-[#0E7C55] shadow-[0_0_8px_#0E7C55]'
                  : 'bg-[#1C1C1C] animate-ping'
              }`}
            />
          </div>

          {onContinue && (
            <button
              type="button"
              disabled={!isBeatReady}
              onClick={() => {
                SoundFX.keyClick();
                onContinue();
              }}
              className={`mech-key w-full py-4 px-4 font-arcade text-[10px] sm:text-xs flex items-center justify-center gap-2 ${
                isBeatReady
                  ? 'bg-[#0E7C55] text-[#F7F6F1] shadow-[inset_0_3px_0_rgba(255, 255, 255, 0.35),0_4px_0_#1C1C1C,0_0_20px_rgba(14, 124, 85, 0.10)]'
                  : 'bg-[#F5F3EF] text-[#6B6862]'
              }`}
            >
              {!isBeatReady
                ? tx('PLOTTING GRAPH...')
                : isFinalLink
                  ? tx('VIEW SHIFT DEBRIEF ▶')
                  : tx('NEXT LINK ({n} OF {t}) ▶', { n: activeCardIndex + 2, t: totalLinks })}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
