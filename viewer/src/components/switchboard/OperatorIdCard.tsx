import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ARCHIVE_CASE_41,
  AVATARS,
  BEATS,
  buildArchiveGraphLayout,
  buildArchiveInspectableNode,
  buildBellCurve,
  buildInspectableNode,
  buildShiftGraphLayout,
  CITIES,
  CITY_COORDS,
  DESK_INKS,
  getCityInfo,
  getOperatorRankInfo,
  SHIFTS,
  UNLOCKABLE_STAMPS,
} from '../../switchboard/data';
import { SoundFX } from '../../switchboard/sfx';
import type {
  AvatarId,
  BeatId,
  CaseGraphLayout,
  DeskInkId,
  InspectableNode,
  OperatorProfile,
} from '../../switchboard/types';
import { CaseBoardGraph } from './CaseBoardGraph';
import { NodeInspectModal } from './NodeInspectModal';
import { PixelIcon, PixelText } from './PixelIcon';
import { currentLang, translate, useT, type T } from '../../i18n/i18n';

const tr = (en: string, vars?: Record<string, string | number>) => translate(currentLang(), en, vars);

/** Log lines are saved in English with case numbers inside; translate them when shown. */
function teletypeLine(line: string, tx: T): string {
  let m = line.match(/^✓ Case #(\d+) \((.+)\): separate groups agreed, so its links count \(demo\)\.$/);
  if (m) return tx('✓ Case #{c} ({t}): separate groups agreed, so its links count (demo).', { c: m[1], t: tx(m[2]) });
  m = line.match(/^🎯 Bull's-Eye! Your highlight on Case #(\d+) matched the #1 twisted word\.$/);
  if (m) return tx('🎯 Bull’s-Eye! Your highlight on Case #{c} matched the #1 twisted word.', { c: m[1] });
  m = line.match(/^✓ Your stamps agreed with (\d+)% of simulated players \(demo\)\.$/);
  if (m) return tx('✓ Your stamps agreed with {p}% of simulated players (demo).', { p: m[1] });
  return tx(line);
}

export interface OperatorIdCardProps {
  profile: OperatorProfile;
  onSelectAvatar: (avatarIdx: number) => void;
  onSelectCity: (cityIdx: number) => void;
  onSelectInk: (inkId: DeskInkId) => void;
  onToggleBeat: (beatId: BeatId) => void;
  onStartShift: (shiftIndex: number) => void;
  onUpdateCallsign?: (callsign: string) => void;
}

/**
 * ALL 4 ORIGINAL 8-BIT PIXEL-ART SVG OPERATOR AVATARS
 * Restored faithfully from vigie_switchboard.html (lines 1272-1330) with shapeRendering="crispEdges".
 */
const PixelAvatarSvg: React.FC<{ id: AvatarId; className?: string }> = ({
  id,
  className = 'w-full h-full',
}) => {
  switch (id) {
    case 'headphones':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="4" y="2" width="8" height="2" fill="#1C1C1C" />
          <rect x="3" y="4" width="1" height="5" fill="#1C1C1C" />
          <rect x="12" y="4" width="1" height="5" fill="#1C1C1C" />
          <rect x="2" y="6" width="2" height="3" fill="#1C1C1C" />
          <rect x="12" y="6" width="2" height="3" fill="#1C1C1C" />
          <rect x="4" y="4" width="8" height="7" fill="#1C1C1C" />
          <rect x="5" y="6" width="2" height="2" fill="#EFEDE7" />
          <rect x="9" y="6" width="2" height="2" fill="#EFEDE7" />
          <rect x="6" y="9" width="4" height="1" fill="#1C1C1C" />
          <rect x="3" y="11" width="10" height="4" fill="#1C1C1C" />
          <rect x="6" y="11" width="4" height="4" fill="#1C1C1C" />
        </svg>
      );
    case 'press_hat':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="4" y="1" width="8" height="3" fill="#6B6862" />
          <rect x="2" y="4" width="12" height="1" fill="#6B6862" />
          <rect x="9" y="2" width="3" height="2" fill="#1C1C1C" />
          <rect x="4" y="5" width="8" height="6" fill="#1C1C1C" />
          <rect x="5" y="7" width="2" height="1" fill="#EFEDE7" />
          <rect x="9" y="7" width="2" height="1" fill="#EFEDE7" />
          <rect x="6" y="9" width="4" height="1" fill="#1C1C1C" />
          <rect x="3" y="11" width="10" height="4" fill="#FFFFFF" />
          <rect x="7" y="11" width="2" height="4" fill="#E1000F" />
        </svg>
      );
    case 'retro_glasses':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="4" y="2" width="8" height="3" fill="#EFEBE0" />
          <rect x="4" y="5" width="8" height="6" fill="#1C1C1C" />
          <rect x="4" y="6" width="3" height="2" fill="#1C1C1C" />
          <rect x="9" y="6" width="3" height="2" fill="#1C1C1C" />
          <rect x="7" y="6" width="2" height="1" fill="#EFEDE7" />
          <rect x="6" y="9" width="4" height="1" fill="#1C1C1C" />
          <rect x="3" y="11" width="10" height="4" fill="#0E7C55" />
          <rect x="6" y="11" width="4" height="2" fill="#0B6B48" />
        </svg>
      );
    case 'night_owl':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
          <rect x="3" y="2" width="10" height="3" fill="#6B6862" />
          <rect x="3" y="5" width="10" height="6" fill="#1C1C1C" />
          <rect x="4" y="6" width="3" height="3" fill="#1C1C1C" />
          <rect x="9" y="6" width="3" height="3" fill="#1C1C1C" />
          <rect x="5" y="7" width="1" height="1" fill="#EFEDE7" />
          <rect x="10" y="7" width="1" height="1" fill="#EFEDE7" />
          <rect x="7" y="9" width="2" height="1" fill="#1C1C1C" />
          <rect x="2" y="11" width="12" height="4" fill="#FBFBF9" />
          <rect x="6" y="12" width="4" height="2" fill="#1C1C1C" />
        </svg>
      );
  }
};

/**
 * 8-Bit CRT Stepped Pixel-Bar Season Bell Curve SVG (matches vigie_switchboard.html mini bell curve).
 */
const SeasonPixelBellCurve: React.FC<{ avgTopPct: number }> = ({ avgTopPct }) => {
  const tx = useT();
  const approxScore = Math.max(50, Math.min(96, 100 - avgTopPct));
  const barCount = 20;
  const dist = useMemo(() => buildBellCurve(approxScore, barCount), [approxScore]);

  const W = 260;
  const H = 108;
  const padX = 12;
  const baseY = H - 14;
  const maxH = H - 36;
  const slotW = (W - padX * 2) / barCount;
  const barW = Math.max(5, Math.floor(slotW - 3));

  const playerPt = dist.points[dist.playerIndex] ?? dist.points[dist.points.length - 1];
  const px = padX + dist.playerIndex * slotW + slotW / 2;
  const py = baseY - Math.max(4, Math.round(playerPt.density * maxH));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-24 block select-none"
      role="img"
      aria-label={tx('Season bell curve showing average finish in the top {p} percent', { p: avgTopPct })}
    >
      <line x1={padX} y1={baseY} x2={W - padX} y2={baseY} stroke="#FEFEFE" strokeWidth={2} />
      <g shapeRendering="crispEdges">
        {dist.points.map((pt, i) => {
          const bh = Math.max(4, Math.round(pt.density * maxH));
          const bx = Math.round(padX + i * slotW + (slotW - barW) / 2);
          const by = Math.round(baseY - bh);
          const fill = pt.isPlayer ? '#1C1C1C' : pt.isAbovePlayer ? '#0E7C55' : '#FFFFFF';
          const cap = pt.isPlayer ? '#1C1C1C' : pt.isAbovePlayer ? '#0E7C55' : '#1C1C1C';
          return (
            <g key={pt.index}>
              <rect x={bx} y={by} width={barW} height={bh} fill={fill} />
              <rect x={bx} y={by} width={barW} height={2} fill={cap} />
            </g>
          );
        })}
        {/* Pixel pin marker */}
        <rect x={Math.round(px - 1.5)} y={Math.max(8, py - 16)} width={3} height={14} fill="#1C1C1C" />
        <rect x={Math.round(px - 4)} y={Math.max(4, py - 20)} width={8} height={5} fill="#1C1C1C" />
      </g>
    </svg>
  );
};

interface ArchiveFolderPreview {
  caseNum: number;
  title: string;
  subtitle: string;
  reachText: string;
  layout: CaseGraphLayout;
  shiftIndex: number | null;
}

/**
 * Native `<dialog>` 8-Bit Case Archive Dossier Viewer (opens when tapping an unlocked Manila Folder).
 */
const CaseDossierModal: React.FC<{
  dossier: ArchiveFolderPreview | null;
  onClose: () => void;
  onInspectNode: (nodeIdx: number) => void;
  onReplayShift?: (shiftIdx: number) => void;
}> = ({ dossier, onClose, onInspectNode, onReplayShift }) => {
  const tx = useT();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dossier) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [dossier]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onCloseRef.current();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === 'undefined') return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let downOutside = false;
    const onDown = (e: PointerEvent) => {
      downOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (downOutside && isOutside(e) && dialog.open) {
        SoundFX.keyClick();
        dialog.close();
      }
      downOutside = false;
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const closedByProps = { closedby: 'any' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      {...closedByProps}
      aria-labelledby={titleId}
      className="sb-dialog m-auto p-0 bg-transparent border-0 text-[#1C1C1C] w-[min(780px,calc(100vw-28px))] max-h-[calc(100vh-44px)] overflow-visible"
    >
      {dossier && (
        <div className="console-panel animate-board-in p-3.5 sm:p-4 flex flex-col max-h-[calc(100vh-44px)]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b-2 border-[#C9C4B8] shrink-0">
            <div className="min-w-0">
              <div className="font-arcade text-[8px] text-[#1C1C1C]">{dossier.subtitle}</div>
              <h1
                id={titleId}
                className="font-arcade text-[10px] sm:text-xs text-[#1C1C1C] truncate mt-1 m-0"
              >
                {tx('CASE #{c}', { c: dossier.caseNum })} · {tx(dossier.title)}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {dossier.shiftIndex !== null && onReplayShift && (
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.keyClick();
                    const idx = dossier.shiftIndex;
                    onClose();
                    if (idx !== null) onReplayShift(idx);
                  }}
                  className="mech-key bg-[#1C1C1C] text-[#F7F6F1] px-3 py-1.5 font-arcade text-[8px]"
                >
                  {tx('▶ REPLAY SHIFT')}
                </button>
              )}

              <form method="dialog">
                <button
                  type="submit"
                  autoFocus
                  onClick={() => SoundFX.keyClick()}
                  aria-label={tx('Close case dossier dialog')}
                  className="mech-key bg-[#F8F7F4] text-[#1C1C1C] px-2.5 py-1.5 font-arcade text-[8px]"
                >
                  {tx('✕ CLOSE [ESC]')}
                </button>
              </form>
            </div>
          </div>

          <div className="overflow-y-auto overscroll-contain space-y-3 pr-0.5">
            <CaseBoardGraph
              layout={dossier.layout}
              mode="full"
              compact
              onInspectNode={onInspectNode}
            />
            <div className="crt-well p-3 border-l-4 border-l-[#0E7C55] font-pixel text-sm sm:text-base font-bold text-[#0E7C55]">
              ✓ {tx(dossier.reachText)}
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
};

export const OperatorIdCard: React.FC<OperatorIdCardProps> = ({
  profile,
  onSelectAvatar,
  onSelectCity,
  onSelectInk,
  onToggleBeat,
  onStartShift,
  onUpdateCallsign,
}) => {
  const tx = useT();
  const [foilVars, setFoilVars] = useState({ x: 0, y: 0, angle: 118 });
  const [editingCallsign, setEditingCallsign] = useState(false);
  const [draftCallsign, setDraftCallsign] = useState(profile.callsign);
  const [beatGuardHint, setBeatGuardHint] = useState(false);
  const [activeDossier, setActiveDossier] = useState<ArchiveFolderPreview | null>(null);
  const [inspectedNode, setInspectedNode] = useState<InspectableNode | null>(null);

  useEffect(() => {
    setDraftCallsign(profile.callsign);
  }, [profile.callsign]);

  const currentAvatar = AVATARS[profile.avatarIdx] ?? AVATARS[0];
  const currentCity = getCityInfo(profile.cityIdx);
  const rankInfo = useMemo(() => getOperatorRankInfo(profile.xp), [profile.xp]);

  // Pointer-reactive holographic foil sheen using switchboard.css --foil-x / --foil-y / --foil-angle
  const handlePassPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setFoilVars({
      x: Math.round(nx * 24),
      y: Math.round(ny * 16),
      angle: Math.round(118 + nx * 26),
    });
  }, []);

  const handlePassPointerLeave = useCallback(() => {
    setFoilVars({ x: 0, y: 0, angle: 118 });
  }, []);

  const handleBeatClick = useCallback(
    (beatId: BeatId) => {
      const isOn = profile.activeBeats.includes(beatId);
      if (isOn && profile.activeBeats.length <= 1) {
        SoundFX.keyClick();
        setBeatGuardHint(true);
        window.setTimeout(() => setBeatGuardHint(false), 1800);
        return;
      }
      SoundFX.switchFlip(!isOn);
      onToggleBeat(beatId);
    },
    [profile.activeBeats, onToggleBeat],
  );

  const handleCommitCallsign = useCallback(() => {
    const trimmed = draftCallsign.trim();
    if (trimmed && onUpdateCallsign) {
      onUpdateCallsign(trimmed.slice(0, 24));
    } else {
      setDraftCallsign(profile.callsign);
    }
    setEditingCallsign(false);
  }, [draftCallsign, onUpdateCallsign, profile.callsign]);

  const openArchiveDossier = useCallback(
    (caseNum: number) => {
      SoundFX.keyClick();
      if (caseNum === ARCHIVE_CASE_41.caseNum) {
        setActiveDossier({
          caseNum: ARCHIVE_CASE_41.caseNum,
          title: ARCHIVE_CASE_41.title,
          subtitle: tr('ARCHIVE CASE #41 · MAPPED'),
          reachText: ARCHIVE_CASE_41.reachText,
          layout: buildArchiveGraphLayout(ARCHIVE_CASE_41),
          shiftIndex: null,
        });
        return;
      }
      const shiftIdx = SHIFTS.findIndex((s) => s.caseNum === caseNum);
      const shift = SHIFTS[shiftIdx];
      const saved = profile.completedShifts[caseNum];
      if (!shift || !saved) return;
      setActiveDossier({
        caseNum,
        title: shift.title,
        subtitle: tr('CASE #{c} · RANK {r} ({s}% CLARITY)', { c: caseNum, r: saved.rank, s: saved.score }),
        reachText: shift.reachText,
        layout: buildShiftGraphLayout(shift, saved.results, shift.cards.length),
        shiftIndex: shiftIdx,
      });
    },
    [profile.completedShifts],
  );

  const handleInspectDossierNode = useCallback(
    (nodeIdx: number) => {
      if (!activeDossier) return;
      if (activeDossier.caseNum === ARCHIVE_CASE_41.caseNum) {
        const node = buildArchiveInspectableNode(ARCHIVE_CASE_41, nodeIdx);
        if (node) setInspectedNode(node);
        return;
      }
      const shift = SHIFTS.find((s) => s.caseNum === activeDossier.caseNum);
      const saved = profile.completedShifts[activeDossier.caseNum];
      if (!shift || !saved) return;
      const node = buildInspectableNode(shift, nodeIdx, saved.results);
      if (node) setInspectedNode(node);
    },
    [activeDossier, profile.completedShifts],
  );

  const caseFolders = useMemo(
    () => [
      {
        caseNum: ARCHIVE_CASE_41.caseNum,
        title: ARCHIVE_CASE_41.title,
        unlocked: true,
        rank: 'S' as const,
        score: 96,
        shiftIdx: -1,
        reachK: '14.8',
      },
      ...SHIFTS.map((s, idx) => {
        const saved = profile.completedShifts[s.caseNum];
        return {
          caseNum: s.caseNum,
          title: s.title,
          unlocked: Boolean(saved),
          rank: saved?.rank,
          score: saved?.score,
          shiftIdx: idx,
          reachK: s.reachNum.toFixed(1),
        };
      }),
    ],
    [profile.completedShifts],
  );

  const passStyle = {
    '--foil-x': `${foilVars.x}%`,
    '--foil-y': `${foilVars.y}%`,
    '--foil-angle': `${foilVars.angle}deg`,
  } as React.CSSProperties;

  return (
    <div className="space-y-4 pb-10 animate-board-in">
      {/* =====================================================================
          1. AUTHENTIC 8-BIT LAMINATED PRESS PASS (.press-pass)
          ===================================================================== */}
      <section className="relative pt-4">
        {/* Chunky Pixel Lanyard Punch Clip */}
        <div
          aria-hidden="true"
          className="mx-auto w-24 h-6 bg-[#FEFEFE] border-[3px] border-[#1C1C1C] rounded-t-md flex items-center justify-center relative z-10 -mb-2 shadow-[2px_2px_0_#1C1C1C]"
        >
          <div className="w-12 h-2 bg-[#E5E1D7] rounded-full" />
        </div>

        <div
          onPointerMove={handlePassPointerMove}
          onPointerLeave={handlePassPointerLeave}
          style={passStyle}
          className="press-pass p-4 sm:p-5"
        >
          {/* Press Pass Header Strip */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b-[3px] border-[#1C1C1C] pb-2.5 mb-4">
            <div className="flex items-center gap-2">
              <span className="bg-[#E1000F] text-[#F7F6F1] font-arcade text-[8px] px-2.5 py-1 rounded border-2 border-[#1C1C1C] shadow-[2px_2px_0_#1C1C1C]">
                {tx('PRESS')}
              </span>
              <span className="font-arcade text-[9px] sm:text-[10px] text-[#1C1C1C]">
                {tx('NARRO SIGNAL CORPS · FRANCE')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="bg-[#EEECE5] text-[#0E7C55] font-arcade text-[7px] px-2 py-1 rounded border border-[#1C1C1C]">
                {tx('OPERATOR')}
              </span>
              <span className="font-mono text-xs font-bold text-[#55534D]">
                {profile.badgeId}
              </span>
            </div>
          </div>

          <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start gap-5">
            {/* Clickable 8-Bit Pixel Avatar + 4-Sprite Pixel Picker */}
            <div className="flex flex-col items-center shrink-0">
              <button
                type="button"
                onClick={() => {
                  SoundFX.switchFlip(true);
                  onSelectAvatar((profile.avatarIdx + 1) % AVATARS.length);
                }}
                className="mech-key bg-[#EEECE5] p-2.5 w-28 h-28 flex items-center justify-center"
                title={tx('Tap to cycle 8-bit avatar look')}
                aria-label={tx('Current avatar: {a}. Click to cycle avatar.', { a: tx(currentAvatar.name) })}
              >
                <PixelAvatarSvg id={currentAvatar.id} className="w-full h-full" />
              </button>
              <span className="font-pixel text-xs font-bold text-[#55534D] mt-1.5">
                <PixelText text={currentAvatar.emoji} /> {tx(currentAvatar.name)} · {tx('Tap')}
              </span>

              {/* 4 Crisp 8-Bit Avatar Picker Keys */}
              <div
                className="mt-2.5 flex items-center gap-1.5"
                role="group"
                aria-label={tx('Choose 8-bit pixel avatar')}
              >
                {AVATARS.map((av) => {
                  const selected = av.index === profile.avatarIdx;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => {
                        SoundFX.switchFlip(true);
                        onSelectAvatar(av.index);
                      }}
                      title={tx(av.name)}
                      aria-label={tx('Select {a} avatar', { a: tx(av.name) })}
                      aria-pressed={selected}
                      className={`mech-key w-9 h-9 p-1 flex items-center justify-center ${
                        selected
                          ? 'bg-[#1C1C1C] ring-2 ring-[#1C1C1C]'
                          : 'bg-[#F0EEE8] opacity-80 hover:opacity-100'
                      }`}
                    >
                      <PixelAvatarSvg id={av.id} className="w-full h-full" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Operator Identity, Editable Callsign, Cities, XP & Signal Sharpness */}
            <div className="flex-1 w-full space-y-3.5 text-center md:text-left">
              <div className="flex flex-wrap items-start justify-center md:justify-between gap-2">
                <div>
                  <div className="font-pixel text-[11px] font-bold uppercase tracking-wider text-[#55534D]">
                    {tx('Operator Callsign & Rank')}
                  </div>

                  <div className="flex items-center justify-center md:justify-start gap-2 mt-0.5">
                    {editingCallsign && onUpdateCallsign ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCommitCallsign();
                        }}
                      >
                        <input
                          type="text"
                          value={draftCallsign}
                          onChange={(e) => setDraftCallsign(e.target.value)}
                          onBlur={handleCommitCallsign}
                          maxLength={24}
                          autoFocus
                          aria-label={tx('Edit operator callsign')}
                          className="font-pixel font-bold text-lg px-2 py-0.5 rounded bg-white border-2 border-[#1C1C1C] text-[#1C1C1C] w-48 focus:outline-none focus:ring-2 focus:ring-[#1C1C1C]"
                        />
                      </form>
                    ) : (
                      <>
                        <h2 className="font-pixel text-2xl font-bold text-[#1C1C1C] leading-none m-0">
                          {profile.callsign}
                        </h2>
                        {onUpdateCallsign && (
                          <button
                            type="button"
                            onClick={() => {
                              SoundFX.keyClick();
                              setEditingCallsign(true);
                            }}
                            aria-label={tx('Edit callsign')}
                            className="mech-key bg-[#ECE9E0] text-[#1C1C1C] px-2 py-0.5 font-arcade text-[7px]"
                          >
                            {tx('✎ EDIT')}
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  <div className="font-arcade text-xs sm:text-sm text-[#1C1C1C] mt-1.5">
                    {tx(rankInfo.title)}
                  </div>
                </div>

                {/* Live Station City Cycle Key */}
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.switchFlip(true);
                    onSelectCity((profile.cityIdx + 1) % CITIES.length);
                  }}
                  className="mech-key bg-[#1C1C1C] text-[#F7F6F1] px-3 py-1.5 font-arcade text-[9px]"
                  title={tx('Tap to cycle station city')}
                >
                  <PixelIcon g="📍" /> {currentCity.name.toUpperCase()}
                </button>
              </div>

              {/* 5 French City .mech-key Pills */}
              <div>
                <div className="font-pixel text-[11px] font-bold uppercase text-[#55534D] mb-1.5">
                  {tx('Station City (Cross-City Verification Pool)')}
                </div>
                <div
                  className="flex flex-wrap justify-center md:justify-start gap-1.5"
                  role="group"
                  aria-label={tx('Select French station city')}
                >
                  {CITIES.map((cityId, idx) => {
                    const info = CITY_COORDS[cityId];
                    const active = idx === profile.cityIdx;
                    return (
                      <button
                        key={cityId}
                        type="button"
                        onClick={() => {
                          SoundFX.switchFlip(true);
                          onSelectCity(idx);
                        }}
                        aria-pressed={active}
                        className={`mech-key px-2.5 py-1 font-arcade text-[7.5px] ${
                          active
                            ? 'bg-[#1C1C1C] text-[#F7F6F1]'
                            : 'bg-[#ECE9E0] text-[#1C1C1C]'
                        }`}
                      >
                        {info.name.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Chunky Pixel XP Bar */}
              <div>
                <div className="flex justify-between font-pixel text-xs font-bold text-[#55534D] mb-1">
                  <span>
                    XP {profile.xp} / {rankInfo.cap}
                  </span>
                  <span>{tx('Next:')} {tx(rankInfo.next)}</span>
                </div>
                <div className="w-full h-4 bg-[#E9E6DC] border-2 border-[#1C1C1C] rounded overflow-hidden shadow-[inset_0_2px_4px_rgba(28, 28, 28, 0.03)]">
                  <div
                    style={{ width: `${Math.min(100, Math.max(4, rankInfo.pct))}%` }}
                    className="h-full bg-[#1C1C1C] border-r-2 border-[#1C1C1C] transition-all duration-500"
                  />
                </div>
              </div>

              {/* Signal Sharpness Voltage Meter */}
              <div className="bg-[#EAE7E0] text-[#1C1C1C] rounded-lg p-3 border-[3px] border-[#1C1C1C] shadow-[3px_3px_0_rgba(28, 28, 28, 0.04)] flex flex-wrap items-center justify-between gap-3">
                <div className="text-left">
                  <div className="font-arcade text-[7px] text-[#55534D]">{tx('SIGNAL SHARPNESS')}</div>
                  <div className="font-arcade text-[8.5px] sm:text-[9px] text-[#0E7C55] mt-1">
                    <PixelIcon g="⚡" /><PixelIcon g="⚡" /><PixelIcon g="⚡" /><PixelIcon g="⚡" /><PixelIcon g="⚡" /> {tx('HIGH CLARITY')}
                  </div>
                </div>
                <div className="flex items-end gap-1.5 h-7" aria-label={tx('High signal clarity')}>
                  {[35, 50, 68, 84, 100].map((h, i) => (
                    <span
                      key={i}
                      style={{ height: `${h}%` }}
                      className={`w-2.5 border border-[#1C1C1C] ${
                        i >= 3
                          ? 'bg-[#1C1C1C] shadow-[0_0_6px_rgba(28, 28, 28, 0.12)]'
                          : 'bg-[#0E7C55] shadow-[0_0_6px_rgba(14, 124, 85, 0.17)]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. REAL-WORLD IMPACT TICKER + GREEN-PHOSPHOR CRT TELETYPE LOG
          ===================================================================== */}
      <section className="console-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="font-arcade text-[9px] sm:text-[10px] text-[#0E7C55]">
            {tx('★ IMPACT TICKER')}
          </span>
          <span className="font-pixel text-xs font-bold text-[#55534D]">{tx('Demo data')}</span>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mb-3.5">
          <div className="crt-well p-2.5 sm:p-3 text-center">
            <div className="font-arcade text-base sm:text-xl text-[#1C1C1C] tabular-nums">
              {profile.rumorsUnmasked}
            </div>
            <div className="font-pixel text-xs sm:text-sm font-bold text-[#1C1C1C] mt-1 leading-tight">
              {tx('Stories Mapped')}
            </div>
          </div>
          <div className="crt-well p-2.5 sm:p-3 text-center">
            <div className="font-arcade text-base sm:text-xl text-[#0E7C55] tabular-nums">
              {profile.peopleReachedK.toFixed(1)}k
            </div>
            <div className="font-pixel text-xs sm:text-sm font-bold text-[#1C1C1C] mt-1 leading-tight">
              {tx('Simulated Reach')}
            </div>
          </div>
          <div className="crt-well p-2.5 sm:p-3 text-center">
            <div className="font-arcade text-base sm:text-xl text-[#1C1C1C] tabular-nums">
              {profile.casesLive}
            </div>
            <div className="font-pixel text-xs sm:text-sm font-bold text-[#1C1C1C] mt-1 leading-tight">
              {tx('Cases Confirmed')}
            </div>
          </div>
        </div>

        {/* Green-Phosphor CRT Teletype Activity Log */}
        <div className="crt-well p-3 border-l-4 border-l-[#0E7C55]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="font-arcade text-[7px] text-[#0E7C55]">
              {tx('TELETYPE IMPACT LOG · CH-04')}
            </span>
            <span className="font-arcade text-[7px] text-[#0E7C55] animate-pulse">{tx('● LIVE')}</span>
          </div>
          <div
            className="space-y-1.5 font-mono text-xs text-[#0E7C55]"
            style={{ textShadow: '0 0 6px rgba(14, 124, 85, 0.09)' }}
          >
            {profile.teletype.slice(0, 4).map((line, i) => (
              <div key={i} className="leading-snug">
                <PixelText text={teletypeLine(line, tx)} />
                {i === 0 && (
                  <span className="inline-block ml-1 text-[#0E7C55] animate-pulse" aria-hidden="true">
                    ▌
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. 14-DAY PIXEL PUNCH-CARD & SEASON BELL CURVE
          ===================================================================== */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
        {/* 14-Day Pixel Shift Punch-Card */}
        <div className="md:col-span-7 console-panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="font-arcade text-[9px] text-[#1C1C1C]">
              {tx('14-DAY SHIFT PUNCH-CARD')}
            </span>
            <span className="font-arcade text-[8px] bg-[#1C1C1C] text-[#F7F6F1] border-2 border-[#1C1C1C] px-2 py-1 rounded shadow-[2px_2px_0_#1C1C1C]">
              <PixelIcon g="🔥" /> {tx('{n}-DAY STREAK', { n: profile.streakDays })}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 mb-3">
            {profile.punchDays.map((val, i) => {
              if (val === 'TODAY') {
                return (
                  <div
                    key={i}
                    className="h-10 rounded border-2 border-dashed border-[#1C1C1C] bg-[#1C1C1C] flex flex-col items-center justify-center animate-pulse"
                  >
                    <span className="font-arcade text-[6px] text-[#1C1C1C]">{tx('TODAY')}</span>
                  </div>
                );
              }
              const tone =
                val === 'S'
                  ? 'bg-[#0E7C55] text-[#F7F6F1]'
                  : val === 'A'
                    ? 'bg-[#1C1C1C] text-[#F7F6F1]'
                    : 'bg-[#1C1C1C] text-[#F7F6F1]';
              return (
                <div
                  key={i}
                  className={`h-10 rounded border-2 border-[#1C1C1C] ${tone} flex flex-col items-center justify-center shadow-[2px_2px_0_#1C1C1C]`}
                >
                  <span className="font-arcade text-[9px] leading-none">{val}</span>
                  <span className="font-pixel text-[10px] font-bold opacity-85 leading-none mt-0.5">
                    {tx('D{n}', { n: i + 1 })}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="crt-well px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-pixel text-xs sm:text-sm font-bold">
            <span className="text-[#1C1C1C]"><PixelIcon g="⚡" /> {tx('1 BACKUP FUSE READY')}</span>
            <span className="text-[#55534D]">{tx('Protects 1 missed day')}</span>
          </div>
        </div>

        {/* Season Bell Curve */}
        <div className="md:col-span-5 console-panel p-4 flex flex-col justify-between gap-2">
          <div>
            <div className="font-arcade text-[9px] text-[#1C1C1C] mb-1.5">{tx('SEASON BELL CURVE')}</div>
            <div className="font-arcade text-[10px] text-[#0E7C55]">
              {tx('AVG FINISH: TOP {p}%', { p: profile.avgTopPct })}
            </div>
          </div>
          <div className="crt-well p-2">
            <SeasonPixelBellCurve avgTopPct={profile.avgTopPct} />
          </div>
          <div className="font-pixel text-xs font-bold text-[#55534D] text-center">
            {tx('Your average against simulated players')}
          </div>
        </div>
      </section>

      {/* =====================================================================
          4. PHYSICAL SWITCHBOARD BEAT TOGGLES (ZERO POLITICAL PROFILING)
          ===================================================================== */}
      <section className="console-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-arcade text-[9px] sm:text-[10px] text-[#1C1C1C]">
              <PixelIcon g="🎛" /> {tx('YOUR DESK BEATS')}
            </span>
            <span className="crt-well px-2 py-1 font-arcade text-[7.5px] text-[#0E7C55]">
              {tx('{n} ACTIVE', { n: profile.activeBeats.length })}
            </span>
          </div>

          {/* Explicit Zero Political Profiling Pixel Badge */}
          <span className="font-arcade text-[7px] sm:text-[7.5px] bg-[#E3F1EA] text-[#0E7C55] border-2 border-[#0E7C55] px-2.5 py-1.5 rounded shadow-[2px_2px_0_#1C1C1C]">
            <PixelIcon g="🛡" /> {tx('ZERO POLITICAL PROFILING · EVERYDAY BEATS ONLY')}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-3">
          {BEATS.map((beat) => {
            const isOn = profile.activeBeats.includes(beat.id);
            return (
              <button
                key={beat.id}
                type="button"
                role="switch"
                aria-checked={isOn}
                onClick={() => handleBeatClick(beat.id)}
                className={`beat-toggle ${isOn ? 'on' : 'off'} p-3 text-left flex items-center justify-between gap-2`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={`w-2.5 h-2.5 border border-[#1C1C1C] shrink-0 ${
                        isOn
                          ? 'bg-[#0E7C55] shadow-[0_0_8px_#0E7C55]'
                          : 'bg-[#F8F7F4]'
                      }`}
                    />
                    <span
                      className={`font-pixel text-sm sm:text-[15px] font-bold truncate ${
                        isOn ? 'text-[#1C1C1C]' : 'text-[#55534D]'
                      }`}
                    >
                      <PixelText text={beat.icon} /> {tx(beat.label)}
                    </span>
                  </div>
                  <div className="font-pixel text-[11px] text-[#55534D] truncate mt-0.5 pl-4">
                    {tx(beat.description)}
                  </div>
                </div>

                <span
                  className={`font-arcade text-[7px] px-1.5 py-1 rounded border border-[#1C1C1C] shrink-0 ${
                    isOn
                      ? 'bg-[#0E7C55] text-[#F7F6F1]'
                      : 'bg-[#F8F7F4] text-[#6B6862]'
                  }`}
                >
                  {tx(isOn ? 'ON' : 'OFF')}
                </span>
              </button>
            );
          })}
        </div>

        {beatGuardHint && (
          <div role="status" className="font-arcade text-[8px] text-[#1C1C1C] mb-2">
            <PixelIcon g="⚠" /> {tx('KEEP AT LEAST 1 EVERYDAY BEAT ACTIVE!')}
          </div>
        )}

        <p className="crt-well px-3 py-2 font-pixel text-xs sm:text-sm font-semibold text-[#55534D] m-0">
          {tx('Your station city + everyday beats match each case to diverse local readers across France — zero political profiling, ever.')}
        </p>
      </section>

      {/* =====================================================================
          5. DESK INK ARSENAL, 5 UNLOCKABLE 8-BIT STAMPS & MANILA CASE FOLDERS
          ===================================================================== */}
      <section className="console-panel p-4 space-y-4">
        {/* Desk Ink Arsenal */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="font-arcade text-[9px] sm:text-[10px] text-[#1C1C1C]">
              <PixelIcon g="🖋" /> {tx('DESK INK ARSENAL (LIVE STAMP COLOR)')}
            </span>
            <span className="font-pixel text-xs font-bold text-[#55534D]">
              {tx('Tap an unlocked cartridge to equip')}
            </span>
          </div>

          <div className="crt-well p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {DESK_INKS.map((ink) => {
              const unlocked = profile.unlockedInks.includes(ink.id);
              const equipped = profile.inkId === ink.id;

              return (
                <button
                  key={ink.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    if (!unlocked) return;
                    SoundFX.stampThunk();
                    onSelectInk(ink.id);
                  }}
                  aria-pressed={equipped}
                  className={`mech-key p-3 text-left flex flex-col justify-between gap-2.5 ${
                    !unlocked
                      ? 'bg-[#EAE7E0] text-[#6B6862]'
                      : equipped
                        ? 'bg-[#FFFFFF] text-[#1C1C1C]'
                        : 'bg-[#F4F2EE] text-[#1C1C1C]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-4 h-4 border-2 border-[#1C1C1C] shrink-0"
                        style={{ backgroundColor: ink.color }}
                      />
                      <span className="font-pixel text-sm font-bold truncate">{tx(ink.name)}</span>
                    </span>
                    <span
                      className={`font-arcade text-[7px] shrink-0 ${
                        !unlocked
                          ? 'text-[#6B6862]'
                          : equipped
                            ? 'text-[#0E7C55]'
                            : 'text-[#1C1C1C]'
                      }`}
                    >
                      <PixelText text={!unlocked ? '🔒' : tx(equipped ? 'EQUIPPED' : 'USE')} />
                    </span>
                  </div>

                  {unlocked ? (
                    <div className="flex items-center justify-between gap-2">
                      {/* Live Rubber Stamp Preview */}
                      <span
                        className="inline-block font-arcade text-[7px] px-2 py-1 rounded border-[3px] -rotate-3"
                        style={{
                          color: ink.color,
                          borderColor: ink.color,
                          backgroundColor: equipped ? '#1C1C1C' : 'rgba(28, 28, 28, 0.10)',
                        }}
                      >
                        {tx('STAMPED')}
                      </span>
                      <span
                        className={`font-pixel text-xs font-bold ${
                          equipped ? 'text-[#55534D]' : 'text-[#55534D]'
                        }`}
                      >
                        {tx(ink.short)}
                      </span>
                    </div>
                  ) : (
                    <div className="font-pixel text-xs text-[#55534D] leading-snug">
                      <PixelIcon g="🔒" /> {tx(ink.unlockCondition)}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5 Unlockable 8-Bit Operator Stamps */}
        <div>
          <div className="font-arcade text-[8px] text-[#55534D] mb-2">
            {tx('UNLOCKABLE 8-BIT OPERATOR STAMPS')}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {UNLOCKABLE_STAMPS.map((st) => {
              const unlocked = profile.stamps[st.key];
              return (
                <div
                  key={st.key}
                  title={tx(st.description)}
                  className={`crt-well p-2.5 text-center border-2 ${
                    unlocked
                      ? 'border-[#1C1C1C] shadow-[0_0_12px_rgba(28, 28, 28, 0.03)]'
                      : 'border-[#C9C4B8] opacity-45'
                  }`}
                >
                  <div className="text-2xl leading-none mb-1.5" aria-hidden="true">
                    <PixelText text={unlocked ? st.icon : '🔒'} />
                  </div>
                  <div
                    className={`font-pixel text-xs font-bold leading-tight ${
                      unlocked ? 'text-[#1C1C1C]' : 'text-[#6B6862]'
                    }`}
                  >
                    {tx(st.name)}
                  </div>
                  <div className="font-pixel text-[11px] text-[#55534D] mt-1 leading-tight line-clamp-2">
                    {tx(st.description)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Iconic Manila Case Folders Drawer */}
        <div className="border-t-2 border-[#C9C4B8] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="font-arcade text-[9px] sm:text-[10px] text-[#1C1C1C]">
              <PixelIcon g="🗂" /> {tx('MAPPED CASE DRAWER')}
            </span>
            <span className="font-pixel text-xs font-bold text-[#55534D]">
              {tx('Tap a manila folder to inspect its 2D graph')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
            {caseFolders.map((folder) => {
              if (folder.unlocked) {
                return (
                  <div key={folder.caseNum} className="relative pt-[18px]">
                    {/* Authentic Manila Folder Top File Tab */}
                    <div
                      aria-hidden="true"
                      className="absolute top-0 left-2.5 px-2.5 py-1 leading-none bg-[#1C1C1C] border-t-[3px] border-x-[3px] border-[#1C1C1C] rounded-t font-arcade text-[7px] text-[#F7F6F1]"
                    >
                      {tx('FILE #{c}', { c: folder.caseNum })}
                    </div>
                    <div className="manila-folder p-3 flex flex-col justify-between gap-2.5 h-full">
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1.5">
                          <span className="font-arcade text-[8px] text-[#1C1C1C]">
                            {tx('CASE #{c}', { c: folder.caseNum })}
                          </span>
                          <span className="font-arcade text-[7.5px] bg-[#0E7C55] text-[#F7F6F1] border border-[#1C1C1C] px-1.5 py-0.5 rounded">
                            {tx('RANK {r}', { r: folder.rank ?? '' })}
                          </span>
                        </div>
                        <div className="font-pixel text-sm font-bold leading-snug text-[#1C1C1C]">
                          {tx(folder.title)}
                        </div>
                        <div className="font-pixel text-xs font-bold text-[#1C1C1C] mt-1">
                          {tx('~{k}k simulated readers', { k: folder.reachK })}
                          {folder.score !== undefined ? ` · ${folder.score}%` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 pt-2 border-t-2 border-dashed border-[#55534D]">
                        <button
                          type="button"
                          onClick={() => openArchiveDossier(folder.caseNum)}
                          className="mech-key flex-1 bg-[#1C1C1C] text-[#F7F6F1] py-1.5 px-2 font-arcade text-[7px]"
                        >
                          {tx('OPEN GRAPH ▶')}
                        </button>
                        {folder.shiftIdx >= 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              SoundFX.keyClick();
                              onStartShift(folder.shiftIdx);
                            }}
                            className="mech-key bg-[#1C1C1C] text-[#F7F6F1] py-1.5 px-2 font-arcade text-[7px]"
                            title={tx('Replay Case #{c} on Desk', { c: folder.caseNum })}
                          >
                            ↺
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={folder.caseNum} className="relative pt-[18px]">
                  {/* Locked Folder Top File Tab */}
                  <div
                    aria-hidden="true"
                    className="absolute top-0 left-2.5 px-2.5 py-1 leading-none bg-[#EEECE5] border-t-2 border-x-2 border-dashed border-[#9A968D] rounded-t font-arcade text-[7px] text-[#6B6862]"
                  >
                    {tx('FILE #{c}', { c: folder.caseNum })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.keyClick();
                      onStartShift(folder.shiftIdx);
                    }}
                    className="manila-folder locked-folder w-full h-full p-3 text-left flex flex-col justify-between gap-2.5 cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className="font-arcade text-[8px] text-[#55534D]">
                          {tx('CASE #{c}', { c: folder.caseNum })}
                        </span>
                        <span className="font-arcade text-[7px] text-[#1C1C1C]"><PixelIcon g="🔒" /> {tx('LOCKED')}</span>
                      </div>
                      <div className="font-pixel text-sm font-bold text-[#1C1C1C] leading-snug">
                        {tx(folder.title)}
                      </div>
                      <div className="font-pixel text-xs text-[#55534D] mt-1">
                        {tx('~{k}k simulated readers waiting', { k: folder.reachK })}
                      </div>
                    </div>

                    <div className="font-arcade text-[7.5px] text-[#1C1C1C] pt-2 border-t border-dashed border-[#9A968D]">
                      {tx('▶ PLAY ON DESK →')}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Native <dialog> Archive Case Dossier Graph Viewer + Evidence Slip Inspector */}
      <CaseDossierModal
        dossier={activeDossier}
        onClose={() => setActiveDossier(null)}
        onInspectNode={handleInspectDossierNode}
        onReplayShift={(idx) => onStartShift(idx)}
      />
      <NodeInspectModal node={inspectedNode} onClose={() => setInspectedNode(null)} />
    </div>
  );
};
