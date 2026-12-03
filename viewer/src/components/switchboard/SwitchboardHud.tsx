import { useEffect, useRef, useState } from 'react';
import { ACTION_META } from '../../switchboard/data';
import { SoundFX } from '../../switchboard/sfx';
import type {
  CardResult,
  DeskInk,
  ScopeMode,
  ShiftData,
  SwitchboardTab,
} from '../../switchboard/types';
import { PixelIcon, PixelText } from './PixelIcon';
import { useT } from '../../i18n/i18n';

export interface SwitchboardHudProps {
  activeTab: SwitchboardTab;
  showTelemetry: boolean;
  showShiftsBtn: boolean;
  idCardBadge: boolean;
  currentInk: DeskInk;
  crtEnabled: boolean;
  sfxEnabled: boolean;
  onSwitchTab: (tab: SwitchboardTab) => void;
  onOpenShifts: () => void;
  onToggleCrt: () => void;
  onToggleSfx: () => void;

  shift: ShiftData;
  cardIndex: number;
  clarity: number;
  combo: number;
  comboPulseKey: number;
  fuses: number;
  scopeMode: ScopeMode;
  scopeBurstKey: number;
  results: Array<CardResult | undefined>;
  isCardLocked: boolean;
  showCaseStrip: boolean;
  justRevealedIdx: number;
  onInspectNode: (nodeIdx: number) => void;
  onLockedNodeAttempt: (nodeIdx: number) => void;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/** Authentic 8-Bit Pixel-Art Signal Fuse Sprite with Shattered Crack + Rising Smoke Puffs */
function PixelFuseSprite({
  intact,
  isShattering,
}: {
  intact: boolean;
  isShattering: boolean;
}) {
  if (intact) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 12 14"
        shapeRendering="crispEdges"
        className="w-4 h-5 lg:w-[17px] lg:h-[21px] drop-shadow-[1px_1px_0_#1C1C1C]"
      >
        <rect x="3" y="1" width="6" height="2" fill="#55534D" />
        <rect x="2" y="3" width="8" height="8" fill="#EAE7E0" />
        <rect x="4" y="4" width="4" height="6" fill="#1C1C1C" />
        <rect x="5" y="5" width="2" height="4" fill="#1C1C1C" />
        <rect x="3" y="11" width="6" height="2" fill="#55534D" />
      </svg>
    );
  }

  return (
    <span className={`fuse-socket-wrap ${isShattering ? 'fuse-socket-shattering' : ''}`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 12 14"
        shapeRendering="crispEdges"
        className={`w-4 h-5 lg:w-[17px] lg:h-[21px] ${isShattering ? 'opacity-100' : 'opacity-65'}`}
      >
        {/* Charred end caps */}
        <rect x="3" y="1" width="6" height="2" fill="#6B6862" />
        <rect x="2" y="3" width="8" height="8" fill="#E6E3D9" />
        {/* Cracked glass pixel fractures */}
        <rect x="3" y="4" width="2" height="1" fill="#55534D" />
        <rect x="4" y="5" width="1" height="2" fill="#1C1C1C" />
        <rect x="7" y="6" width="2" height="1" fill="#55534D" />
        <rect x="8" y="8" width="1" height="2" fill="#6B6862" />
        {/* Snapped glowing/dead filament stubs */}
        <rect x="5" y="4" width="2" height="2" fill={isShattering ? '#1C1C1C' : '#E1000F'} />
        <rect x="5" y="8" width="2" height="2" fill={isShattering ? '#1C1C1C' : '#A8000B'} />
        <rect x="3" y="11" width="6" height="2" fill="#6B6862" />
      </svg>

      {/* Rising animated 8-bit pixel smoke puffs on fuse shatter */}
      {isShattering && (
        <>
          <span aria-hidden="true" className="fuse-smoke-puff" />
          <span aria-hidden="true" className="fuse-smoke-puff puff-2" />
          <span aria-hidden="true" className="fuse-smoke-puff puff-3" />
        </>
      )}
    </span>
  );
}

export function SwitchboardHud({
  activeTab,
  showTelemetry,
  showShiftsBtn,
  idCardBadge,
  currentInk,
  crtEnabled,
  sfxEnabled,
  onSwitchTab,
  onOpenShifts,
  onToggleCrt,
  onToggleSfx,
  shift,
  cardIndex,
  clarity,
  combo,
  comboPulseKey,
  fuses,
  scopeMode,
  scopeBurstKey,
  results,
  isCardLocked,
  showCaseStrip,
  justRevealedIdx,
  onInspectNode,
  onLockedNodeAttempt,
}: SwitchboardHudProps) {
  const tx = useT();
  const reducedMotion = usePrefersReducedMotion();
  const [scopePaused, setScopePaused] = useState(false);
  const [displayClarity, setDisplayClarity] = useState(clarity);
  const [displayedLitLeds, setDisplayedLitLeds] = useState<number>(() =>
    Math.round(Math.min(100, clarity) / 10),
  );
  const [lastPoppedLed, setLastPoppedLed] = useState<number>(-1);
  const [shatteringFuseIdx, setShatteringFuseIdx] = useState<number | null>(null);
  const [lockedShakeIdx, setLockedShakeIdx] = useState<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const displayClarityRef = useRef(clarity);
  const comboRef = useRef(combo);
  comboRef.current = combo;
  const prevFusesRef = useRef(fuses);
  const shatterTimerRef = useRef<number | null>(null);
  const lockedShakeTimerRef = useRef<number | null>(null);
  const scopeStateRef = useRef<{ mode: ScopeMode; timer: number; phase: number }>({
    mode: 'calm',
    timer: 0,
    phase: 0,
  });

  // Clean up one-shot timers on unmount
  useEffect(() => {
    return () => {
      if (shatterTimerRef.current !== null) window.clearTimeout(shatterTimerRef.current);
      if (lockedShakeTimerRef.current !== null) window.clearTimeout(lockedShakeTimerRef.current);
    };
  }, []);

  // Detect exact blown fuse socket & trigger in-place shatter + rising pixel smoke
  useEffect(() => {
    const prev = prevFusesRef.current;
    prevFusesRef.current = fuses;
    if (fuses < prev) {
      const blownIdx = Math.max(0, Math.min(2, fuses));
      if (shatterTimerRef.current !== null) {
        window.clearTimeout(shatterTimerRef.current);
      }
      if (!reducedMotion) {
        setShatteringFuseIdx(blownIdx);
        shatterTimerRef.current = window.setTimeout(() => {
          setShatteringFuseIdx(null);
          shatterTimerRef.current = null;
        }, 1400);
      }
    } else if (fuses > prev) {
      if (shatterTimerRef.current !== null) {
        window.clearTimeout(shatterTimerRef.current);
        shatterTimerRef.current = null;
      }
      setShatteringFuseIdx(null);
    }
  }, [fuses, reducedMotion]);

  // Trigger CRT oscilloscope surge/static burst
  useEffect(() => {
    if (scopeBurstKey === 0) return;
    scopeStateRef.current.mode = scopeMode;
    scopeStateRef.current.timer = scopeMode === 'static' ? 65 : scopeMode === 'surge' ? 60 : 0;
  }, [scopeMode, scopeBurstKey]);

  // Animate numeric clarity counter smoothly (instant if reducedMotion)
  useEffect(() => {
    if (reducedMotion) {
      displayClarityRef.current = clarity;
      setDisplayClarity(clarity);
      return;
    }
    const start = displayClarityRef.current;
    const diff = clarity - start;
    if (Math.abs(diff) < 0.2) {
      displayClarityRef.current = clarity;
      setDisplayClarity(clarity);
      return;
    }

    let frame = 0;
    const totalFrames = 14;
    let rafId = 0;
    const step = () => {
      frame += 1;
      const next = start + (diff * frame) / totalFrames;
      displayClarityRef.current = next;
      setDisplayClarity(next);
      if (frame < totalFrames) {
        rafId = requestAnimationFrame(step);
      } else {
        displayClarityRef.current = clarity;
        setDisplayClarity(clarity);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [clarity, reducedMotion]);

  // Cascading Clarity LEDs: step sequentially (~65ms per segment) with subtle pitch-rising blip
  const targetLitLeds = Math.round(Math.min(100, clarity) / 10);
  useEffect(() => {
    if (reducedMotion || targetLitLeds <= displayedLitLeds) {
      if (displayedLitLeds !== targetLitLeds) {
        setDisplayedLitLeds(targetLitLeds);
        setLastPoppedLed(-1);
      }
      return;
    }

    const timer = window.setTimeout(() => {
      const nextLit = displayedLitLeds + 1;
      setDisplayedLitLeds(nextLit);
      setLastPoppedLed(nextLit - 1);
      SoundFX.ledTick(nextLit);
    }, 65);

    return () => window.clearTimeout(timer);
  }, [targetLitLeds, displayedLitLeds, reducedMotion]);

  // Live 8-Bit CRT Oscilloscope renderer (scales with Combo Heat x1..x5!)
  useEffect(() => {
    if (!showTelemetry) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    let rafId: number | null = null;

    const drawFrame = (isStatic: boolean) => {
      const s = scopeStateRef.current;
      const liveCombo = comboRef.current;
      ctx.fillStyle = '#E6E3D9';
      ctx.fillRect(0, 0, w, h);

      // Centerline grid
      ctx.fillStyle = liveCombo >= 4 ? '#FCFBFA' : '#F4F2EE';
      ctx.fillRect(0, Math.floor(h / 2), w, 1);

      const activeMode = s.timer > 0 ? s.mode : 'calm';
      if (!isStatic && s.timer > 0) {
        s.timer -= 1;
      }

      const isOverdrive = liveCombo >= 4;
      const isOverclock = liveCombo === 3;

      ctx.beginPath();
      ctx.strokeStyle =
        activeMode === 'static'
          ? '#E1000F'
          : activeMode === 'surge'
            ? isOverdrive
              ? '#1C1C1C'
              : '#1C1C1C'
            : isOverdrive
              ? '#1C1C1C'
              : isOverclock
                ? '#1C1C1C'
                : '#0E7C55';
      ctx.lineWidth = isOverdrive ? 2.2 : 2;

      for (let x = 0; x < w; x += 2) {
        let y = h / 2;
        if (activeMode === 'static') {
          y += (Math.random() - 0.5) * 18;
        } else if (activeMode === 'surge') {
          const surgeAmp = isOverdrive ? 9.5 : 8.5;
          y += Math.sin(x * 0.26 + s.phase * 2.5) * surgeAmp;
        } else if (isOverdrive) {
          y +=
            Math.sin(x * 0.22 + s.phase * 1.9) * 7.2 +
            Math.sin(x * 0.44 - s.phase * 1.2) * 1.6;
        } else if (isOverclock) {
          y +=
            Math.sin(x * 0.18 + s.phase * 1.45) * 6.8 +
            Math.cos(x * 0.36 + s.phase) * 1.0;
        } else {
          y += Math.sin(x * 0.14 + s.phase) * 4.5;
        }
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Gold overdrive peak sparkle pixels on x4-x5
      if (isOverdrive && activeMode !== 'static') {
        ctx.fillStyle = '#1C1C1C';
        const peakX = Math.floor(((s.phase * 16) % (w - 8)) + 4);
        const peakY = Math.round(h / 2 + Math.sin(peakX * 0.22 + s.phase * 1.9) * 7.2);
        ctx.fillRect(peakX, peakY - 1, 3, 3);
      }

      if (!isStatic) {
        s.phase += isOverdrive ? 0.24 : isOverclock ? 0.2 : 0.16;
        rafId = requestAnimationFrame(() => drawFrame(false));
      }
    };

    if (reducedMotion || scopePaused) {
      drawFrame(true);
      return;
    }

    rafId = requestAnimationFrame(() => drawFrame(false));
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [showTelemetry, reducedMotion, scopePaused, scopeBurstKey, scopeMode, combo]);

  // Auto-center active or just-revealed node in mobile Case Board strip
  useEffect(() => {
    if (!showCaseStrip || !stripRef.current) return;
    const focusNodeIdx = justRevealedIdx >= 0 ? justRevealedIdx + 1 : cardIndex + 1;
    const targetBtn = stripRef.current.querySelector<HTMLButtonElement>(
      `button[data-strip-node="${focusNodeIdx}"]`,
    );
    if (!targetBtn) return;
    const rafId = requestAnimationFrame(() => {
      targetBtn.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    });
    return () => cancelAnimationFrame(rafId);
  }, [cardIndex, justRevealedIdx, showCaseStrip, reducedMotion]);

  const completedCount = results.filter(Boolean).length;
  const roundedClarity = Math.round(displayClarity);
  const activeCard = shift.cards[cardIndex];
  const post1NodeIdx = activeCard ? activeCard.parentNodeIdx : 0;

  const isOverclock = showTelemetry && combo === 3;
  const isOverdrive = showTelemetry && combo >= 4;

  const comboColor = isOverdrive
    ? '#1C1C1C'
    : isOverclock
      ? '#1C1C1C'
      : combo >= 2
        ? '#0E7C55'
        : '#1C1C1C';

  const scrollStrip = (dir: -1 | 1) => {
    if (!stripRef.current) return;
    SoundFX.keyClick();
    stripRef.current.scrollBy({
      left: dir * 210,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  const handleStripNodeClick = (nodeIdx: number) => {
    const unlocked = nodeIdx === 0 || Boolean(results[nodeIdx - 1]);
    SoundFX.keyClick();
    if (!unlocked) {
      setLockedShakeIdx(nodeIdx);
      if (lockedShakeTimerRef.current !== null) {
        window.clearTimeout(lockedShakeTimerRef.current);
      }
      lockedShakeTimerRef.current = window.setTimeout(() => {
        setLockedShakeIdx((cur) => (cur === nodeIdx ? null : cur));
        lockedShakeTimerRef.current = null;
      }, 250);
      onLockedNodeAttempt(nodeIdx);
      return;
    }
    onInspectNode(nodeIdx);
  };

  return (
    <div className="mb-2.5 shrink-0">
      {/* UNIFIED SINGLE-ROW 8-BIT ARCADE CONSOLE HEADER BAR (Nav + Telemetry + Utilities) */}
      <header
        aria-label={tx('Switchboard console and telemetry')}
        className={`console-panel sb-cockpit-bar px-2.5 py-1.5 lg:px-3 lg:py-1.5 relative ${
          isOverdrive ? 'sb-hud-overdrive' : ''
        }`}
      >
        {/* Cyan/Gold Pixel Scan-Pulse sweeping across unified console bar on x4-x5 OVERDRIVE */}
        {isOverdrive && <div aria-hidden="true" className="hud-overdrive-scan" />}

        <div className="relative z-10 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
          {/* LEFT: Sub-Navigation Keys (DESK / ID CARD / SHIFTS) */}
          <nav
            aria-label={tx('Switchboard console navigation')}
            className="flex items-center gap-1.5 shrink-0 order-1"
          >
            <button
              type="button"
              onClick={() => onSwitchTab('desk')}
              aria-current={activeTab === 'desk' ? 'page' : undefined}
              className={`mech-key bg-[#F7F6F3] text-[#1C1C1C] px-2.5 xl:px-3 py-1.5 font-arcade text-[8px] sm:text-[9px] ${
                activeTab === 'desk' ? 'mode-tab-active' : ''
              }`}
            >
              <PixelIcon g="📻" /> {tx('DESK')}
            </button>

            <button
              type="button"
              onClick={() => onSwitchTab('idcard')}
              aria-current={activeTab === 'idcard' ? 'page' : undefined}
              className={`mech-key bg-[#F7F6F3] text-[#1C1C1C] px-2.5 xl:px-3 py-1.5 font-arcade text-[8px] sm:text-[9px] relative ${
                activeTab === 'idcard' ? 'mode-tab-active' : ''
              }`}
            >
              <PixelIcon g="🪪" /> {tx('ID CARD')}
              {idCardBadge && (
                <span
                  aria-label={tx('New operator profile update')}
                  className="absolute -top-1.5 -right-1.5 w-3 h-3 rounded-full bg-[#0E7C55] border-2 border-[#1C1C1C] animate-bounce"
                />
              )}
            </button>

            {showShiftsBtn && (
              <button
                type="button"
                onClick={onOpenShifts}
                className="mech-key bg-[#F2F0EC] text-[#1C1C1C] px-2 xl:px-2.5 py-1.5 font-arcade text-[8px] sm:text-[9px]"
              >
                <PixelIcon g="📋" /> {tx('SHIFTS')}
              </button>
            )}
          </nav>

          {/* CENTER: Active Play HUD Telemetry (single inline row on lg+, clean second row on < lg) */}
          {showTelemetry ? (
            <div className="order-3 lg:order-2 w-full lg:w-auto lg:flex-1 min-w-0 border-t border-[#C9C4B8] pt-2 mt-0.5 lg:border-t-0 lg:pt-0 lg:mt-0 flex items-center justify-between lg:justify-center gap-1.5 xl:gap-2">
              {/* Case Badge + Overclock/Overdrive Heat Pill */}
              <div className="hidden xl:flex items-center gap-1.5 shrink-0">
                <span className="crt-well px-2 py-1.5 font-arcade text-[7.5px] text-[#1C1C1C] whitespace-nowrap">
                  {tx('S{n} · #{c}', { n: shift.id, c: shift.caseNum })}
                </span>
                {isOverdrive && (
                  <span className="font-arcade text-[6.5px] bg-[#1C1C1C] text-[#F7F6F1] px-1.5 py-1 rounded border border-[#1C1C1C] shadow-[0_0_8px_rgba(28, 28, 28, 0.10)] whitespace-nowrap">
                    <PixelIcon g="⚡" /> {tx('OVERDRIVE')}
                  </span>
                )}
                {isOverclock && (
                  <span className="font-arcade text-[6.5px] bg-[#1C1C1C] text-[#F7F6F1] px-1.5 py-1 rounded border border-[#1C1C1C] whitespace-nowrap">
                    <PixelIcon g="🔥" /> {tx('OVERCLOCK')}
                  </span>
                )}
              </div>

              {/* Live 8-Bit CRT Oscilloscope */}
              <div className="crt-well px-1 py-1 flex items-center gap-1 shrink-0 w-[86px] sm:w-[104px] lg:w-[88px] xl:w-[102px]">
                <canvas
                  ref={canvasRef}
                  width={100}
                  height={22}
                  className="w-full h-[22px] block rounded-sm"
                  aria-hidden="true"
                />
                {!reducedMotion && (
                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.keyClick();
                      setScopePaused((p) => !p);
                    }}
                    aria-label={tx(scopePaused ? 'Resume live oscilloscope' : 'Pause live oscilloscope')}
                    title={tx(scopePaused ? 'Resume oscilloscope' : 'Pause oscilloscope')}
                    className="shrink-0 px-0.5 font-arcade text-[6.5px] text-[#55534D] hover:text-[#1C1C1C] cursor-pointer"
                  >
                    {scopePaused ? '▶' : '❚❚'}
                  </button>
                )}
              </div>

              {/* 10-Segment Cascading Clarity LEDs + % */}
              <div
                className="flex-1 min-w-[116px] max-w-[240px] crt-well px-2 py-1"
                role="progressbar"
                aria-label={tx('Case clarity')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={roundedClarity}
              >
                <div className="flex items-center justify-between leading-none mb-1">
                  <span className="font-arcade text-[6.5px] text-[#55534D]">{tx('CLARITY')}</span>
                  <span className="font-arcade text-[8.5px] text-[#0E7C55]">
                    {roundedClarity}%
                  </span>
                </div>
                <div className="grid grid-cols-10 gap-0.5 sm:gap-1" aria-hidden="true">
                  {Array.from({ length: 10 }).map((_, idx) => {
                    const isLit = idx < displayedLitLeds;
                    const isPopping = idx === lastPoppedLed && isLit;
                    const ledCls = !isLit
                      ? ''
                      : idx >= 8
                        ? 'lit-cyan'
                        : idx >= 5
                          ? 'lit-green'
                          : 'lit-amber';
                    return (
                      <div
                        key={idx}
                        className={`led-seg led-seg-compact ${ledCls} ${
                          isPopping ? 'led-pop' : ''
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Combo Multiplier Readout (with Overclock / Overdrive Heat) */}
              <div
                key={comboPulseKey}
                title={tx(
                  isOverdrive
                    ? 'Signal Lock Overdrive active!'
                    : isOverclock
                      ? 'Overclock combo active!'
                      : 'Active combo multiplier'
                )}
                className={`crt-well px-2 py-1.5 flex items-center justify-center gap-1 shrink-0 ${
                  comboPulseKey > 0 ? 'animate-combo-pop' : ''
                } ${
                  isOverdrive
                    ? 'combo-well-overdrive'
                    : isOverclock
                      ? 'combo-well-overclock'
                      : ''
                }`}
              >
                {(isOverclock || isOverdrive) && (
                  <>
                    <span
                      aria-hidden="true"
                      className="combo-sparkle absolute top-0.5 left-1 w-1 h-1"
                      style={{ backgroundColor: isOverdrive ? '#1C1C1C' : '#1C1C1C' }}
                    />
                    <span
                      aria-hidden="true"
                      className="combo-sparkle-alt absolute bottom-0.5 right-1 w-1 h-1"
                      style={{ backgroundColor: isOverdrive ? '#1C1C1C' : '#1C1C1C' }}
                    />
                  </>
                )}
                <span className="font-arcade text-[6.5px] text-[#55534D] hidden sm:inline">
                  <PixelText text={isOverdrive ? '⚡' : isOverclock ? '🔥' : 'CMB'} />
                </span>
                <span
                  className="font-arcade text-[10px] leading-none"
                  style={{ color: comboColor }}
                >
                  x{combo}
                </span>
              </div>

              {/* 3 Shattering Pixel-Art Signal Fuses (single DOM instance for exact shatter coords!) */}
              <div
                className="flex items-center gap-0.5 crt-well px-1.5 py-1 shrink-0"
                title={tx('Signal Fuses ({f}/3 intact)', { f: fuses })}
                aria-label={tx('Signal fuses remaining: {f} of 3', { f: fuses })}
              >
                <span className="font-arcade text-[6.5px] text-[#55534D] mr-1 hidden 2xl:inline">
                  {tx('FUSES')}
                </span>
                {[0, 1, 2].map((idx) => (
                  <span key={idx} data-fuse-socket={idx} className="inline-flex">
                    <PixelFuseSprite
                      intact={idx < fuses}
                      isShattering={shatteringFuseIdx === idx}
                    />
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="hidden lg:flex items-center gap-2 order-2">
              <span className="font-arcade text-[10px] text-[#1C1C1C] tracking-wider">
                VIGIE <span className="text-[#1C1C1C]">SWITCHBOARD</span>
              </span>
              <span className="crt-well px-2 py-1 font-arcade text-[7px] text-[#1C1C1C]">
                {tx('8-BIT DISPATCH CONSOLE')}
              </span>
            </div>
          )}

          {/* RIGHT: Utility Controls (Desk Ink Pill, CRT Toggle, SFX Toggle) */}
          <div className="flex items-center gap-1.5 shrink-0 order-2 lg:order-3">
            <button
              type="button"
              onClick={() => onSwitchTab('idcard')}
              title={tx('Equipped Desk Ink: {i} — tap to change on ID Card', { i: tx(currentInk.name) })}
              aria-label={tx('Equipped Desk Ink: {i}', { i: tx(currentInk.short) })}
              className="hidden sm:inline-flex items-center gap-1.5 crt-well px-2 py-1.5 font-pixel text-xs font-bold text-[#1C1C1C] hover:text-[#1C1C1C] cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-full inline-block border border-black shrink-0"
                style={{ backgroundColor: currentInk.color }}
              />
              <span className={showTelemetry ? 'hidden 2xl:inline' : 'inline'}>
                {tx(currentInk.short)}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleCrt}
              aria-pressed={crtEnabled}
              aria-label={tx('Toggle CRT scanline overlay')}
              className={`mech-key px-2 xl:px-2.5 py-1.5 font-arcade text-[7.5px] sm:text-[8px] ${
                crtEnabled
                  ? 'bg-[#FFFFFE] text-[#1C1C1C]'
                  : 'bg-[#F3F2ED] text-[#55534D]'
              }`}
            >
              <PixelIcon g="📺" /> <span className={showTelemetry ? 'hidden xl:inline' : 'inline'}>CRT </span>
              {tx(crtEnabled ? 'ON' : 'OFF')}
            </button>

            <button
              type="button"
              onClick={onToggleSfx}
              aria-pressed={sfxEnabled}
              aria-label={tx('Toggle 8-bit sound effects')}
              className={`mech-key px-2 xl:px-2.5 py-1.5 font-arcade text-[7.5px] sm:text-[8px] ${
                sfxEnabled
                  ? 'bg-[#F9F9F7] text-[#1C1C1C]'
                  : 'bg-[#F3F2ED] text-[#55534D]'
              }`}
            >
              <PixelText text={sfxEnabled ? '🔊' : '🔇'} />{' '}
              <span className={showTelemetry ? 'hidden xl:inline' : 'inline'}>{tx('SFX')} </span>
              {tx(sfxEnabled ? 'ON' : 'OFF')}
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE / NARROW (< lg) HORIZONTAL CASE BOARD STRIP (Hidden on lg+ where Live 2D Case Board sits beside Signal Desk) */}
      {showTelemetry && showCaseStrip && (
        <section
          aria-label={tx('Case board strip')}
          className="lg:hidden console-panel px-2.5 py-2 mt-2"
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="min-w-0">
              <div className="font-arcade text-[8px] sm:text-[9px] text-[#1C1C1C] truncate">
                {tx('CASE #{c}', { c: shift.caseNum })} · {tx(shift.title)}
              </div>
              <div className="font-pixel text-xs text-[#55534D] font-semibold">
                {tx('Tap any unlocked box to inspect its post')} <PixelIcon g="🔍" />
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-arcade text-[8px] text-[#1C1C1C]">
                {completedCount} / {shift.cards.length}
              </span>
              <button
                type="button"
                onClick={() => scrollStrip(-1)}
                aria-label={tx('Scroll case board left')}
                className="mech-key bg-[#F7F6F3] text-[#1C1C1C] px-2 py-1 font-arcade text-[8px]"
              >
                ◀
              </button>
              <button
                type="button"
                onClick={() => scrollStrip(1)}
                aria-label={tx('Scroll case board right')}
                className="mech-key bg-[#F7F6F3] text-[#1C1C1C] px-2 py-1 font-arcade text-[8px]"
              >
                ▶
              </button>
            </div>
          </div>

          <div
            ref={stripRef}
            className="case-board-scroll flex items-center gap-1 overflow-x-auto pt-3 pb-1.5 px-0.5"
          >
            {/* Origin Node (0) */}
            <button
              type="button"
              data-strip-node="0"
              onClick={() => handleStripNodeClick(0)}
              className="case-node revealed relative shrink-0 px-2.5 py-1.5 rounded border-2 border-[#1C1C1C] text-center min-w-[96px]"
            >
              {!isCardLocked && post1NodeIdx === 0 && (
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 font-arcade text-[6px] bg-[#1C1C1C] text-[#F7F6F1] px-1.5 py-0.5 rounded border border-[#1C1C1C] whitespace-nowrap">
                  POST 1
                </span>
              )}
              <div className="font-arcade text-[7px] text-[#1C1C1C]">{tx('01 ORIGIN')}</div>
              <div className="font-pixel text-xs font-bold text-[#1C1C1C] leading-tight mt-0.5 truncate">
                {tx(shift.originLabel)}
              </div>
            </button>

            {/* 5 Shift Link Nodes */}
            {shift.cards.map((card, idx) => {
              const nodeIdx = idx + 1;
              const res = results[idx];
              const isCurrent = idx === cardIndex && !res;
              const isPost1 = !isCardLocked && post1NodeIdx === nodeIdx;
              const meta = res ? ACTION_META[res.action] : null;
              const wireColor = meta
                ? res?.action === 'SAME_STORY'
                  ? '#1C1C1C'
                  : meta.color
                : isCurrent
                  ? '#1C1C1C'
                  : '#FEFEFE';
              const isCut = res?.action === 'UNRELATED';
              const isTwist = res?.action === 'TWISTED_IT';
              const numLabel = String(nodeIdx + 1).padStart(2, '0');
              const isWiggling = lockedShakeIdx === nodeIdx;

              const nodeCls = res ? 'revealed' : isCurrent ? 'active-target' : 'fogged';
              const topText = meta
                ? `${meta.emoji} ${numLabel}`
                : isCurrent
                  ? tx('{n} LIVE', { n: numLabel })
                  : `${numLabel} ???`;
              const bottomText = tx(res ? card.nodeLabel : isCurrent ? 'STAMP NOW' : 'LOCKED');

              return (
                <div key={card.index} className="flex items-center shrink-0">
                  {/* Connector Wire */}
                  <div
                    className="shrink-0 w-7 flex items-center justify-center relative h-6"
                    aria-hidden="true"
                  >
                    <svg
                      className="w-full h-5 overflow-visible"
                      viewBox="0 0 36 20"
                      preserveAspectRatio="none"
                    >
                      {isCut ? (
                        <>
                          <line x1="0" y1="10" x2="12" y2="10" stroke="#55534D" strokeWidth="2.5" />
                          <line x1="24" y1="10" x2="36" y2="10" stroke="#55534D" strokeWidth="2.5" />
                          <text
                            x="18"
                            y="14"
                            textAnchor="middle"
                            fill="#E1000F"
                            fontSize="11"
                            fontWeight="bold"
                          >
                            ✕
                          </text>
                        </>
                      ) : isTwist ? (
                        <polyline
                          points="0,10 8,5 14,15 22,5 28,15 36,10"
                          fill="none"
                          stroke="#E1000F"
                          strokeWidth="2.5"
                        />
                      ) : (
                        <line
                          x1="0"
                          y1="10"
                          x2="36"
                          y2="10"
                          stroke={wireColor}
                          strokeWidth={res ? 3 : 2}
                          strokeDasharray={res ? undefined : '4 3'}
                        />
                      )}
                    </svg>
                  </div>

                  {/* Node Tile */}
                  <button
                    type="button"
                    data-strip-node={nodeIdx}
                    onClick={() => handleStripNodeClick(nodeIdx)}
                    style={meta ? { borderColor: wireColor } : undefined}
                    className={`case-node ${nodeCls} ${
                      isWiggling ? 'animate-locked-wiggle' : ''
                    } relative shrink-0 px-2.5 py-1.5 rounded border-2 text-center min-w-[96px]`}
                  >
                    {isPost1 && (
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 font-arcade text-[6px] bg-[#1C1C1C] text-[#F7F6F1] px-1.5 py-0.5 rounded border border-[#1C1C1C] whitespace-nowrap">
                        POST 1
                      </span>
                    )}
                    {isCurrent && (
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 font-arcade text-[6px] bg-[#1C1C1C] text-[#F7F6F1] px-1.5 py-0.5 rounded border border-[#1C1C1C] whitespace-nowrap">
                        POST 2
                      </span>
                    )}
                    <div className="font-arcade text-[7px] opacity-90"><PixelText text={topText} /></div>
                    <div className="font-pixel text-xs font-bold leading-tight mt-0.5 truncate">
                      <PixelText text={bottomText} />
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
