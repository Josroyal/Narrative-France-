import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACTION_META,
  bullseyeFor,
  normalizeWord,
  STAMP_ACTION_ORDER,
  tokenizePostText,
} from '../../switchboard/data';
import { SoundFX } from '../../switchboard/sfx';
import type {
  CardResult,
  CityId,
  DeskInk,
  ShiftCard,
  ShiftData,
  StampAction,
} from '../../switchboard/types';
import { PixelIcon, PixelText } from './PixelIcon';
import { PixelVigie, type VigieReaction } from './PixelVigie';
import { useLang, useT } from '../../i18n/i18n';

export interface SignalDeskProps {
  shift: ShiftData;
  card: ShiftCard;
  cardIndex: number;
  result: CardResult | undefined;
  deskInk: DeskInk;
  myCity: CityId;
  exitingMode: 'none' | 'toss' | 'shred';
  isWidescreen?: boolean;
  onCommitAction: (action: StampAction, highlightedWords: string[]) => void;
  onPinToCaseBoard: () => void;
  onStampImpact?: (inkColor: string, stampRect: DOMRect | null) => void;
  onHoverActionChange?: (action: StampAction | null) => void;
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

/** Authentic 8-Bit Pixel-Art Rubber Stamp Arm SVG (shape-rendering="crispEdges") */
function PixelStampArmSvg({ color }: { color: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 20"
      shapeRendering="crispEdges"
      className="w-full h-full drop-shadow-[3px_4px_0_rgba(28, 28, 28, 0.06)]"
    >
      <rect x="9" y="1" width="6" height="3" fill="#1C1C1C" />
      <rect x="8" y="3" width="8" height="3" fill="#1C1C1C" />
      <rect x="10" y="6" width="4" height="5" fill="#1C1C1C" />
      <rect x="4" y="11" width="16" height="3" fill="#FFFFFF" />
      <rect x="3" y="14" width="18" height="3" fill="#F7F6F3" />
      <rect x="4" y="17" width="16" height="2" fill={color} />
    </svg>
  );
}

/** 8-Bit Pixel-Art Emerald Shield SVG for CALLS_IT_OUT hover preview */
function PixelShieldSvg() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="w-6 h-6 drop-shadow-[0_0_6px_rgba(14, 124, 85, 0.21)]"
    >
      <rect x="3" y="1" width="10" height="2" fill="#0E7C55" />
      <rect x="2" y="3" width="12" height="5" fill="#0E7C55" />
      <rect x="3" y="8" width="10" height="3" fill="#0E7C55" />
      <rect x="5" y="11" width="6" height="2" fill="#E3F1EA" />
      <rect x="7" y="13" width="2" height="2" fill="#E3F1EA" />
      {/* Inner pixel highlight cross */}
      <rect x="7" y="4" width="2" height="6" fill="#0B6B48" />
      <rect x="5" y="6" width="6" height="2" fill="#0B6B48" />
    </svg>
  );
}

/** 8-Bit Pixel Crosshair Reticle SVG (◎) for Bull's-Eye matched words */
function PixelCrosshairSvg({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`w-4 h-4 inline-block shrink-0 ${className}`}
    >
      {/* Outer reticle ring */}
      <rect x="5" y="1" width="6" height="2" fill="#1C1C1C" />
      <rect x="5" y="13" width="6" height="2" fill="#1C1C1C" />
      <rect x="1" y="5" width="2" height="6" fill="#1C1C1C" />
      <rect x="13" y="5" width="2" height="6" fill="#1C1C1C" />
      <rect x="3" y="3" width="2" height="2" fill="#1C1C1C" />
      <rect x="11" y="3" width="2" height="2" fill="#1C1C1C" />
      <rect x="3" y="11" width="2" height="2" fill="#1C1C1C" />
      <rect x="11" y="11" width="2" height="2" fill="#1C1C1C" />
      {/* Crosshair ticks */}
      <rect x="7" y="0" width="2" height="4" fill="#E1000F" />
      <rect x="7" y="12" width="2" height="4" fill="#E1000F" />
      <rect x="0" y="7" width="4" height="2" fill="#E1000F" />
      <rect x="12" y="7" width="4" height="2" fill="#E1000F" />
      {/* Bull's-eye center dot */}
      <rect x="7" y="7" width="2" height="2" fill="#E1000F" />
    </svg>
  );
}

/** 8-Bit Pixel Jagged Tear Perforation along top edge of Paper Slip 2 on UNRELATED cut */
function PixelTearEdgeSvg() {
  const teeth = Array.from({ length: 32 }, (_, i) => i * 10);
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 9"
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      className="w-full h-full block"
    >
      {teeth.map((x, idx) => (
        <g key={x}>
          <rect x={x} y={idx % 2 === 0 ? 3 : 5} width="5" height="6" fill="#1C1C1C" />
          <rect x={x + 5} y={idx % 2 === 0 ? 5 : 2} width="5" height="7" fill="#1C1C1C" />
          <rect x={x} y={idx % 2 === 0 ? 2 : 4} width="5" height="1" fill="#E5E1D7" />
          <rect x={x + 5} y={idx % 2 === 0 ? 4 : 1} width="5" height="1" fill="#E5E1D7" />
        </g>
      ))}
    </svg>
  );
}

/** Sleek Mini 8-Bit Pixel Shredder Teeth Bar for UNRELATED Noise Cut */
function PixelShredderBar({ shredding }: { shredding: boolean }) {
  const tx = useT();
  const toothPositions = Array.from({ length: 24 }, (_, i) => i * 16);
  return (
    <div className="pixel-shredder-bar px-2.5 py-1.5" aria-hidden="true">
      <div className="shredder-mouth-slot rounded-sm mb-1 flex items-center">
        <svg
          viewBox="0 0 360 10"
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
          className={`w-[108%] h-full shrink-0 ${shredding ? 'shredder-teeth-running' : ''}`}
        >
          {toothPositions.map((x, idx) => (
            <g key={x}>
              <rect
                x={x}
                y={idx % 2 === 0 ? 0 : 2}
                width="8"
                height="6"
                fill={shredding ? '#1C1C1C' : '#6B6862'}
              />
              <rect x={x + 2} y={idx % 2 === 0 ? 1 : 3} width="4" height="2" fill="#1C1C1C" />
              <rect
                x={x + 8}
                y={idx % 2 === 0 ? 4 : 2}
                width="8"
                height="6"
                fill="#6B6862"
              />
            </g>
          ))}
        </svg>
      </div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${shredding
              ? 'bg-[#E1000F] shadow-[0_0_6px_#E1000F]'
              : 'bg-[#1C1C1C] shadow-[0_0_5px_#1C1C1C]'
              }`}
          />
          <span className="font-arcade text-[7px] text-[#55534D] tracking-wider">
            <PixelText text={tx(shredding ? 'SHREDDING NOISE...' : '✂ NOISE SHREDDER ARMED')} />
          </span>
        </div>
        <span className="font-arcade text-[6px] text-[#6B6862]">NARRO-CUT 8B</span>
      </div>
    </div>
  );
}

const ACTION_KEY_STYLES: Record<
  StampAction,
  { bg: string; fg: string; descColor: string }
> = {
  SAME_STORY: { bg: 'bg-[#1C1C1C]', fg: 'text-[#F7F6F1]', descColor: 'text-[#D9D6CE]' },
  TWISTED_IT: { bg: 'bg-[#E1000F]', fg: 'text-[#F7F6F1]', descColor: 'text-[#FCE4E5]' },
  CALLS_IT_OUT: { bg: 'bg-[#0E7C55]', fg: 'text-[#F7F6F1]', descColor: 'text-[#E3F1EA]' },
  UNRELATED: { bg: 'bg-[#D1CDC2]', fg: 'text-[#1C1C1C]', descColor: 'text-[#3A3935]' },
};

const PREVIEW_META: Record<
  StampAction,
  { color: string; textColor: string; pill: string }
> = {
  SAME_STORY: {
    color: '#1C1C1C',
    textColor: '#1C1C1C',
    pill: '↓ PREVIEW: SAME STORY — FAITHFUL RELAY',
  },
  TWISTED_IT: {
    color: '#E1000F',
    textColor: '#A8000B',
    pill: '↓ PREVIEW: TWISTED IT — CLAIM MUTATED',
  },
  CALLS_IT_OUT: {
    color: '#0E7C55',
    textColor: '#0E7C55',
    pill: '↓ PREVIEW: CALLS IT OUT — PUSHBACK',
  },
  UNRELATED: {
    color: '#55534D',
    textColor: '#1C1C1C',
    pill: '↓ PREVIEW: UNRELATED — SNIP NOISE',
  },
};

export function SignalDesk({
  shift,
  card,
  cardIndex,
  result,
  deskInk,
  myCity,
  exitingMode,
  isWidescreen = false,
  onCommitAction,
  onPinToCaseBoard,
  onStampImpact,
  onHoverActionChange,
}: SignalDeskProps) {
  const tx = useT();
  const { lang } = useLang();
  const reducedMotion = usePrefersReducedMotion();
  const [highlightMode, setHighlightMode] = useState(false);
  const [hoveredAction, setHoveredAction] = useState<StampAction | null>(null);
  const [selectedTokenIndices, setSelectedTokenIndices] = useState<number[]>([]);
  const [showStampMark, setShowStampMark] = useState(false);
  const [showStampArm, setShowStampArm] = useState(false);
  const [bullseyeFlash, setBullseyeFlash] = useState(false);

  const stampAnchorRef = useRef<HTMLDivElement | null>(null);
  const onStampImpactRef = useRef(onStampImpact);
  onStampImpactRef.current = onStampImpact;
  const onHoverActionChangeRef = useRef(onHoverActionChange);
  onHoverActionChangeRef.current = onHoverActionChange;

  // posts are shown (and their words picked) in the reader's language
  const postAText = tx(card.postA.text);
  const postBText = tx(card.postB.text);
  const bullseyeWords = useMemo(() => bullseyeFor(card), [card, lang]); // lang picks the list
  const tokens = useMemo(
    () => tokenizePostText(postBText, bullseyeWords),
    [postBText, bullseyeWords],
  );

  // Post 1 tokens + word sets for live visual diff during TWISTED_IT highlight mode
  const postATokens = useMemo(() => {
    return postAText
      .split(/\s+/)
      .filter(Boolean)
      .map((raw, index) => ({
        index,
        raw,
        normalized: normalizeWord(raw),
      }));
  }, [postAText]);

  const postANormalizedSet = useMemo(() => {
    return new Set(postATokens.map((t) => t.normalized).filter((w) => w.length > 0));
  }, [postATokens]);

  const postBNormalizedSet = useMemo(() => {
    return new Set(tokens.map((t) => t.normalized).filter((w) => w.length > 0));
  }, [tokens]);

  // Reset highlighter, hover preview & stamp state on card change
  useEffect(() => {
    setHighlightMode(false);
    setHoveredAction(null);
    setSelectedTokenIndices([]);
    setShowStampMark(false);
    setShowStampArm(false);
    setBullseyeFlash(false);
  }, [shift.caseNum, cardIndex]);

  // Trigger physical 2-stage 8-bit stamp arm slam + rubber stamp imprint + ink splatter impact
  useEffect(() => {
    if (!result) return;
    setHighlightMode(false);
    setHoveredAction(null);

    if (reducedMotion) {
      setShowStampArm(false);
      setShowStampMark(true);
      onStampImpactRef.current?.(
        deskInk.color,
        stampAnchorRef.current?.getBoundingClientRect() ?? null,
      );
      return;
    }

    setShowStampArm(true);
    const impactTimer = window.setTimeout(() => {
      setShowStampMark(true);
      onStampImpactRef.current?.(
        deskInk.color,
        stampAnchorRef.current?.getBoundingClientRect() ?? null,
      );
    }, 170);
    const armTimer = window.setTimeout(() => setShowStampArm(false), 520);

    let flashTimer: number | null = null;
    if (result.hitBullseye) {
      setBullseyeFlash(true);
      flashTimer = window.setTimeout(() => setBullseyeFlash(false), 680);
    }

    return () => {
      window.clearTimeout(impactTimer);
      window.clearTimeout(armTimer);
      if (flashTimer !== null) window.clearTimeout(flashTimer);
    };
  }, [result, deskInk.color, reducedMotion]);

  const selectedWords = useMemo(
    () => selectedTokenIndices.map((idx) => tokens[idx]?.raw).filter((w): w is string => Boolean(w)),
    [selectedTokenIndices, tokens],
  );

  // Normalized set of player-highlighted words once stamped (to keep red-pen marks + crosshair inline on Post 2)
  const stampedHighlightSet = useMemo(() => {
    if (!result || result.highlightedWords.length === 0) return new Set<string>();
    return new Set(result.highlightedWords.map(normalizeWord).filter(Boolean));
  }, [result]);

  const toggleToken = (tokenIdx: number) => {
    setSelectedTokenIndices((prev) => {
      if (prev.includes(tokenIdx)) {
        SoundFX.keyClick();
        return prev.filter((i) => i !== tokenIdx);
      }
      if (prev.length >= 3) {
        SoundFX.keyClick();
        return prev;
      }
      SoundFX.markerSwipe();
      return [...prev, tokenIdx];
    });
  };

  const handleActionPress = (action: StampAction) => {
    if (result) return;
    setHoveredAction(null);
    if (action === 'TWISTED_IT') {
      SoundFX.keyClick();
      setSelectedTokenIndices([]);
      setHighlightMode(true);
      return;
    }
    onCommitAction(action, []);
  };

  const handleLockHighlight = () => {
    if (result || selectedWords.length === 0) return;
    onCommitAction('TWISTED_IT', selectedWords);
  };

  // Keyboard shortcuts: 1-4 for stamp keys, Esc to back out of highlighter, Enter to lock/pin
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('dialog[open]')) return;

      if (e.key === 'Escape' && highlightMode && !result) {
        e.preventDefault();
        SoundFX.keyClick();
        setHighlightMode(false);
        setSelectedTokenIndices([]);
        return;
      }

      if (!result && !highlightMode) {
        if (e.key === '1') {
          e.preventDefault();
          handleActionPress('SAME_STORY');
        } else if (e.key === '2') {
          e.preventDefault();
          handleActionPress('TWISTED_IT');
        } else if (e.key === '3') {
          e.preventDefault();
          handleActionPress('CALLS_IT_OUT');
        } else if (e.key === '4') {
          e.preventDefault();
          handleActionPress('UNRELATED');
        }
        return;
      }

      if (e.key === 'Enter') {
        const isButtonFocused = target?.tagName === 'BUTTON';
        if (result && !isButtonFocused) {
          e.preventDefault();
          onPinToCaseBoard();
        } else if (highlightMode && !result && selectedWords.length > 0 && !isButtonFocused) {
          e.preventDefault();
          handleLockHighlight();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [highlightMode, result, selectedWords, onCommitAction, onPinToCaseBoard]);

  const sortedPulse = useMemo(() => {
    return (Object.entries(card.crowdPulse) as Array<[StampAction, number]>).sort(
      (a, b) => b[1] - a[1],
    );
  }, [card.crowdPulse]);

  const slipExitClass =
    exitingMode === 'shred'
      ? 'animate-shred-out'
      : exitingMode === 'toss'
        ? 'animate-toss-out'
        : '';

  const activeAction = result?.action ?? null;
  const previewAction = !result && !highlightMode ? hoveredAction : null;
  const resultMeta = activeAction ? ACTION_META[activeAction] : null;
  const previewMeta = previewAction ? PREVIEW_META[previewAction] : null;

  // Vigie sits on the wire and acts out what the player stamped (never whether it was "right")
  const [vigieIdle, setVigieIdle] = useState(0);
  useEffect(() => {
    if (result || highlightMode || hoveredAction) return;
    const id = window.setTimeout(() => setVigieIdle((n) => n + 1), 7000);
    return () => window.clearTimeout(id);
  }, [result, highlightMode, hoveredAction, cardIndex, vigieIdle]);
  useEffect(() => setVigieIdle(0), [cardIndex]);

  const STAMP_MOVE = { SAME_STORY: 'same', TWISTED_IT: 'twisted', CALLS_IT_OUT: 'calls', UNRELATED: 'unrelated' } as const;
  const STAMP_LINE = {
    SAME_STORY: 'Same story. Logged.',
    TWISTED_IT: 'Twisted. Your red pen shows what changed.',
    CALLS_IT_OUT: 'It pushes back on Post 1. Linked.',
    UNRELATED: 'Not the same story. Snip!',
  } as const;
  const PEEK_LINE = {
    SAME_STORY: 'Same story?',
    TWISTED_IT: 'Twisted?',
    CALLS_IT_OUT: 'Pushing back?',
    UNRELATED: 'Unrelated?',
  } as const;
  let vigieReaction: VigieReaction[];
  let vigieSay: string;
  if (result) {
    vigieReaction = [STAMP_MOVE[result.action]];
    vigieSay = tx(STAMP_LINE[result.action]);
    if (result.hitBullseye) vigieSay = tx('Bull’s-eye! Most players marked that word too.');
    if (result.blewFuse) {
      vigieReaction.push('shrug');
      vigieSay = tx('Most players saw it differently. Still one vote.');
    } else if (result.comboAfter >= 2) {
      vigieReaction.push('cheer');
      vigieSay = tx('Combo ×{c}! {s}', { c: result.comboAfter, s: vigieSay });
    }
  } else if (highlightMode) {
    vigieReaction = ['focus'];
    vigieSay = tx('Tap the words that changed.');
  } else if (hoveredAction) {
    vigieReaction = ['peek'];
    vigieSay = tx(PEEK_LINE[hoveredAction]);
  } else if (vigieIdle > 0) {
    vigieReaction = ['look'];
    vigieSay = tx(vigieIdle % 2 ? 'Take your time, operator.' : 'Read both posts, then pick a stamp.');
  } else {
    vigieReaction = ['wave'];
    vigieSay = tx(cardIndex === 0 ? 'Two posts just landed. What happened between them?' : 'Next pair coming in.');
  }

  const isFinalLink = cardIndex >= shift.cards.length - 1;
  const liftedLiveAction: StampAction | null = result
    ? null
    : highlightMode
      ? 'TWISTED_IT'
      : previewAction;

  useEffect(() => {
    onHoverActionChangeRef.current?.(liftedLiveAction);
  }, [liftedLiveAction]);

  useEffect(() => {
    return () => {
      onHoverActionChangeRef.current?.(null);
    };
  }, []);

  const isCut = activeAction === 'UNRELATED';
  const isTwist = activeAction === 'TWISTED_IT';
  const isSame = activeAction === 'SAME_STORY';
  const isShield = activeAction === 'CALLS_IT_OUT';

  const wireColor = resultMeta
    ? isSame
      ? '#1C1C1C'
      : resultMeta.color
    : highlightMode
      ? '#E1000F'
      : previewMeta
        ? previewMeta.color
        : '#1C1C1C';

  // the wire pill is Vigie talking (vigieSay, above); the stamp icon leads it once a stamp lands
  const wirePillIcon = resultMeta ? `${resultMeta.emoji} ` : highlightMode ? '🖍️ ' : ''

  const wirePillTextColor = resultMeta
    ? wireColor
    : highlightMode
      ? '#A8000B'
      : previewMeta
        ? previewMeta.textColor
        : wireColor;

  const post2PreviewClass =
    previewAction === 'TWISTED_IT'
      ? 'preview-twist-tremor'
      : previewAction === 'UNRELATED'
        ? 'preview-unrelated-tilt'
        : '';

  return (
    <div
      className={`console-panel p-3.5 sm:p-4 flex-1 flex flex-col gap-3 min-h-0 ${bullseyeFlash ? 'sb-bullseye-flash' : ''
        }`}
    >
      {/* UPPER BAY: Teleprinter Paper Feed + Post 1 → Live Signal Wire → Post 2 */}
      <div className="flex-1 flex flex-col min-h-0">
        {/* Teleprinter Header + Metallic Slot (directly feeding Paper Slip 1 with zero gap) */}
        <div className="shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <span className="font-arcade text-[9px] sm:text-[10px] text-[#1C1C1C]">
              {tx('LINK {n} OF {t} · CASE #{c}', { n: cardIndex + 1, t: shift.cards.length, c: shift.caseNum })}
            </span>
            <span className="font-pixel text-xs sm:text-sm text-[#55534D] font-semibold">
              {tx(highlightMode
                ? 'Tap 1–3 twisted words in Post 2 · Esc to cancel'
                : result
                  ? isWidescreen
                    ? isFinalLink
                      ? 'Pinned live → Press Enter for shift debrief'
                      : 'Pinned live → Press Enter for next link'
                    : 'Stamp logged · Press Enter to pin'
                  : 'Hover or press 1–4 to preview & stamp')}
            </span>
          </div>
          <div
            className="printer-slot printer-slot-compact mb-2 flex items-center justify-end pr-2.5"
            title={tx('Teleprinter Paper Feed')}
            aria-hidden="true"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${result
                ? 'bg-[#0E7C55] shadow-[0_0_6px_#0E7C55]'
                : previewAction
                  ? 'bg-[#1C1C1C] shadow-[0_0_6px_#1C1C1C]'
                  : 'bg-[#1C1C1C] shadow-[0_0_6px_#CFCAC0]'
                }`}
            />
          </div>
        </div>

        {/* ICONIC VERTICAL TELEPRINTER → POST 1 → LIVE WIRE → POST 2 FLOW */}
        <div
          key={`${shift.caseNum}-${cardIndex}`}
          className="flex-1 flex flex-col min-h-0"
        >
          {/* PAPER CLIPPING 1 (EARLIER POST — emerges straight from teleprinter slot) */}
          <section
            aria-label={tx('Post 1, earlier post')}
            className={`paper-slip p-3.5 sm:p-4 flex-1 flex flex-col justify-center min-h-[112px] ${slipExitClass || 'animate-teleprinter-in'
              }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2 border-b-2 border-dashed border-[#E9E6DC] pb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-arcade text-[7px] sm:text-[8px] uppercase bg-[#1C1C1C] text-[#F7F6F1] px-2 py-0.5 rounded border border-[#1C1C1C] shrink-0">
                  {tx('1 · EARLIER POST')}
                </span>
                <span className="text-sm sm:text-base leading-none shrink-0" aria-hidden="true">
                  <PixelText text={card.postA.icon} />
                </span>
                <span className="font-pixel text-sm sm:text-base font-bold text-[#1C1C1C] truncate">
                  {tx(card.postA.source)}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {highlightMode && (
                  <span className="font-arcade text-[6px] sm:text-[7px] bg-[#EFEBE0] text-[#1C1C1C] px-1.5 py-0.5 rounded border border-[#1C1C1C]">
                    {tx('DIFF ACTIVE')}
                  </span>
                )}
                <time className="font-pixel text-xs sm:text-sm font-bold text-[#6B6862]">
                  {card.postA.time}
                </time>
              </div>
            </div>
            <p className="font-pixel text-[16.5px] sm:text-[18px] text-[#1C1C1C] font-medium leading-[1.45]">
              {highlightMode
                ? postATokens.map((tok, i) => {
                  const isShared =
                    tok.normalized.length > 0 && postBNormalizedSet.has(tok.normalized);
                  const cls = isShared ? 'diff-word-shared' : 'diff-word-divergent';
                  return (
                    <Fragment key={tok.index}>
                      <span className={cls}>{tok.raw}</span>
                      {i < postATokens.length - 1 ? ' ' : ''}
                    </Fragment>
                  );
                })
                : postAText}
            </p>
          </section>

          {/* LIVE ANIMATED VERTICAL SIGNAL WIRE (1:1 64px height so wire + previews breathe cleanly above & below pill) */}
          <div
            className={`relative h-16 shrink-0 flex items-center justify-center ${exitingMode !== 'none' ? 'wire-fading' : ''
              }`}
          >
            {/* Full-width horizontal dashed scissor cut-line (- - - ✂ - - -) on UNRELATED preview */}
            {previewAction === 'UNRELATED' && (
              <div
                aria-hidden="true"
                className="absolute inset-x-3 top-1/2 -translate-y-1/2 flex items-center pointer-events-none z-0"
              >
                <span className="text-sm text-[#1C1C1C] mr-1.5 select-none"><PixelIcon g="✂" /></span>
                <div className="flex-1 border-t-2 border-dashed border-[#9A968D]/90" />
                <span className="text-sm text-[#1C1C1C] ml-1.5 select-none"><PixelIcon g="✂" /></span>
              </div>
            )}

            {/* Crisp 1:1 pixel-ratio centered vertical wire SVG */}
            <svg
              aria-hidden="true"
              className="w-40 h-16 overflow-visible shrink-0"
              viewBox="0 0 160 64"
              shapeRendering="crispEdges"
            >
              {isCut ? (
                <>
                  {/* Upper frayed wire shaft + dangling strands */}
                  <line x1="80" y1="0" x2="80" y2="17" stroke="#55534D" strokeWidth="5" />
                  <polyline
                    points="78,16 71,22"
                    fill="none"
                    stroke="#1C1C1C"
                    strokeWidth="2"
                  />
                  <polyline
                    points="80,16 80,23"
                    fill="none"
                    stroke="#55534D"
                    strokeWidth="2"
                  />
                  <polyline
                    points="82,16 89,21"
                    fill="none"
                    stroke="#1C1C1C"
                    strokeWidth="2"
                  />

                  {/* Live blinking crisp square pixel sparks in the cut gap */}
                  <rect x="65" y="21" width="4" height="4" fill="#1C1C1C" className="cut-spark-pixel" />
                  <rect x="91" y="23" width="3" height="3" fill="#1C1C1C" className="cut-spark-pixel-alt" />
                  <rect x="68" y="39" width="3" height="3" fill="#1C1C1C" className="cut-spark-pixel-alt" />
                  <rect x="89" y="38" width="4" height="4" fill="#1C1C1C" className="cut-spark-pixel" />
                </>
              ) : isTwist || previewAction === 'TWISTED_IT' ? (
                <polyline
                  points="80,0 69,11 91,22 69,33 91,44 69,55 80,64"
                  fill="none"
                  stroke="#E1000F"
                  strokeWidth="5"
                  strokeLinejoin="miter"
                  className={previewAction === 'TWISTED_IT' ? 'wire-zigzag-jitter' : undefined}
                />
              ) : previewAction === 'SAME_STORY' ? (
                <>
                  <line
                    x1="80"
                    y1="0"
                    x2="80"
                    y2="64"
                    stroke="#1C1C1C"
                    strokeWidth="6"
                    strokeOpacity="0.45"
                  />
                  <line x1="80" y1="0" x2="80" y2="64" stroke="#1C1C1C" strokeWidth="3" />
                  {/* Smooth glowing 8-bit square pixel data packets streaming straight down */}
                  <g className="wire-packet">
                    <rect x="75" y="0" width="10" height="6" fill="#1C1C1C" />
                    <rect x="77" y="1" width="6" height="4" fill="#1C1C1C" />
                  </g>
                  <g className="wire-packet-2">
                    <rect x="75" y="0" width="10" height="6" fill="#1C1C1C" />
                    <rect x="77" y="1" width="6" height="4" fill="#1C1C1C" />
                  </g>
                  <g className="wire-packet-3">
                    <rect x="75" y="0" width="10" height="6" fill="#1C1C1C" />
                    <rect x="77" y="1" width="6" height="4" fill="#1C1C1C" />
                  </g>
                </>
              ) : previewAction === 'CALLS_IT_OUT' ? (
                <>
                  {/* Upper incoming signal deflected at midpoint */}
                  <line
                    x1="80"
                    y1="0"
                    x2="80"
                    y2="24"
                    stroke="#1C1C1C"
                    strokeWidth="4"
                    strokeDasharray="5 4"
                  />
                  {/* Lower emerald pushback wire */}
                  <line x1="80" y1="24" x2="80" y2="64" stroke="#0E7C55" strokeWidth="5" />
                  {/* Upward pushback chevron */}
                  <polyline
                    points="72,26 80,18 88,26"
                    fill="none"
                    stroke="#0E7C55"
                    strokeWidth="3"
                  />
                </>
              ) : previewAction === 'UNRELATED' ? (
                <line
                  x1="80"
                  y1="0"
                  x2="80"
                  y2="64"
                  stroke="#6B6862"
                  strokeWidth="4"
                  strokeDasharray="6 5"
                />
              ) : (
                <line
                  x1="80"
                  y1="0"
                  x2="80"
                  y2="64"
                  stroke={wireColor}
                  strokeWidth="5"
                  className={!activeAction ? 'wire-dashed' : undefined}
                />
              )}
            </svg>

            {/* Emerald 8-Bit Ghost-Locked Shield pushing upward on CALLS_IT_OUT hover preview */}
            {previewAction === 'CALLS_IT_OUT' && (
              <div
                aria-hidden="true"
                className="wire-preview-shield absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none"
              >
                <PixelShieldSvg />
              </div>
            )}

            {/* Vigie, the desk buddy, perched on the wire */}
            <div className="absolute left-1 sm:left-2 bottom-0.5 z-20 pointer-events-none">
              <PixelVigie reaction={vigieReaction} nonce={`${cardIndex}.${vigieIdle}`} size={56} />
            </div>

            {/* Center Signal Pill */}
            <div
              className="vigie-pill absolute left-[78px] sm:left-[92px] bg-[#FFFFFF] border-2 px-3 py-1 rounded-md shadow-[3px_3px_0_#1C1C1C] transition-colors z-10 max-w-[calc(100%-100px)]"
              style={{ borderColor: wireColor }}
            >
              <span
                className="block font-pixel text-xs sm:text-sm font-bold leading-snug"
                style={{ color: wirePillTextColor }}
              >
                <PixelText text={`${wirePillIcon}${vigieSay}`} />
              </span>
            </div>

            {/* 8-Bit Kinetic Wire FX Sprites (post-stamp burst) */}
            <div
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center pointer-events-none z-20"
            >
              {isCut && <span className="text-3xl animate-scissors-cut"><PixelIcon g="✂" /></span>}
              {isSame && <span className="text-3xl animate-spark-down"><PixelIcon g="⚡" /></span>}
              {isShield && <span className="text-3xl animate-shield-bounce"><PixelIcon g="🛡" /></span>}
              {isTwist && <span className="text-3xl animate-twist-wave"><PixelIcon g="🖍" /></span>}
            </div>
          </div>

          {/* PAPER CLIPPING 2 (LATER POST) + OPTIONAL PIXEL SHREDDER ZONE */}
          <div className="flex-1 flex flex-col min-h-0">
            <div
              className={`flex-1 flex flex-col min-h-0 ${exitingMode === 'shred' ? 'overflow-hidden pt-1.5' : isCut ? 'pt-1.5' : ''
                }`}
            >
              <div className={`flex-1 flex flex-col min-h-0 ${slipExitClass || 'animate-teleprinter-in-delayed'}`}>
                <section
                  aria-label={tx('Post 2, later post')}
                  className={`paper-slip p-3.5 sm:p-4 flex-1 flex flex-col justify-center min-h-[112px] ${isCut && exitingMode !== 'shred' ? 'snipped-away' : ''
                    } ${exitingMode !== 'none' ? '!transition-none' : ''} ${post2PreviewClass} ${highlightMode ? 'markup-active' : ''
                    }`}
                >
                  {/* Jagged pixel tear-perforation along top edge on UNRELATED noise cut */}
                  {isCut && (
                    <div className="paper-tear-edge" aria-hidden="true">
                      <PixelTearEdgeSvg />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 mb-1.5 border-b-2 border-dashed border-[#E9E6DC] pb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-arcade text-[7px] sm:text-[8px] uppercase px-2 py-1 rounded border border-[#1C1C1C] shrink-0 ${highlightMode ? 'bg-[#E1000F] text-[#F7F6F1]' : 'bg-[#FFFFFF] text-[#1C1C1C]'
                          }`}
                      >
                        {tx(highlightMode ? '2 · RED-PEN MARK' : '2 · LATER POST')}
                      </span>
                      <span className="text-base leading-none shrink-0" aria-hidden="true">
                        <PixelText text={card.postB.icon} />
                      </span>
                      <span className="font-pixel text-sm sm:text-base font-bold text-[#1C1C1C] truncate">
                        {tx(card.postB.source)}
                      </span>
                    </div>
                    <time className="font-pixel text-sm font-bold text-[#6B6862] shrink-0">
                      {card.postB.time}
                    </time>
                  </div>

                  {/* INLINE POST 2 PARAGRAPH: interactive red-pen words in highlightMode, or annotated post-stamp text */}
                  {highlightMode ? (
                    <>
                      <div
                        role="group"
                        aria-label={tx('Tap 1 to 3 twisted words directly in Post 2')}
                        className="font-pixel text-[17px] sm:text-[19px] text-[#1C1C1C] font-medium leading-[1.6] pr-2"
                      >
                        {tokens.map((tok, i) => {
                          const isSelected = selectedTokenIndices.includes(tok.index);
                          const isDivergent =
                            tok.normalized.length > 0 && !postANormalizedSet.has(tok.normalized);
                          return (
                            <Fragment key={tok.index}>
                              <button
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => toggleToken(tok.index)}
                                className={`inline-paper-word ${isSelected ? 'marked' : isDivergent ? 'divergent-hint' : ''
                                  }`}
                              >
                                {tok.raw}
                              </button>
                              {i < tokens.length - 1 ? ' ' : ''}
                            </Fragment>
                          );
                        })}
                      </div>

                      {/* Compact Counter + Back / Lock Stamp Bar */}
                      <div className="mt-3 pt-2.5 border-t-2 border-dashed border-[#E1000F]/60 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              SoundFX.keyClick();
                              setHighlightMode(false);
                              setSelectedTokenIndices([]);
                            }}
                            className="mech-key bg-[#2F2F2F] text-[#F7F6F1] font-pixel font-bold text-xs sm:text-sm px-3 py-1.5"
                          >
                            {tx('← BACK [ESC]')}
                          </button>
                          <span className="font-arcade text-[9px] bg-[#FCE4E5] text-[#E1000F] px-2 py-1 rounded border border-[#E1000F]">
                            {tx('{n} / 3 MARKED', { n: selectedTokenIndices.length })}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={selectedTokenIndices.length === 0}
                          onClick={handleLockHighlight}
                          className="mech-key bg-[#E1000F] text-[#F7F6F1] font-arcade text-[10px] px-4 py-2"
                        >
                          {tx('LOCK STAMP ▶')}
                        </button>
                      </div>
                    </>
                  ) : result && stampedHighlightSet.size > 0 ? (
                    <p className="font-pixel text-[17px] sm:text-[19px] text-[#1C1C1C] font-medium leading-[1.55] pr-4">
                      {tokens.map((tok, i) => {
                        const wasMarked =
                          tok.normalized.length > 0 && stampedHighlightSet.has(tok.normalized);
                        const isBullseyeWordHit = Boolean(
                          result.hitBullseye && wasMarked && tok.isBullseye,
                        );
                        if (!wasMarked) {
                          return (
                            <Fragment key={tok.index}>
                              {tok.raw}
                              {i < tokens.length - 1 ? ' ' : ''}
                            </Fragment>
                          );
                        }
                        return (
                          <Fragment key={tok.index}>
                            <span
                              className={`paper-marked-word ${isBullseyeWordHit ? 'bullseye-hit' : ''
                                }`}
                            >
                              {isBullseyeWordHit && (
                                <PixelCrosshairSvg className="bullseye-crosshair" />
                              )}
                              <span>{tok.raw}</span>
                            </span>
                            {i < tokens.length - 1 ? ' ' : ''}
                          </Fragment>
                        );
                      })}
                    </p>
                  ) : (
                    <p className="font-pixel text-[17px] sm:text-[19px] text-[#1C1C1C] font-medium leading-[1.45] pr-4">
                      {postBText}
                    </p>
                  )}

                  {/* Invisible stamp impact anchor for #fx-canvas ink droplet splatter */}
                  <div
                    ref={stampAnchorRef}
                    aria-hidden="true"
                    className="sb-stamp-anchor absolute right-14 bottom-6 w-2 h-2 pointer-events-none"
                  />

                  {/* Physical 2-Stage 8-Bit Rubber Stamp Arm Slamming Down */}
                  {showStampArm && (
                    <div className="stamp-arm-overlay" aria-hidden="true">
                      <PixelStampArmSvg color={deskInk.color} />
                    </div>
                  )}

                  {/* Chunky Inked Rubber Stamp (stays visibly stuck on Paper Slip 2 through toss/shred!) */}
                  {showStampMark && resultMeta && (
                    <div className="rubber-stamp" style={{ color: deskInk.color }}>
                      {tx(resultMeta.stamp)}
                    </div>
                  )}
                </section>
              </div>
            </div>

            {/* Sleek Mini 8-Bit Pixel Shredder Teeth Bar at bottom of slip zone on UNRELATED */}
            {isCut && (
              <div className="relative z-20 mt-1 shrink-0">
                <PixelShredderBar shredding={exitingMode === 'shred'} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* LOWER BAY: RECESSED STEEL SWITCHBOARD KEYPAD TRAY (pre-stamp) OR IN-PLACE FEEDBACK DRAWER (post-stamp) */}
      <div className="shrink-0">
    {/* 4 CHUNKY 3D MECHANICAL ACTION KEYCAPS INSIDE RECESSED KEYPAD TRAY (ZERO True/False Buttons) */}
    {!result && !highlightMode && (
      <section
        aria-label={tx('Relationship stamp actions')}
        className="crt-well p-3 border-2 border-[#C9C4B8]"
      >
        <div className="flex items-center justify-between gap-2 mb-2 px-0.5">
          <span className="font-arcade text-[7.5px] text-[#1C1C1C] tracking-wider">
            {tx('STAMP CONSOLE · CHOOSE RELATIONSHIP')}
          </span>
          <span className="font-arcade text-[7px] text-[#6B6862]">
            {tx('NO TRUE / FALSE')}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {STAMP_ACTION_ORDER.map((actionKey) => {
            const meta = ACTION_META[actionKey];
            const style = ACTION_KEY_STYLES[actionKey];
            const isPreviewing = previewAction === actionKey;
            return (
              <button
                key={actionKey}
                type="button"
                onClick={() => handleActionPress(actionKey)}
                onMouseEnter={() => setHoveredAction(actionKey)}
                onMouseLeave={() =>
                  setHoveredAction((cur) => (cur === actionKey ? null : cur))
                }
                onFocus={() => setHoveredAction(actionKey)}
                onBlur={() =>
                  setHoveredAction((cur) => (cur === actionKey ? null : cur))
                }
                className={`mech-key ${style.bg} ${style.fg} px-3.5 py-3 text-left flex items-center gap-3 ${isPreviewing ? 'ring-2 ring-[#1C1C1C]/80' : ''
                  }`}
              >
                <span className="text-xl xl:text-2xl shrink-0" aria-hidden="true">
                  <PixelText text={meta.emoji} mono />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-arcade text-[9.5px] xl:text-[10.5px] leading-snug uppercase">
                      {tx(meta.shortLabel)}
                    </span>
                    <kbd className="pixel-kbd shrink-0">{meta.shortcutKey}</kbd>
                  </div>
                  <div
                    className={`font-pixel text-xs xl:text-[13px] ${style.descColor} leading-tight mt-0.5`}
                  >
                    {tx(meta.description)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    )}

    {/* IN-PLACE FEEDBACK DRAWER */}
    {result && (
      <section
        aria-label={tx('Stamp verification feedback')}
        className={`crt-well p-3 border-2 border-[#C9C4B8] animate-teleprinter-in ${
          bullseyeFlash ? 'border-[#1C1C1C]' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="font-arcade text-[10px] sm:text-xs"
                  style={{ color: result.isMatch ? '#0E7C55' : '#E1000F' }}
                >
                  {result.isMatch
                    ? tx('+{g}% CLARITY', { g: result.clarityGain })
                    : tx('+{g}% · OUT OF SYNC', { g: result.clarityGain })}
                </span>
                <span className="font-arcade text-[9px] bg-[#1C1C1C] text-[#F7F6F1] px-2 py-1 rounded border border-[#1C1C1C]">
                  {tx('x{c} COMBO', { c: result.comboAfter })}
                </span>
              </div>

              {result.hitBullseye && (
                <span className="inline-flex items-center gap-1.5 font-arcade text-[9px] bg-[#1C1C1C] text-[#F7F6F1] px-2.5 py-1 rounded border-2 border-[#1C1C1C] shadow-[2px_2px_0_#1C1C1C]">
                  <PixelCrosshairSvg className="bullseye-crosshair" />
                  <span>{tx('+5% BULL’S-EYE!')}</span>
                </span>
              )}
            </div>

            {result.blewFuse && (
              <div
                role="alert"
                className="mb-2.5 p-2.5 rounded bg-[#FCE4E5] border-2 border-[#E1000F] font-pixel text-sm text-[#A8000B]"
              >
                <PixelIcon g="⚡" /> <strong>{tx('OUT OF STEP · -1 FUSE')}</strong> — {tx('Most simulated players stamped this link')}{' '}
                <strong className="text-[#1C1C1C]">{tx(ACTION_META[card.idealAction].shortLabel)}</strong>.{' '}
                {tx('Your stamp still counts as one vote; combo reset.')}
              </div>
            )}

            {bullseyeWords.length > 0 && (
              <div className="mb-2.5 crt-well p-2.5 border-l-4 border-l-[#E1000F]">
                <div className="font-pixel text-xs sm:text-sm font-bold text-[#A8000B] mb-1.5">
                  <PixelIcon g="🖍" /> {tx('Words most players marked as twisted (simulated):')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {bullseyeWords.map((word) => {
                    const cleanWord = normalizeWord(word);
                    const playerHit = result.highlightedWords.some(
                      (hw) => normalizeWord(hw) === cleanWord,
                    );
                    return (
                      <span
                        key={word}
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs sm:text-sm font-pixel font-bold border-2 border-[#1C1C1C] ${playerHit
                          ? 'bg-[#E1000F] text-[#F7F6F1] shadow-[2px_2px_0_#1C1C1C]'
                          : 'bg-[#FCE4E5] text-[#1C1C1C]'
                          }`}
                      >
                        {playerHit && <PixelCrosshairSvg className="bullseye-crosshair" />}
                        <span>
                          &ldquo;{word}&rdquo;{playerHit ? ' ✓' : ''}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mb-3.5">
              {/* Crowd Pulse */}
              <div className="crt-well p-3">
                <div className="font-arcade text-[8px] uppercase tracking-wider text-[#55534D] mb-2">
                  {tx('CROWD PULSE')}
                </div>
                <div className="space-y-1.5">
                  {sortedPulse.map(([actionKey, pct]) => {
                    const m = ACTION_META[actionKey];
                    const isMine = actionKey === result.action;
                    const barColor = actionKey === 'SAME_STORY' ? '#1C1C1C' : m.color;
                    return (
                      <div key={actionKey}>
                        <div className="flex justify-between font-pixel text-xs sm:text-sm font-bold mb-0.5">
                          <span className={isMine ? 'text-[#1C1C1C]' : 'text-[#55534D]'}>
                            <PixelText text={m.emoji} /> {tx(m.shortLabel)}
                            {isMine ? tx(' (YOU)') : ''}
                          </span>
                          <span className={isMine ? 'text-[#1C1C1C]' : 'text-[#55534D]'}>
                            {pct}%
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-[#EFEDE7] border border-[#1C1C1C] rounded-sm overflow-hidden">
                          <div
                            style={{ width: `${pct}%`, backgroundColor: barColor }}
                            className="h-full transition-[width] duration-500"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>

            <button
              type="button"
              onClick={onPinToCaseBoard}
              disabled={exitingMode !== 'none'}
              className="mech-key pulse-amber bg-[#0E7C55] text-[#F7F6F1] font-arcade text-[9.5px] sm:text-[11px] w-full py-2.5 sm:py-3 flex items-center justify-center gap-2"
            >
              <span>
                {isWidescreen
                  ? isFinalLink
                    ? tx('FINISH SHIFT · VIEW DEBRIEF ▶')
                    : tx('NEXT LINK ({n} OF {t}) ▶', { n: cardIndex + 2, t: shift.cards.length })
                  : tx('PIN TO CASE BOARD ▶')}
              </span>
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
