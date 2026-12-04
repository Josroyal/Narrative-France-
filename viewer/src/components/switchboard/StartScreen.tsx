import {
  ACTION_META,
  getCityInfo,
  getDeskInk,
  getOperatorRankInfo,
  SHIFTS,
  STAMP_ACTION_ORDER,
} from '../../switchboard/data';
import type { OperatorProfile } from '../../switchboard/types';
import { useT } from '../../i18n/i18n';
import { PixelIcon, PixelText } from './PixelIcon';
import { PixelVigie } from './PixelVigie';

export interface StartScreenProps {
  profile: OperatorProfile;
  onStartShift: (shiftIndex: number) => void;
  onOpenIdCard: () => void;
}

/** Slip of paper in pixels: ink frame, white face, grey text lines. */
function Slip({ x, y, w, cls = '' }: { x: number; y: number; w: number; cls?: string }) {
  return (
    <g className={cls}>
      <rect x={x} y={y} width={w} height={11} fill="#1C1C1C" />
      <rect x={x + 1} y={y + 1} width={w - 2} height={9} fill="#FFFFFF" />
      <rect x={x + 3} y={y + 3} width={w - 8} height={1} fill="#9A968D" />
      <rect x={x + 3} y={y + 5} width={w - 6} height={1} fill="#9A968D" />
      <rect x={x + 3} y={y + 7} width={w - 11} height={1} fill="#9A968D" />
    </g>
  );
}

/**
 * The whole game in three pixel panels, looping: two posts arrive, you stamp how the second
 * relates to the first, and your stamp draws a link on the live map.
 */
function HowItPlays() {
  const tx = useT();
  const panel = 'crt-well flex-1 min-w-0 flex flex-col items-center gap-1.5 px-2 pt-2.5 pb-2';
  const cap = 'font-arcade text-[7px] sm:text-[7.5px] text-[#1C1C1C] text-center leading-snug';
  return (
    <div className="flex items-stretch gap-1.5 sm:gap-2" aria-label={tx('How it plays: read two posts, stamp how they relate, your stamp draws the map')}>
      <div className={panel}>
        <svg viewBox="0 0 40 30" shapeRendering="crispEdges" className="w-full h-20 sm:h-24" aria-hidden="true">
          <Slip x={2} y={3} w={24} />
          <Slip x={14} y={16} w={24} cls="how-slip-b" />
        </svg>
        <span className={cap}>{tx('1 · READ TWO POSTS')}</span>
      </div>
      <span className="self-center font-arcade text-[9px] text-[#9A968D]" aria-hidden="true">▶</span>
      <div className={panel}>
        <svg viewBox="0 0 40 30" shapeRendering="crispEdges" className="w-full h-20 sm:h-24" aria-hidden="true">
          <Slip x={4} y={15} w={32} />
          <g className="how-mark">
            <rect x={17} y={17} width={16} height={7} fill="#E1000F" />
            <rect x={18} y={18} width={14} height={5} fill="#FFFFFF" />
            <rect x={20} y={20} width={10} height={1} fill="#E1000F" />
          </g>
          <g className="how-stamp">
            <rect x={23} y={1} width={4} height={6} fill="#1C1C1C" />
            <rect x={20} y={7} width={10} height={3} fill="#1C1C1C" />
            <rect x={18} y={10} width={14} height={3} fill="#E1000F" />
          </g>
        </svg>
        <span className={cap}>{tx('2 · STAMP HOW THEY RELATE')}</span>
      </div>
      <span className="self-center font-arcade text-[9px] text-[#9A968D]" aria-hidden="true">▶</span>
      <div className={panel}>
        <svg viewBox="0 0 40 30" shapeRendering="crispEdges" className="w-full h-20 sm:h-24" aria-hidden="true">
          <path d="M 8 7 H 31" stroke="#1C1C1C" strokeWidth={2} />
          <path className="how-line" d="M 8 7 V 23 H 31" stroke="#E1000F" strokeWidth={2} fill="none" pathLength={30} />
          <rect x={4} y={3} width={8} height={8} fill="#1C1C1C" />
          <rect x={27} y={3} width={8} height={8} fill="#1C1C1C" />
          <rect x={28} y={4} width={6} height={6} fill="#FFFFFF" />
          <rect x={27} y={19} width={8} height={8} fill="#E1000F" className="how-node" />
        </svg>
        <span className={cap}>{tx('3 · YOUR STAMP DRAWS THE MAP')}</span>
      </div>
    </div>
  );
}

export function StartScreen({ profile, onStartShift, onOpenIdCard }: StartScreenProps) {
  const city = getCityInfo(profile.cityIdx);
  const rankInfo = getOperatorRankInfo(profile.xp);
  const deskInk = getDeskInk(profile.inkId);
  const tx = useT();

  return (
    <section className="flex-1 flex flex-col justify-center items-center py-2 w-full animate-board-in">
      <div className="console-panel max-w-5xl mx-auto w-full p-4 sm:p-6 lg:p-7 relative">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
          {/* LEFT COLUMN (lg:col-span-7): Live Dispatch Briefing & Shift Launch Keys */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-4 text-left">
            {/* Top Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 crt-well px-3 py-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0E7C55] animate-pulse shadow-[0_0_8px_#0E7C55]" />
                <span className="font-arcade text-[8px] sm:text-[9px] text-[#0E7C55]">
                  {tx('DAILY SHIFT · DESK OPEN')}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="crt-well px-2.5 py-1.5 font-arcade text-[7.5px] sm:text-[8px] text-[#1C1C1C]">
                  <PixelIcon g="📍" /> {city.id}
                </span>
                <span className="crt-well px-2.5 py-1.5 font-arcade text-[7.5px] sm:text-[8px] text-[#1C1C1C]">
                  ★ {tx(rankInfo.title)}
                </span>
              </div>
            </div>

            {/* Title, one line of pitch, and the game shown in three pixel panels */}
            <div className="flex flex-col gap-3 my-1">
              <div className="flex items-center gap-3 text-center sm:text-left">
                <PixelVigie reaction="wave" size={64} compact className="shrink-0 hidden sm:block" />
                <div className="min-w-0">
                <h1
                  className="font-arcade text-xl sm:text-2xl xl:text-[26px] text-[#1C1C1C] leading-snug mb-1.5"
                  style={{ textShadow: '4px 4px 0 #D9D4C7' }}
                >
                  NARRO <span className="text-[#1C1C1C]">SWITCHBOARD</span>
                </h1>
                <p className="font-pixel text-sm sm:text-base text-[#3A3935] leading-snug m-0">
                  {tx('Two posts land on your desk. Stamp what happened between them. No true or false: only what changed.')}
                </p>
                </div>
              </div>
              <HowItPlays />
            </div>

            {/* 2 Chunky Shift Launch Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SHIFTS.map((shift, idx) => {
                const completed = profile.completedShifts[shift.caseNum];
                const isPrimary = idx === 0;
                return (
                  <button
                    key={shift.caseNum}
                    type="button"
                    onClick={() => onStartShift(idx)}
                    className={`mech-key p-3.5 sm:p-4 text-left flex flex-col justify-between gap-2.5 ${
                      isPrimary
                        ? 'pulse-amber bg-[#1C1C1C] text-[#F7F6F1]'
                        : 'bg-[#F6F4F1] text-[#1C1C1C]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 w-full">
                      <span
                        className={`font-arcade text-[8px] px-2 py-1 rounded ${
                          isPrimary
                            ? 'bg-[#F7F6F1]/15 text-[#F7F6F1]'
                            : 'bg-[#E6E3D9] text-[#1C1C1C] border border-[#1C1C1C]/40'
                        }`}
                      >
                        {tx('SHIFT {n} · #{c}', { n: shift.id, c: shift.caseNum })}
                      </span>

                      {completed ? (
                        <span
                          className={`font-arcade text-[7.5px] px-1.5 py-1 rounded border-2 border-[#1C1C1C] ${
                            isPrimary
                              ? 'bg-[#0E7C55] text-[#F7F6F1]'
                              : 'bg-[#E3F1EA] text-[#1C1C1C]'
                          }`}
                        >
                          {completed.rank} · {completed.score}%
                        </span>
                      ) : (
                        <span
                          className={`font-pixel text-xs font-bold ${
                            isPrimary ? 'text-[#F7F6F1]/80' : 'text-[#55534D]'
                          }`}
                        >
                          {tx('5 LINKS · ~{k}k', { k: shift.reachNum })}
                        </span>
                      )}
                    </div>

                    <div>
                      <div
                        className={`font-arcade text-[9.5px] sm:text-[10px] leading-snug ${
                          isPrimary ? 'text-[#F7F6F1]' : 'text-[#1C1C1C]'
                        }`}
                      >
                        ▶{' '}
                        {completed
                          ? tx('REPLAY · CASE #{c}', { c: shift.caseNum })
                          : isPrimary
                            ? tx('CLOCK IN · CASE #{c}', { c: shift.caseNum })
                            : tx('SHIFT {n} · CASE #{c}', { n: shift.id, c: shift.caseNum })}
                      </div>
                      <div
                        className={`font-pixel text-sm sm:text-base font-bold mt-1 leading-tight ${
                          isPrimary ? 'text-[#F7F6F1]' : 'text-[#1C1C1C]'
                        }`}
                      >
                        {tx(shift.title)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Footer ID Card Tip */}
            <div className="crt-well px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="font-pixel text-xs sm:text-sm text-[#55534D] font-semibold">
                {tx('Ink:')}{' '}
                <span className="inline-flex items-center gap-1.5 text-[#1C1C1C] font-bold">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full inline-block border border-black"
                    style={{ backgroundColor: deskInk.color }}
                  />
                  {tx(deskInk.name)}
                </span>{' '}
                · {tx('Customize avatar, city & ink on your')}{' '}
                <span className="text-[#1C1C1C] font-bold"><PixelIcon g="🪪" /> {tx('ID CARD')}</span>
              </div>

              <button
                type="button"
                onClick={onOpenIdCard}
                className="mech-key bg-[#F7F6F3] text-[#1C1C1C] px-3 py-1.5 font-arcade text-[8px] shrink-0"
              >
                <PixelIcon g="🪪" /> {tx('ID CARD')}
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN (lg:col-span-5): 4-Stamp Visual Keycap Field Manual */}
          <aside
            aria-label={tx('4-stamp visual keycap field manual')}
            className="lg:col-span-5 flex flex-col justify-between bg-[#EAE7E0] border-2 border-[#C9C4B8] rounded-lg p-3.5 sm:p-4 shadow-[inset_0_2px_16px_rgba(28, 28, 28, 0.10)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b-2 border-dashed border-[#C9C4B8]">
              <span className="font-arcade text-[8.5px] sm:text-[9px] text-[#1C1C1C]">
                <PixelIcon g="📖" /> {tx('4-STAMP MANUAL')}
              </span>
              <span className="inline-flex items-center gap-1 bg-[#E3F1EA] text-[#0E7C55] border-2 border-[#0E7C55]/60 px-2 py-1 rounded font-arcade text-[6.5px] sm:text-[7px]">
                {tx('✓ ZERO TRUE / FALSE BUTTONS')}
              </span>
            </div>

            <div className="space-y-2 flex-1 flex flex-col justify-center">
              {STAMP_ACTION_ORDER.map((actionKey) => {
                const meta = ACTION_META[actionKey];
                const accentColor = actionKey === 'SAME_STORY' ? '#1C1C1C' : meta.color;
                return (
                  <div
                    key={actionKey}
                    className="crt-well px-3 py-2 border-l-4 flex items-center gap-3 text-left"
                    style={{ borderLeftColor: accentColor }}
                  >
                    <kbd className="pixel-kbd shrink-0 text-[10px] min-w-[28px] h-[26px]">
                      {meta.shortcutKey}
                    </kbd>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-arcade text-[8px] sm:text-[8.5px] leading-tight uppercase truncate"
                          style={{ color: accentColor === '#55534D' ? '#1C1C1C' : accentColor }}
                        >
                          <span aria-hidden="true"><PixelText text={meta.emoji} /></span> {tx(meta.shortLabel)}
                        </span>
                        <span
                          className="font-arcade text-[6.5px] px-1.5 py-0.5 rounded bg-[#EFEDE7] border border-[#C9C4B8] shrink-0"
                          style={{ color: accentColor === '#55534D' ? '#1C1C1C' : accentColor }}
                        >
                          {tx(meta.stamp)}
                        </span>
                      </div>
                      <div className="font-pixel text-xs sm:text-[13px] text-[#1C1C1C] leading-snug mt-0.5">
                        {tx(meta.description)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-2.5 pt-2 border-t-2 border-dashed border-[#C9C4B8] flex items-center justify-between gap-2 font-arcade text-[6.5px] text-[#55534D]">
              <span>{tx('⌨ KEYS 1–4 + ENTER')}</span>
              <span className="text-[#1C1C1C]"><PixelIcon g="⚡" /> {tx('3 FUSES · LIVE BOARD')}</span>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
