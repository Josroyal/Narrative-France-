import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BELL_CURVE_MEAN,
  BELL_CURVE_STD,
  buildBellCurve,
  DESK_INKS,
  UNLOCKABLE_STAMPS,
} from '../../switchboard/data';
import { SoundFX } from '../../switchboard/sfx';
import type { CaseGraphLayout, ShiftData, ShiftSummaryData } from '../../switchboard/types';
import { CaseBoardGraph } from './CaseBoardGraph';
import { PixelIcon, PixelText } from './PixelIcon';
import { PixelVigie } from './PixelVigie';
import { useT } from '../../i18n/i18n';

export interface ShiftSummaryProps {
  summary: ShiftSummaryData;
  shift: ShiftData;
  graphLayout: CaseGraphLayout;
  nextShift: ShiftData;
  cityName: string;
  onInspectNode: (nodeIdx: number) => void;
  onNextShift: () => void;
  onReplayShift: () => void;
  onOpenIdCard: () => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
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

// Scoped keyframes for Upgrade #6 (zero collision with switchboard.css)
const SHIFT_SUMMARY_SCOPED_STYLES = `
@keyframes sb-sum-kpi-print {
  0% {
    opacity: 0;
    transform: translateY(-7px) scaleY(0.88);
    filter: brightness(1.45);
  }
  65% {
    opacity: 1;
    transform: translateY(1px) scaleY(1.02);
    filter: brightness(1.1);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scaleY(1);
    filter: brightness(1);
  }
}

@keyframes sb-sum-rank-slam {
  0% {
    opacity: 0;
    transform: translateY(-34px) scale(2.25) rotate(-20deg);
  }
  18% {
    opacity: 1;
    transform: translateY(-16px) scale(1.78) rotate(-14deg);
  }
  38% {
    opacity: 1;
    transform: translateY(3px) scale(0.88) rotate(-4deg);
  }
  54% {
    opacity: 1;
    transform: translateY(3px) scale(0.91) rotate(-4.5deg);
  }
  74% {
    opacity: 1;
    transform: translateY(-3px) scale(1.07) rotate(-7.5deg);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1) rotate(-6deg);
  }
}

@keyframes sb-sum-slip-recoil {
  0% { transform: translateY(0); }
  35% { transform: translateY(3px); }
  70% { transform: translateY(-1px); }
  100% { transform: translateY(0); }
}

@keyframes sb-sum-confetti-pop {
  0% {
    opacity: 0;
    transform: translate(0px, 0px) scale(0.4);
  }
  14% {
    opacity: 1;
    transform: translate(calc(var(--sb-cx) * 0.42), calc(var(--sb-cy) * 0.42)) scale(1.15);
  }
  72% {
    opacity: 0.95;
    transform: translate(var(--sb-cx), calc(var(--sb-cy) + 12px)) scale(1);
  }
  100% {
    opacity: 0;
    transform: translate(calc(var(--sb-cx) * 1.12), calc(var(--sb-cy) + 34px)) scale(0.65);
  }
}

@keyframes sb-sum-badge-pop {
  0% {
    opacity: 0;
    transform: scale(0.55) translateY(-4px);
  }
  60% {
    opacity: 1;
    transform: scale(1.1) translateY(0);
  }
  100% {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}

.sb-sum-kpi-in {
  animation: sb-sum-kpi-print 210ms steps(6, end) both;
}

.sb-sum-rank-slam {
  animation: sb-sum-rank-slam 540ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.sb-sum-slip-recoil {
  animation: sb-sum-slip-recoil 210ms steps(4, end) 195ms both;
}

.sb-sum-confetti-bit {
  transform-box: fill-box;
  transform-origin: center;
  animation: sb-sum-confetti-pop 880ms cubic-bezier(0.16, 1, 0.3, 1) var(--sb-cd, 190ms) both;
}

.sb-sum-badge-pop {
  animation: sb-sum-badge-pop 340ms cubic-bezier(0.22, 1.4, 0.36, 1) both;
}

@media (prefers-reduced-motion: reduce) {
  .sb-sum-kpi-in,
  .sb-sum-rank-slam,
  .sb-sum-slip-recoil,
  .sb-sum-confetti-bit,
  .sb-sum-badge-pop {
    animation: none !important;
  }
}
`;

// 20 crisp deterministic 8-bit square confetti particles exploding radially around the Rank Seal
interface ConfettiBit {
  dx: number;
  dy: number;
  size: number;
  color: string;
  delayMs: number;
}

function buildRankConfetti(rankColor: string): ConfettiBit[] {
  const palette = [rankColor, '#1C1C1C', '#1C1C1C', '#0E7C55', '#1C1C1C', '#E1000F'];
  const bits: ConfettiBit[] = [];
  const count = 20;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.1);
    const radius = 58 + (i % 4) * 14;
    bits.push({
      dx: Math.round(Math.cos(angle) * radius),
      dy: Math.round(Math.sin(angle) * radius - 14),
      size: i % 3 === 0 ? 8 : i % 2 === 0 ? 6 : 5,
      color: palette[i % palette.length],
      delayMs: 175 + (i % 5) * 24,
    });
  }
  return bits;
}

/**
 * Authentic 8-bit pixel-art Fuse SVG sprite restored from vigie_switchboard.html.
 */
const PixelFuseSprite: React.FC<{ active: boolean }> = ({ active }) =>
  active ? (
    <svg viewBox="0 0 12 14" shapeRendering="crispEdges" className="w-5 h-6 shrink-0" aria-hidden="true">
      <rect x="3" y="1" width="6" height="2" fill="#55534D" />
      <rect x="2" y="3" width="8" height="8" fill="#EFEDE7" />
      <rect x="4" y="4" width="4" height="6" fill="#1C1C1C" />
      <rect x="5" y="5" width="2" height="4" fill="#1C1C1C" />
      <rect x="3" y="11" width="6" height="2" fill="#55534D" />
    </svg>
  ) : (
    <svg viewBox="0 0 12 14" shapeRendering="crispEdges" className="w-5 h-6 shrink-0 opacity-45" aria-hidden="true">
      <rect x="3" y="1" width="6" height="2" fill="#6B6862" />
      <rect x="2" y="3" width="8" height="8" fill="#E7E3DA" />
      <rect x="5" y="5" width="2" height="1" fill="#E1000F" />
      <rect x="5" y="8" width="2" height="1" fill="#E1000F" />
      <rect x="3" y="11" width="6" height="2" fill="#6B6862" />
    </svg>
  );

/**
 * Crisp 8-Bit CRT Today's Bell Curve SVG with Left-to-Right Observatory Sweep:
 * Sweeps a glowing #1C1C1C/#1C1C1C percentile fill smoothly from 0% across the Gaussian curve
 * until it locks onto the player's clarity score (~900ms cubic ease-out), then drops the
 * blinking `▲ YOU` pixel marker with a crisp `SoundFX.pinDrop()` chime!
 */
const ArcadeBellCurveSvg: React.FC<{
  score: number;
  topPct: number;
  animate?: boolean;
  replayKey?: number;
  onSweepLock?: () => void;
}> = ({ score, topPct, animate = true, replayKey = 0, onSweepLock }) => {
  const tx = useT();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const barCount = 34;
  const dist = useMemo(() => buildBellCurve(score, barCount), [score]);
  const [sweepFrac, setSweepFrac] = useState<number>(() =>
    !animate || prefersReducedMotion() ? 1 : 0,
  );
  const [markerDrop, setMarkerDrop] = useState<number>(() =>
    !animate || prefersReducedMotion() ? 1 : 0,
  );
  const pinPlayedRef = useRef(false);
  const onSweepLockRef = useRef(onSweepLock);
  onSweepLockRef.current = onSweepLock;

  useEffect(() => {
    if (!animate || prefersReducedMotion()) {
      setSweepFrac(1);
      setMarkerDrop(1);
      onSweepLockRef.current?.();
      return;
    }

    pinPlayedRef.current = false;
    setSweepFrac(0);
    setMarkerDrop(0);

    // Slight stagger on initial mount so Bell Curve lock chimes cleanly after the 550ms Rank Seal slam;
    // instant 0ms start when presenter hits ↺ REPLAY CURVE.
    const startDelayMs = replayKey > 0 ? 0 : 220;
    const sweepDurationMs = 900;
    const markerDropMs = 280;

    let rafId = 0;
    const originTime = performance.now() + startDelayMs;

    const tick = (now: number) => {
      if (now < originTime) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const elapsed = now - originTime;
      const tSweep = clamp01(elapsed / sweepDurationMs);
      setSweepFrac(easeOutCubic(tSweep));

      if (tSweep >= 1) {
        if (!pinPlayedRef.current) {
          pinPlayedRef.current = true;
          SoundFX.pinDrop();
          onSweepLockRef.current?.();
        }
        const tDrop = clamp01((elapsed - sweepDurationMs) / markerDropMs);
        setMarkerDrop(tDrop);
        if (tDrop < 1) {
          rafId = requestAnimationFrame(tick);
        }
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [score, animate, replayKey]);

  const W = 620;
  const H = 196;
  const padL = 24;
  const padR = 24;
  const padT = 46;
  const baseY = H - 28;
  const chartW = W - padL - padR;
  const chartH = baseY - padT;
  const slotW = chartW / barCount;
  const barW = Math.max(6, Math.floor(slotW - 4));

  const avgX = padL + (BELL_CURVE_MEAN / 100) * chartW;
  const playerPoint = dist.points[dist.playerIndex] ?? dist.points[dist.points.length - 1];
  const playerCenterX = padL + dist.playerIndex * slotW + slotW / 2;
  const playerTopY = baseY - Math.max(4, playerPoint.density * chartH);
  const clampedLabelX = Math.max(padL + 46, Math.min(W - padR - 46, playerCenterX));

  // Horizontal sweep cursor X moving from 0% (padL) to playerCenterX
  const sweepX = padL + (playerCenterX - padL) * sweepFrac;
  const sweepWidth = Math.max(0, sweepX - padL);
  const isLocked = sweepFrac >= 0.999;

  // Live scanner dot riding along the Gaussian curve height at sweepX
  const sweepScorePct = clamp01((sweepX - padL) / chartW) * 100;
  const sweepDensity = Math.exp(
    -0.5 * Math.pow((sweepScorePct - BELL_CURVE_MEAN) / BELL_CURVE_STD, 2),
  );
  const sweepBeamTopY = baseY - Math.max(4, sweepDensity * chartH);

  // Full Gaussian crest line + area fill polygon + emerald top-percentile tail polygon
  const { crestPath, fullAreaPath, topTailArea } = useMemo(() => {
    const pts = dist.points.map((pt, i) => ({
      x: padL + i * slotW + slotW / 2,
      y: baseY - Math.max(4, pt.density * chartH),
    }));

    const crest = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const area =
      pts.length > 0
        ? `M ${padL} ${baseY} L ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} ` +
          pts
            .slice(1)
            .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(' ') +
          ` L ${W - padR} ${baseY} Z`
        : '';

    const tailPts = pts.slice(dist.playerIndex);
    const tail =
      tailPts.length > 0
        ? tailPts
            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(' ') +
          ` L ${tailPts[tailPts.length - 1].x.toFixed(1)} ${baseY} L ${tailPts[0].x.toFixed(1)} ${baseY} Z`
        : '';

    return { crestPath: crest, fullAreaPath: area, topTailArea: tail };
  }, [dist, slotW, chartH, baseY]);

  const sweepClipId = `sb-sweep-clip-${uid}`;
  const sweepFillId = `sb-sweep-fill-${uid}`;
  const tailFillId = `sb-tail-fill-${uid}`;

  // Marker drop vertical offset (physically drops onto the curve peak when sweep locks)
  const dropEase = easeOutBack(markerDrop);
  const markerOffsetY = isLocked ? -26 * (1 - dropEase) : -26;
  const markerOpacity = isLocked ? Math.min(1, markerDrop * 2.5) : 0;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-[155px] sm:h-[175px] block select-none"
      role="img"
      aria-label={tx('Today’s player distribution bell curve. Average is {m} percent. Your clarity score is {s} percent, ahead of {p} percent of simulated players.', { m: BELL_CURVE_MEAN, s: score, p: 100 - topPct })}
    >
      <defs>
        <clipPath id={sweepClipId}>
          <rect x={padL} y={0} width={sweepWidth} height={H} />
        </clipPath>
        <linearGradient id={sweepFillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1C1C1C" stopOpacity="0.48" />
          <stop offset="52%" stopColor="#1C1C1C" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#1C1C1C" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id={tailFillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0E7C55" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#0E7C55" stopOpacity="0.04" />
        </linearGradient>
      </defs>

      {/* Subtle CRT Horizontal Grid Lines */}
      <line x1={padL} y1={padT} x2={W - padR} y2={padT} stroke="#F3F1ED" strokeWidth={1} strokeDasharray="4 4" />
      <line
        x1={padL}
        y1={padT + chartH * 0.5}
        x2={W - padR}
        y2={padT + chartH * 0.5}
        stroke="#F3F1ED"
        strokeWidth={1}
        strokeDasharray="4 4"
      />
      <line x1={padL} y1={baseY} x2={W - padR} y2={baseY} stroke="#FEFEFE" strokeWidth={2} />

      {/* Mean Reference Line (AVG 66%) */}
      <line
        x1={avgX}
        y1={padT - 4}
        x2={avgX}
        y2={baseY}
        stroke="#1C1C1C"
        strokeOpacity={0.42}
        strokeWidth={1.5}
        strokeDasharray="3 4"
      />

      {/* Baseline Unlit 8-Bit Bell Curve Silhouette (always visible for context) */}
      <g shapeRendering="crispEdges">
        {dist.points.map((pt, i) => {
          const bh = Math.max(4, Math.round(pt.density * chartH));
          const bx = Math.round(padL + i * slotW + (slotW - barW) / 2);
          const by = Math.round(baseY - bh);
          return (
            <g key={`base-${pt.index}`}>
              <rect x={bx} y={by} width={barW} height={bh} fill="#F3F1ED" fillOpacity={0.68} />
              <rect x={bx} y={by} width={barW} height={2} fill="#FEFEFE" fillOpacity={0.85} />
            </g>
          );
        })}
      </g>
      <path d={crestPath} fill="none" stroke="#FEFEFE" strokeWidth={1.5} strokeOpacity={0.85} />

      {/* Glowing Observatory #1C1C1C / #1C1C1C Shaded Percentile Fill Sweeping Left -> Player Score */}
      <g clipPath={`url(#${sweepClipId})`}>
        {fullAreaPath && <path d={fullAreaPath} fill={`url(#${sweepFillId})`} />}
        <g shapeRendering="crispEdges">
          {dist.points.map((pt, i) => {
            if (i > dist.playerIndex) return null;
            const bh = Math.max(4, Math.round(pt.density * chartH));
            const bx = Math.round(padL + i * slotW + (slotW - barW) / 2);
            const by = Math.round(baseY - bh);
            const isPlayerLocked = pt.isPlayer && isLocked;
            const fill = isPlayerLocked ? '#1C1C1C' : '#1C1C1C';
            const capFill = isPlayerLocked ? '#1C1C1C' : '#1C1C1C';

            return (
              <g key={`lit-${pt.index}`}>
                <rect
                  x={bx}
                  y={by}
                  width={barW}
                  height={bh}
                  fill={fill}
                  fillOpacity={isPlayerLocked ? 1 : 0.78}
                />
                <rect x={bx} y={by} width={barW} height={3} fill={capFill} />
              </g>
            );
          })}
        </g>
        <path d={crestPath} fill="none" stroke="#1C1C1C" strokeWidth={2.5} strokeOpacity={0.95} />
      </g>

      {/* Once Locked: Highlight Player Bar & Shaded Emerald Top-Percentile Tail */}
      {isLocked && (
        <g opacity={Math.min(1, 0.25 + markerDrop * 0.75)}>
          {topTailArea && <path d={topTailArea} fill={`url(#${tailFillId})`} />}
          <g shapeRendering="crispEdges">
            {dist.points.map((pt, i) => {
              if (!pt.isAbovePlayer && !pt.isPlayer) return null;
              const bh = Math.max(4, Math.round(pt.density * chartH));
              const bx = Math.round(padL + i * slotW + (slotW - barW) / 2);
              const by = Math.round(baseY - bh);
              const fill = pt.isPlayer ? '#1C1C1C' : '#0E7C55';
              const capFill = pt.isPlayer ? '#1C1C1C' : '#0E7C55';
              return (
                <g key={`tail-${pt.index}`}>
                  <rect
                    x={bx}
                    y={by}
                    width={barW}
                    height={bh}
                    fill={fill}
                    fillOpacity={pt.isPlayer ? 1 : 0.86}
                  />
                  <rect x={bx} y={by} width={barW} height={3} fill={capFill} />
                </g>
              );
            })}
          </g>
        </g>
      )}

      {/* Glowing CRT Scanner Sweep Beam while sweeping from 0% -> player score */}
      {!isLocked && sweepFrac > 0.01 && (
        <g shapeRendering="crispEdges">
          <rect
            x={Math.round(sweepX - 5)}
            y={padT - 6}
            width={10}
            height={baseY - padT + 6}
            fill="#1C1C1C"
            fillOpacity={0.18}
          />
          <rect
            x={Math.round(sweepX - 1)}
            y={padT - 6}
            width={2}
            height={baseY - padT + 6}
            fill="#1C1C1C"
            fillOpacity={0.92}
          />
          <rect
            x={Math.round(sweepX - 4)}
            y={Math.round(sweepBeamTopY - 4)}
            width={8}
            height={8}
            fill="#1C1C1C"
            stroke="#E5E1D7"
            strokeWidth={1.5}
          />
        </g>
      )}

      {/* Dropping Blinking Pixel `▲ YOU` Marker (lands right when sweep locks!) */}
      <g opacity={markerOpacity} transform={`translate(0, ${markerOffsetY.toFixed(1)})`}>
        {/* Vertical pixel pin stem */}
        <rect
          x={Math.round(playerCenterX - 1.5)}
          y={28}
          width={3}
          height={Math.max(4, Math.round(playerTopY - 28))}
          fill="#1C1C1C"
          shapeRendering="crispEdges"
        />
        {/* Pixel crown block on player bar peak */}
        <rect
          x={Math.round(playerCenterX - 5)}
          y={Math.round(playerTopY - 6)}
          width={10}
          height={6}
          fill="#1C1C1C"
          stroke="#E5E1D7"
          strokeWidth={1.5}
          shapeRendering="crispEdges"
        />
        {/* Blinking ▲ YOU Arcade Tag */}
        <g className="animate-pulse">
          <rect
            x={Math.round(clampedLabelX - 46)}
            y={5}
            width={92}
            height={20}
            fill="#1C1C1C"
            stroke="#E5E1D7"
            strokeWidth={2}
            shapeRendering="crispEdges"
          />
          <text
            x={clampedLabelX}
            y={18.5}
            textAnchor="middle"
            fill="#E5E1D7"
            fontSize={8.5}
            style={{ fontFamily: "'Press Start 2P', monospace" }}
          >
            {tx('▲ YOU {s}%', { s: score })}
          </text>
        </g>
      </g>

      {/* Brief Pixel Impact Ring on Bar Peak when Marker Drops */}
      {isLocked && markerDrop > 0.15 && markerDrop < 0.95 && (
        <rect
          x={Math.round(playerCenterX - (8 + markerDrop * 22))}
          y={Math.round(playerTopY - (6 + markerDrop * 12))}
          width={Math.round(16 + markerDrop * 44)}
          height={Math.round(12 + markerDrop * 24)}
          fill="none"
          stroke="#1C1C1C"
          strokeWidth={2}
          strokeOpacity={Math.max(0, (1 - markerDrop) * 0.9)}
          shapeRendering="crispEdges"
        />
      )}

      {/* Press Start 2P X-Axis Labels */}
      <text
        x={padL}
        y={H - 9}
        textAnchor="start"
        fill="#6B6862"
        fontSize={8.5}
        style={{ fontFamily: "'Press Start 2P', monospace" }}
      >
        0%
      </text>
      <text
        x={avgX}
        y={H - 9}
        textAnchor="middle"
        fill="#1C1C1C"
        fontSize={8.5}
        style={{ fontFamily: "'Press Start 2P', monospace" }}
      >
        {tx('AVG {m}%', { m: BELL_CURVE_MEAN })}
      </text>
      <text
        x={W - padR}
        y={H - 9}
        textAnchor="end"
        fill="#0E7C55"
        fontSize={8.5}
        style={{ fontFamily: "'Press Start 2P', monospace" }}
      >
        100%
      </text>
    </svg>
  );
};

export const ShiftSummary: React.FC<ShiftSummaryProps> = ({
  summary,
  shift,
  graphLayout,
  nextShift,
  cityName,
  onInspectNode,
  onNextShift,
  onReplayShift,
  onOpenIdCard,
}) => {
  const tx = useT();
  const initialReduced = prefersReducedMotion();
  const [revealedKpis, setRevealedKpis] = useState<number>(initialReduced ? 4 : 0);
  const [displayClarity, setDisplayClarity] = useState<number>(initialReduced ? summary.score : 0);
  const [readersRevealed, setReadersRevealed] = useState<boolean>(initialReduced);
  const [displayReaders, setDisplayReaders] = useState<number>(
    initialReduced ? summary.readersHelped : 0,
  );
  const [rankSlammed, setRankSlammed] = useState<boolean>(initialReduced);
  const [showRankConfetti, setShowRankConfetti] = useState<boolean>(false);
  const [curveReplayKey, setCurveReplayKey] = useState<number>(0);
  const [curveLocked, setCurveLocked] = useState<boolean>(initialReduced);
  const [copied, setCopied] = useState<boolean>(false);

  const copyTimerRef = useRef<number | null>(null);

  const rankConfettiBits = useMemo(
    () => buildRankConfetti(summary.rankBadge.color),
    [summary.rankBadge.color],
  );

  // Clean up clipboard feedback timer on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  // Choreographed Teletype Receipt Stagger -> Giant Rank Slam + Confetti -> Odometer Roll-Up
  useEffect(() => {
    if (prefersReducedMotion()) {
      setRevealedKpis(4);
      setDisplayClarity(summary.score);
      setReadersRevealed(true);
      setDisplayReaders(summary.readersHelped);
      setRankSlammed(true);
      setShowRankConfetti(false);
      setCurveLocked(true);
      SoundFX.victoryFanfare();
      return;
    }

    setRevealedKpis(0);
    setDisplayClarity(0);
    setReadersRevealed(false);
    setDisplayReaders(0);
    setRankSlammed(false);
    setShowRankConfetti(false);
    setCurveLocked(false);

    const timers: number[] = [];
    let clarityRafId = 0;
    let readersRafId = 0;

    // 1. Staggered Teletype KPI Reveal: CLARITY -> MAX COMBO -> BULL'S-EYES -> FUSES
    const kpiDelays = [90, 200, 310, 420];
    kpiDelays.forEach((delay, idx) => {
      const id = window.setTimeout(() => {
        setRevealedKpis(idx + 1);
        SoundFX.keyClick();

        // Snappy roll-up on CLARITY readout
        if (idx === 0) {
          const cStart = performance.now();
          const cDur = 360;
          const stepClarity = (now: number) => {
            const t = clamp01((now - cStart) / cDur);
            setDisplayClarity(Math.round(summary.score * easeOutCubic(t)));
            if (t < 1) {
              clarityRafId = requestAnimationFrame(stepClarity);
            }
          };
          clarityRafId = requestAnimationFrame(stepClarity);
        }
      }, delay);
      timers.push(id);
    });

    // 2. Reveal READERS HELPED panel + start animated 8-bit odometer with throttled keyClick ticks
    timers.push(
      window.setTimeout(() => {
        setReadersRevealed(true);
        const start = performance.now();
        const duration = 1100;
        let lastTickAt = 0;
        let lastVal = -1;

        const stepReaders = (now: number) => {
          const t = clamp01((now - start) / duration);
          const val = Math.round(summary.readersHelped * easeOutCubic(t));
          setDisplayReaders(val);

          // Tactile throttled teletype ticks (~105ms min spacing) so it never sounds spammy
          if (val !== lastVal && t < 0.96 && now - lastTickAt >= 105) {
            lastTickAt = now;
            lastVal = val;
            SoundFX.keyClick();
          }

          if (t < 1) {
            readersRafId = requestAnimationFrame(stepReaders);
          }
        };

        readersRafId = requestAnimationFrame(stepReaders);
      }, 480),
    );

    // 3. Climax (~550ms in): Giant Press Start 2P Rank Seal physical slam + 8-bit pixel confetti + fanfare!
    timers.push(
      window.setTimeout(() => {
        setRankSlammed(true);
        setShowRankConfetti(true);
      }, 550),
    );

    // Impact audio synced to slam touchdown (~185ms into the 540ms wind-up -> slam keyframe)
    timers.push(
      window.setTimeout(() => {
        SoundFX.stampThunk();
        SoundFX.victoryFanfare();
      }, 735),
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      if (clarityRafId) cancelAnimationFrame(clarityRafId);
      if (readersRafId) cancelAnimationFrame(readersRafId);
    };
  }, [summary.shiftId, summary.caseNum, summary.score, summary.readersHelped]);

  const handleReplayCurve = useCallback(() => {
    SoundFX.keyClick();
    if (!prefersReducedMotion()) {
      setCurveLocked(false);
    }
    setCurveReplayKey((k) => k + 1);
  }, []);

  const handleCurveLock = useCallback(() => {
    setCurveLocked(true);
  }, []);

  const handleCopyShare = useCallback(async () => {
    SoundFX.keyClick();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summary.shareReceipt);
      } else {
        throw new Error('fallback');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = summary.shareReceipt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // Ignore clipboard denial
      }
      document.body.removeChild(ta);
    }

    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  }, [summary.shareReceipt]);

  const unlockedInkDefs = useMemo(
    () => DESK_INKS.filter((ink) => summary.newlyUnlockedInks.includes(ink.id)),
    [summary.newlyUnlockedInks],
  );

  const unlockedStampDefs = useMemo(
    () => UNLOCKABLE_STAMPS.filter((st) => summary.newlyUnlockedStamps.includes(st.key)),
    [summary.newlyUnlockedStamps],
  );

  const hasNewUnlocks = unlockedInkDefs.length > 0 || unlockedStampDefs.length > 0;

  // Format pixel odometer digits cleanly (~18,400)
  const odometerChars = useMemo(
    () => `~${displayReaders.toLocaleString()}`.split(''),
    [displayReaders],
  );

  return (
    <div className="max-w-[1400px] mx-auto w-full pb-6 animate-teleprinter-in">
      <style>{SHIFT_SUMMARY_SCOPED_STYLES}</style>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (lg:col-span-6): Rank Seal + Teletype KPIs + Odometer + Bell Curve + Actions */}
        <div className="lg:col-span-6 space-y-3.5 min-w-0">
          {/* 1. CELEBRATORY 8-BIT ARCHIVAL OPERATOR REPORT PAPER SLIP */}
          <section
            className={`paper-slip p-4 sm:p-5 relative overflow-hidden ${
              rankSlammed ? 'sb-sum-slip-recoil' : ''
            }`}
          >
            {/* Vigie cheers once the rank stamp lands */}
            <div className="absolute right-3 top-14 sm:top-16 z-10 pointer-events-none">
              <PixelVigie reaction={rankSlammed ? 'cheer' : 'idle'} size={52} compact />
            </div>

            {/* Top Shift Status Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3.5 border-b-[3px] border-dashed border-[#DFDACE]">
              <span className="font-arcade text-[7.5px] sm:text-[8.5px] text-[#6B6862] uppercase">
                {tx('SHIFT {n} COMPLETE · CASE #{c} · {city}', { n: summary.shiftId, c: summary.caseNum, city: cityName.toUpperCase() })}
              </span>
              <span className="inline-flex items-center gap-1.5 bg-[#EEECE5] text-[#1C1C1C] border-2 border-[#1C1C1C] px-2.5 py-1 rounded shadow-[3px_3px_0_rgba(28, 28, 28, 0.05)] font-arcade text-[7.5px] sm:text-[8.5px]">
                <PixelText text={tx(summary.archetype.fullLabel)} />
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-4 sm:gap-5 my-1">
              {/* Huge Press Start 2P Rank Stamp Seal + 8-Bit Square Pixel Confetti Burst */}
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
                {showRankConfetti && (
                  <svg
                    viewBox="-115 -115 230 230"
                    shapeRendering="crispEdges"
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-12 w-[calc(100%+6rem)] h-[calc(100%+6rem)] z-20 overflow-visible"
                  >
                    {rankConfettiBits.map((bit, idx) => (
                      <g
                        key={idx}
                        className="sb-sum-confetti-bit"
                        style={
                          {
                            '--sb-cx': `${bit.dx}px`,
                            '--sb-cy': `${bit.dy}px`,
                            '--sb-cd': `${bit.delayMs}ms`,
                          } as React.CSSProperties
                        }
                      >
                        <rect
                          x={-Math.round(bit.size / 2)}
                          y={-Math.round(bit.size / 2)}
                          width={bit.size}
                          height={bit.size}
                          fill={bit.color}
                          stroke="#E5E1D7"
                          strokeWidth={1}
                        />
                      </g>
                    ))}
                  </svg>
                )}

                <div
                  className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full border-[5px] flex flex-col items-center justify-center relative z-10 ${
                    rankSlammed ? 'sb-sum-rank-slam -rotate-6' : 'opacity-0 -rotate-12'
                  }`}
                  style={{
                    borderColor: summary.rankBadge.color,
                    backgroundColor: summary.rankBadge.bgColor,
                    boxShadow: '5px 5px 0 rgba(28, 28, 28, 0.18)',
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-1.5 rounded-full border-2 border-dashed opacity-55"
                    style={{ borderColor: summary.rankBadge.color }}
                  />
                  <span
                    className="font-arcade text-[7.5px] leading-none"
                    style={{ color: summary.rankBadge.color }}
                  >
                    {tx('RANK')}
                  </span>
                  <span
                    className="font-arcade text-3xl sm:text-4xl leading-none mt-1.5"
                    style={{
                      color: summary.rankBadge.color,
                      textShadow: '3px 3px 0 rgba(28, 28, 28, 0.03)',
                    }}
                  >
                    {summary.rank}
                  </span>
                </div>
              </div>

              <div className="text-center sm:text-left min-w-0">
                <div className="font-arcade text-[7.5px] text-[#1C1C1C] uppercase">
                  {tx('NARRO SIGNAL CORPS · OPERATOR REPORT')}
                </div>
                <h2 className="font-arcade text-sm sm:text-lg text-[#1C1C1C] mt-1.5 leading-snug">
                  {tx(summary.rankBadge.label).toUpperCase()}
                </h2>
                <p className="font-pixel text-sm sm:text-base font-bold text-[#6B6862] mt-1 mb-0">
                  {tx(summary.title)}
                </p>
              </div>
            </div>

            {/* 4 Staggered Teletype Recessed .crt-well KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
              <div
                className={`crt-well p-2.5 text-center ${
                  revealedKpis >= 1 ? 'sb-sum-kpi-in' : 'opacity-0'
                }`}
              >
                <div className="font-arcade text-[6.5px] text-[#55534D]">{tx('CLARITY')}</div>
                <div className="font-arcade text-base sm:text-lg text-[#0E7C55] mt-1 tabular-nums">
                  {displayClarity}%
                </div>
              </div>

              <div
                className={`crt-well p-2.5 text-center ${
                  revealedKpis >= 2 ? 'sb-sum-kpi-in' : 'opacity-0'
                }`}
              >
                <div className="font-arcade text-[6.5px] text-[#55534D]">{tx('MAX COMBO')}</div>
                <div className="font-arcade text-base sm:text-lg text-[#1C1C1C] mt-1 tabular-nums">
                  x{summary.maxCombo}
                </div>
              </div>

              <div
                className={`crt-well p-2.5 text-center ${
                  revealedKpis >= 3 ? 'sb-sum-kpi-in' : 'opacity-0'
                }`}
              >
                <div className="font-arcade text-[6.5px] text-[#55534D]"><PixelIcon g="🎯" /> {tx('BULL’S-EYES')}</div>
                <div className="font-arcade text-base sm:text-lg text-[#E1000F] mt-1 tabular-nums">
                  {summary.bullseyes}
                </div>
              </div>

              <div
                className={`crt-well p-2.5 text-center flex flex-col items-center justify-center ${
                  revealedKpis >= 4 ? 'sb-sum-kpi-in' : 'opacity-0'
                }`}
              >
                <div className="font-arcade text-[6.5px] text-[#55534D]">{tx('FUSES KEPT')}</div>
                <div className="flex items-center justify-center gap-1 mt-1">
                  {[0, 1, 2].map((i) => (
                    <PixelFuseSprite key={i} active={i < summary.fusesRemaining} />
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 2. ANIMATED PIXEL ODOMETER: REAL READERS HELPED CLARIFY */}
          <section
            className={`console-panel p-3.5 sm:p-4 border-l-4 border-l-[#0E7C55] ${
              readersRevealed ? 'sb-sum-kpi-in' : 'opacity-0'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="font-arcade text-[8.5px] sm:text-[9.5px] text-[#0E7C55]">
                {tx('★ SIMULATED READERS')}
              </span>
              <span className="font-arcade text-[6.5px] sm:text-[7.5px] bg-[#0E7C55] text-[#F7F6F1] border-2 border-[#1C1C1C] px-2 py-0.5 rounded shadow-[2px_2px_0_#1C1C1C]">
                {tx('DEMO DATA')}
              </span>
            </div>

            {/* Mechanical Split-Flap Pixel Odometer Counter */}
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <div
                className="inline-flex items-center gap-1 bg-[#E5E1D7] p-1.5 rounded-lg border-2 border-[#C9C4B8]"
                aria-label={tx('Approximately {n} simulated readers in this demo', { n: summary.readersHelped.toLocaleString() })}
              >
                {odometerChars.map((ch, idx) =>
                  ch === ',' || ch === '~' ? (
                    <span
                      key={idx}
                      className="font-arcade text-sm sm:text-lg text-[#1C1C1C] px-0.5 select-none"
                    >
                      {ch}
                    </span>
                  ) : (
                    <span
                      key={idx}
                      className="crt-well relative w-7 sm:w-9 h-9 sm:h-11 flex items-center justify-center font-arcade text-base sm:text-xl text-[#1C1C1C] tabular-nums"
                      style={{ textShadow: '0 0 10px rgba(28, 28, 28, 0.09)' }}
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-black/75"
                      />
                      {ch}
                    </span>
                  ),
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="font-arcade text-[7.5px] sm:text-[8.5px] text-[#1C1C1C]">
                  {tx('WOULD SEE THE TRAIL')}
                </div>
              </div>
            </div>

          </section>

          {/* 3. CRISP 8-BIT CRT TODAY'S BELL CURVE SVG WITH ANIMATED SWEEP & REPLAY */}
          <section className="console-panel p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-arcade text-[8.5px] sm:text-[9.5px] text-[#1C1C1C]">
                    <PixelIcon g="📊" /> {tx('TODAY’S BELL CURVE')}
                  </span>
                  <button
                    type="button"
                    onClick={handleReplayCurve}
                    className="mech-key bg-[#F4F2EE] text-[#1C1C1C] px-2 py-1 font-arcade text-[7px] inline-flex items-center gap-1"
                    title={tx('Replay left-to-right bell curve percentile sweep')}
                  >
                    <span>{tx('↺ REPLAY CURVE')}</span>
                  </button>
                </div>
                <div className="font-pixel text-xs text-[#55534D] mt-0.5">
                  {tx('Simulated players, demo data')}
                </div>
              </div>

              <span
                key={`top-badge-${curveReplayKey}-${curveLocked ? 'locked' : 'sweep'}`}
                className={`font-arcade text-[7.5px] sm:text-[8px] bg-[#0E7C55] text-[#F7F6F1] border-2 border-[#1C1C1C] px-2 py-1 rounded shadow-[2px_2px_0_#1C1C1C] ${
                  curveLocked ? 'sb-sum-badge-pop opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                {tx('AHEAD OF {p}%', { p: 100 - summary.topPct })}
              </span>
            </div>

            <div className="crt-well p-2">
              <ArcadeBellCurveSvg
                score={summary.score}
                topPct={summary.topPct}
                animate
                replayKey={curveReplayKey}
                onSweepLock={handleCurveLock}
              />
            </div>
          </section>

          {/* 4. DESK INK & STAMP UNLOCK CELEBRATION BANNER (IF EARNED) */}
          {hasNewUnlocks && (
            <section
              className="console-panel p-3.5 flex flex-wrap items-center justify-between gap-2.5"
              style={{
                borderColor: '#1C1C1C',
                background: 'linear-gradient(90deg, #EFEBE0 0%, #F0EEE8 58%, #E3F1EA 100%)',
              }}
            >
              <div className="min-w-0">
                <div className="font-arcade text-[8.5px] sm:text-[9.5px] text-[#1C1C1C] mb-1.5">
                  <PixelIcon g="✨" /> {tx('NEW DESK EQUIPMENT UNLOCKED!')}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {unlockedInkDefs.map((ink) => (
                    <span
                      key={ink.id}
                      className="crt-well inline-flex items-center gap-1.5 px-2 py-1 font-pixel text-xs font-bold text-[#1C1C1C]"
                    >
                      <span
                        className="w-3 h-3 border-2 border-[#1C1C1C] shrink-0"
                        style={{ backgroundColor: ink.color }}
                      />
                      {tx(ink.name)}
                    </span>
                  ))}
                  {unlockedStampDefs.map((st) => (
                    <span
                      key={st.key}
                      className="crt-well inline-flex items-center gap-1 px-2 py-1 font-pixel text-xs font-bold text-[#1C1C1C]"
                    >
                      <span aria-hidden="true"><PixelText text={st.icon} /></span>
                      {tx('{s} Stamp', { s: tx(st.name) })}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  SoundFX.keyClick();
                  onOpenIdCard();
                }}
                className="mech-key bg-[#1C1C1C] text-[#F7F6F1] px-3 py-2 font-arcade text-[7.5px] shrink-0"
              >
                <PixelIcon g="🪪" /> {tx('EQUIP ▶')}
              </button>
            </section>
          )}

          {/* 5. CHUNKY .mech-key ACTION BAR */}
          <section className="console-panel p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="font-arcade text-[8.5px] text-[#1C1C1C]"><PixelIcon g="🎛" /> {tx('NEXT DISPATCH')}</span>
              {copied && (
                <span className="font-arcade text-[7.5px] bg-[#0E7C55] text-[#F7F6F1] border-2 border-[#1C1C1C] px-2 py-0.5 rounded shadow-[2px_2px_0_#1C1C1C]">
                  {tx('✓ COPIED SHARE CARD!')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  SoundFX.keyClick();
                  onNextShift();
                }}
                className="mech-key pulse-amber bg-[#1C1C1C] text-[#F7F6F1] font-arcade text-[8.5px] sm:text-[9px] py-3 px-2.5"
              >
                {tx('▶ NEXT SHIFT (#{c})', { c: nextShift.caseNum })}
              </button>

              <button
                type="button"
                onClick={handleCopyShare}
                className="mech-key bg-[#0E7C55] text-[#F7F6F1] font-arcade text-[8.5px] sm:text-[9px] py-3 px-2.5"
              >
                <PixelText text={tx(copied ? '✓ COPIED CARD!' : '📋 COPY SHARE CARD')} />
              </button>

              <button
                type="button"
                onClick={() => {
                  SoundFX.keyClick();
                  onOpenIdCard();
                }}
                className="mech-key bg-[#1C1C1C] text-[#F7F6F1] font-arcade text-[8.5px] sm:text-[9px] py-3 px-2.5"
              >
                <PixelIcon g="🪪" /> {tx('ID CARD')}
              </button>

              <button
                type="button"
                onClick={() => {
                  SoundFX.keyClick();
                  onReplayShift();
                }}
                className="mech-key bg-[#F8F7F4] text-[#1C1C1C] font-arcade text-[8.5px] sm:text-[9px] py-3 px-2.5"
              >
                {tx('↺ REPLAY #{c}', { c: shift.caseNum })}
              </button>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (lg:col-span-6): Full Interactive 8-Bit 2D Case Board */}
        <div className="lg:col-span-6 space-y-3.5 min-w-0">
          {/* 6. FULL INTERACTIVE UNMASKED CASE BOARD GRAPH */}
          <CaseBoardGraph layout={graphLayout} mode="full" onInspectNode={onInspectNode} />

        </div>
      </div>
    </div>
  );
};
