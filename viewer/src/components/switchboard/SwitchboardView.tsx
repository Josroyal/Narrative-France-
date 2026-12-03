import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACTION_META,
  applyCompletedShiftToProfile,
  buildInspectableNode,
  buildShiftGraphLayout,
  evaluateCardAction,
  getCityInfo,
  getDeskInk,
  SHIFTS,
} from '../../switchboard/data';
import { SoundFX } from '../../switchboard/sfx';
import { loadProfile, saveProfile } from '../../switchboard/storage';
import type {
  BeatId,
  CardResult,
  DeskInkId,
  DeskScreen,
  InspectableNode,
  OperatorProfile,
  ScopeMode,
  ShiftSummaryData,
  StampAction,
  SwitchboardTab,
} from '../../switchboard/types';
import { CaseBoardGraph } from './CaseBoardGraph';
import { NodeInspectModal } from './NodeInspectModal';
import { OperatorIdCard } from './OperatorIdCard';
import { ShiftSummary } from './ShiftSummary';
import { SignalDesk } from './SignalDesk';
import { StartScreen } from './StartScreen';
import { SwitchboardHud } from './SwitchboardHud';
import './switchboard.css';
import { PixelText } from './PixelIcon';
import { currentLang, translate } from '../../i18n/i18n';

/** announcements and cues are built in callbacks, so they read the language when they fire */
const tr = (en: string, vars?: Record<string, string | number>) => translate(currentLang(), en, vars);

const CRT_STORAGE_KEY = 'vigie_switchboard_crt_v1';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingCue {
  id: number;
  text: string;
  color: string;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function loadCrtEnabled(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return true;
    const raw = window.localStorage.getItem(CRT_STORAGE_KEY);
    if (raw === '0') return false;
    return true;
  } catch {
    return true;
  }
}

function useIsWidescreen(): boolean {
  const [wide, setWide] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(min-width: 1024px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return wide;
}

export function SwitchboardView() {
  const isWidescreen = useIsWidescreen();
  const isWidescreenRef = useRef(isWidescreen);
  isWidescreenRef.current = isWidescreen;

  const [profile, setProfile] = useState<OperatorProfile>(() => loadProfile());
  const [crtEnabled, setCrtEnabled] = useState<boolean>(() => loadCrtEnabled());
  const [activeTab, setActiveTab] = useState<SwitchboardTab>('desk');
  const [screen, setScreen] = useState<DeskScreen>('start');
  const [shiftIndex, setShiftIndex] = useState<number>(0);
  const [cardIndex, setCardIndex] = useState<number>(0);

  const [clarity, setClarity] = useState<number>(0);
  const [combo, setCombo] = useState<number>(1);
  const [maxCombo, setMaxCombo] = useState<number>(1);
  const [fuses, setFuses] = useState<number>(3);
  const [bullseyes, setBullseyes] = useState<number>(0);
  const [results, setResults] = useState<Array<CardResult | undefined>>([]);
  const [justRevealedIdx, setJustRevealedIdx] = useState<number>(-1);
  const [liveAnimateStep, setLiveAnimateStep] = useState<number | null>(null);
  const [liveHoveredAction, setLiveHoveredAction] = useState<StampAction | null>(null);

  const [exitingMode, setExitingMode] = useState<'none' | 'toss' | 'shred'>('none');
  const [summary, setSummary] = useState<ShiftSummaryData | null>(null);
  const [inspectNode, setInspectNode] = useState<InspectableNode | null>(null);
  const [idCardBadge, setIdCardBadge] = useState<boolean>(false);

  // 8-Bit Kinetic FX states
  const [scopeMode, setScopeMode] = useState<ScopeMode>('calm');
  const [scopeBurstKey, setScopeBurstKey] = useState<number>(0);
  const [comboPulseKey, setComboPulseKey] = useState<number>(0);
  const [isShaking, setIsShaking] = useState<boolean>(false);
  const [isDeskRecoiling, setIsDeskRecoiling] = useState<boolean>(false);
  const [fuseFlashKey, setFuseFlashKey] = useState<number>(0);
  const [showFuseFlash, setShowFuseFlash] = useState<boolean>(false);
  const [floatingCue, setFloatingCue] = useState<FloatingCue | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const particleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const particleRafRef = useRef<number | null>(null);
  const cueIdRef = useRef<number>(0);
  const exitTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const recoilTimerRef = useRef<number | null>(null);
  const fuseFlashTimerRef = useRef<number | null>(null);
  const cueTimerRef = useRef<number | null>(null);
  const announceRafRef = useRef<number | null>(null);

  // Sync audio engine with stored preference
  useEffect(() => {
    SoundFX.setEnabled(profile.sfxEnabled);
  }, [profile.sfxEnabled]);

  // Persist profile changes to localStorage
  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  // Persist CRT toggle preference
  useEffect(() => {
    try {
      window.localStorage.setItem(CRT_STORAGE_KEY, crtEnabled ? '1' : '0');
    } catch {
      // Ignore storage quota errors
    }
  }, [crtEnabled]);

  // Clean up ALL timers & particle/announce RAFs on unmount
  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      if (recoilTimerRef.current !== null) window.clearTimeout(recoilTimerRef.current);
      if (fuseFlashTimerRef.current !== null) window.clearTimeout(fuseFlashTimerRef.current);
      if (cueTimerRef.current !== null) window.clearTimeout(cueTimerRef.current);
      if (particleRafRef.current !== null) cancelAnimationFrame(particleRafRef.current);
      if (announceRafRef.current !== null) cancelAnimationFrame(announceRafRef.current);
    };
  }, []);

  const ensureParticleLoop = useCallback(() => {
    if (particleRafRef.current !== null) return;

    const tick = () => {
      const c = particleCanvasRef.current;
      const ctx = c?.getContext('2d');
      if (!c || !ctx) {
        particleRafRef.current = null;
        return;
      }
      ctx.clearRect(0, 0, c.width, c.height);

      const alive: Particle[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.28;
        p.life -= 1;
        if (p.life <= 0) continue;

        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        alive.push(p);
      }
      ctx.globalAlpha = 1;
      particlesRef.current = alive;

      if (alive.length > 0) {
        particleRafRef.current = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, c.width, c.height);
        particleRafRef.current = null;
      }
    };

    particleRafRef.current = requestAnimationFrame(tick);
  }, []);

  const syncFxCanvasSize = useCallback((): DOMRect | null => {
    const canvas = particleCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const targetW = Math.round(rect.width);
    const targetH = Math.round(rect.height);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    return rect;
  }, []);

  // Authentic 8-Bit Square Pixel Confetti & Spark Burst on #fx-canvas
  const burstParticles = useCallback(
    (color: string, count = 24) => {
      if (prefersReducedMotion()) return;
      const rect = syncFxCanvasSize();
      if (!rect) return;

      const cx = rect.width * 0.5;
      const cy = rect.height * 0.44;

      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * 6.5;
        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * 40,
          y: cy + (Math.random() - 0.5) * 20,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 3.5,
          size: 4 + Math.floor(Math.random() * 4),
          color: i % 5 === 0 ? '#1C1C1C' : color,
          life: 28 + Math.floor(Math.random() * 20),
          maxLife: 48,
        });
      }

      ensureParticleLoop();
    },
    [syncFxCanvasSize, ensureParticleLoop],
  );

  // Equipped Desk Ink Pixel Droplet Splatter at Stamp Impact Zone on #fx-canvas
  const burstInkSplatter = useCallback(
    (inkHex: string, stampRect: DOMRect | null) => {
      if (prefersReducedMotion()) return;
      const rect = syncFxCanvasSize();
      if (!rect) return;

      const cx = stampRect
        ? stampRect.left - rect.left + stampRect.width * 0.5
        : rect.width * 0.68;
      const cy = stampRect
        ? stampRect.top - rect.top + stampRect.height * 0.5
        : rect.height * 0.52;

      for (let i = 0; i < 20; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.8 + Math.random() * 5.2;
        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * 26,
          y: cy + (Math.random() - 0.5) * 14,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 2.2,
          size: i % 3 === 0 ? 5 : 3,
          color: i % 6 === 0 ? '#F7F6F1' : inkHex,
          life: 18 + Math.floor(Math.random() * 14),
          maxLife: 32,
        });
      }

      ensureParticleLoop();
    },
    [syncFxCanvasSize, ensureParticleLoop],
  );

  // White-Hot Spark & Pixel Glass Shard Burst directly from Blown Fuse Socket on #fx-canvas
  const burstFuseShatter = useCallback(
    (blownFuseIdx: number) => {
      if (prefersReducedMotion()) return;
      const rect = syncFxCanvasSize();
      if (!rect) return;

      const fuseEl = rootRef.current?.querySelector<HTMLElement>(
        `[data-fuse-socket="${blownFuseIdx}"]`,
      );
      const fuseRect = fuseEl?.getBoundingClientRect() ?? null;
      const cx = fuseRect
        ? fuseRect.left - rect.left + fuseRect.width * 0.5
        : rect.width * 0.78;
      const cy = fuseRect
        ? fuseRect.top - rect.top + fuseRect.height * 0.5
        : 92;

      const palette = ['#1C1C1C', '#1C1C1C', '#1C1C1C', '#E1000F', '#1C1C1C', '#1C1C1C'];
      for (let i = 0; i < 28; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.0 + Math.random() * 6.0;
        const isGlassShard = i % 3 === 0;
        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * 8,
          y: cy + (Math.random() - 0.5) * 8,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (isGlassShard ? 1.8 : 3.2),
          size: isGlassShard ? 4 : 3,
          color: palette[i % palette.length],
          life: 20 + Math.floor(Math.random() * 18),
          maxLife: 38,
        });
      }

      ensureParticleLoop();
    },
    [syncFxCanvasSize, ensureParticleLoop],
  );

  // Non-remounting 2px desk recoil + ink splatter on exact stamp impact moment
  const handleStampImpact = useCallback(
    (inkColor: string, stampRect: DOMRect | null) => {
      if (prefersReducedMotion()) return;
      burstInkSplatter(inkColor, stampRect);
      if (recoilTimerRef.current !== null) {
        window.clearTimeout(recoilTimerRef.current);
      }
      setIsDeskRecoiling(true);
      recoilTimerRef.current = window.setTimeout(() => {
        setIsDeskRecoiling(false);
        recoilTimerRef.current = null;
      }, 185);
    },
    [burstInkSplatter],
  );

  const announce = useCallback((text: string) => {
    setLiveAnnouncement('');
    if (announceRafRef.current !== null) {
      cancelAnimationFrame(announceRafRef.current);
    }
    announceRafRef.current = requestAnimationFrame(() => {
      announceRafRef.current = null;
      setLiveAnnouncement(text);
    });
  }, []);

  const showFloatingCue = useCallback((text: string, color: string) => {
    cueIdRef.current += 1;
    const id = cueIdRef.current;
    setFloatingCue({ id, text, color });
    if (cueTimerRef.current !== null) window.clearTimeout(cueTimerRef.current);
    cueTimerRef.current = window.setTimeout(() => {
      setFloatingCue((prev) => (prev?.id === id ? null : prev));
      cueTimerRef.current = null;
    }, 1100);
  }, []);

  const triggerScope = useCallback((mode: ScopeMode) => {
    setScopeMode(mode);
    setScopeBurstKey((k) => k + 1);
  }, []);

  const scrollDeskTop = useCallback(() => {
    scrollContainerRef.current?.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, []);

  const currentShift = SHIFTS[shiftIndex] ?? SHIFTS[0];
  const currentCard = currentShift.cards[cardIndex] ?? currentShift.cards[0];
  const currentCity = getCityInfo(profile.cityIdx);
  const currentInk = getDeskInk(profile.inkId);
  const nextShift = SHIFTS[(shiftIndex + 1) % SHIFTS.length];

  const handleSwitchTab = useCallback(
    (nextTab: SwitchboardTab) => {
      SoundFX.keyClick();
      setActiveTab(nextTab);
      if (nextTab === 'idcard') {
        setIdCardBadge(false);
      }
      scrollDeskTop();
    },
    [scrollDeskTop],
  );

  const handleToggleSfx = useCallback(() => {
    const nextEnabled = SoundFX.toggle();
    setProfile((prev) => ({ ...prev, sfxEnabled: nextEnabled }));
    announce(tr(nextEnabled ? 'Sound effects enabled' : 'Sound effects muted'));
  }, [announce]);

  const handleToggleCrt = useCallback(() => {
    setCrtEnabled((prev) => {
      const next = !prev;
      SoundFX.switchFlip(next);
      announce(tr(next ? 'CRT scanlines enabled' : 'CRT scanlines disabled'));
      return next;
    });
  }, [announce]);

  const startShift = useCallback(
    (nextShiftIdx: number) => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      SoundFX.keyClick();
      setActiveTab('desk');
      setShiftIndex(nextShiftIdx);
      setCardIndex(0);
      setClarity(0);
      setCombo(1);
      setMaxCombo(1);
      setFuses(3);
      setBullseyes(0);
      setResults([]);
      setJustRevealedIdx(-1);
      setExitingMode('none');
      setSummary(null);
      setInspectNode(null);
      setScreen('play');
      setScopeMode('calm');
      SoundFX.teleprinter();
      scrollDeskTop();
      const targetShift = SHIFTS[nextShiftIdx] ?? SHIFTS[0];
      announce(tr('Started Shift {n}, Case {c}: {t}', { n: targetShift.id, c: targetShift.caseNum, t: tr(targetShift.title) }));
    },
    [announce, scrollDeskTop],
  );

  const handleCommitAction = useCallback(
    (action: StampAction, highlightedWords: string[]) => {
      if (results[cardIndex]) return;

      const evalOut = evaluateCardAction(
        currentCard,
        action,
        highlightedWords,
        clarity,
        combo,
        fuses,
        currentCity.id,
      );

      const { result, nextClarity, nextCombo, nextFuses } = evalOut;

      setClarity(nextClarity);
      setCombo(nextCombo);
      setMaxCombo((prev) => Math.max(prev, nextCombo));
      setFuses(nextFuses);
      if (result.hitBullseye) {
        setBullseyes((prev) => prev + 1);
      }

      setResults((prev) => {
        const next = [...prev];
        next[cardIndex] = result;
        return next;
      });
      setJustRevealedIdx(cardIndex);
      setLiveHoveredAction(null);
      if (isWidescreenRef.current) {
        setLiveAnimateStep(cardIndex);
      }

      // Action-specific 8-bit foley
      if (action === 'UNRELATED') {
        SoundFX.scissorsSnip();
      } else if (action === 'SAME_STORY') {
        SoundFX.stampThunk();
        SoundFX.electricZap();
      } else if (action === 'CALLS_IT_OUT') {
        SoundFX.stampThunk();
        SoundFX.shieldThud();
      } else {
        SoundFX.stampThunk();
      }

      if (result.blewFuse) {
        SoundFX.fuseBlow();
        triggerScope('static');
        if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
        setIsShaking(true);
        shakeTimerRef.current = window.setTimeout(() => {
          setIsShaking(false);
          shakeTimerRef.current = null;
        }, 260);
        if (fuseFlashTimerRef.current !== null) window.clearTimeout(fuseFlashTimerRef.current);
        setFuseFlashKey((k) => k + 1);
        setShowFuseFlash(true);
        fuseFlashTimerRef.current = window.setTimeout(() => {
          setShowFuseFlash(false);
          fuseFlashTimerRef.current = null;
        }, 200);
        burstFuseShatter(nextFuses);
        showFloatingCue(tr('⚡ FUSE BLOWN!'), '#E1000F');
        announce(
          tr('Out of sync. Fuse blown, {f} fuses remaining. Plus {g} percent clarity.', { f: nextFuses, g: result.clarityGain }),
        );
      } else if (result.hitBullseye) {
        SoundFX.bullseye();
        triggerScope('surge');
        setComboPulseKey((k) => k + 1);
        burstParticles('#1C1C1C', 32);
        showFloatingCue(tr("◎ +5% BULL'S-EYE!"), '#1C1C1C');
        announce(
          tr('Bull’s-eye! Matched number one twisted word. Plus 23 percent clarity, combo x{c}.', { c: nextCombo }),
        );
      } else {
        SoundFX.playCombo(nextCombo);
        triggerScope('surge');
        setComboPulseKey((k) => k + 1);
        burstParticles(currentInk.color, 22);
        showFloatingCue(
          nextCombo >= 4
            ? tr('⚡ OVERDRIVE x{c} · +{g}%', { c: nextCombo, g: result.clarityGain })
            : nextCombo === 3
              ? tr('🔥 OVERCLOCK x3 · +{g}%', { g: result.clarityGain })
              : tr('+{g}% CLARITY · x{c}', { c: nextCombo, g: result.clarityGain }),
          nextCombo >= 4 ? '#1C1C1C' : nextCombo === 3 ? '#1C1C1C' : '#0E7C55',
        );
        announce(
          tr('{a} confirmed. Plus {g} percent clarity, combo x{c}.', { a: tr(ACTION_META[action].shortLabel), g: result.clarityGain, c: nextCombo }),
        );
      }
    },
    [
      results,
      cardIndex,
      currentCard,
      clarity,
      combo,
      fuses,
      currentCity.id,
      currentInk.color,
      triggerScope,
      burstParticles,
      burstFuseShatter,
      showFloatingCue,
      announce,
    ],
  );

  const handleBeatContinue = useCallback(() => {
    setLiveAnimateStep(null);
    setLiveHoveredAction(null);
    const isLastCard = cardIndex >= currentShift.cards.length - 1;
    if (!isLastCard) {
      const nextIdx = cardIndex + 1;
      setCardIndex(nextIdx);
      setJustRevealedIdx(-1);
      setScreen('play');
      SoundFX.teleprinter();
      scrollDeskTop();
      announce(tr('Link {n} of {t} arrived on desk.', { n: nextIdx + 1, t: currentShift.cards.length }));
      return;
    }

    const finalResults = currentShift.cards.map(
      (c, i) =>
        results[i] ?? {
          cardIndex: i,
          action: c.idealAction,
          isMatch: true,
          hitBullseye: false,
          blewFuse: false,
          clarityGain: 18,
          comboAfter: 1,
          highlightedWords: [],
          radarCities: [currentCity.id],
        },
    );

    const outcome = applyCompletedShiftToProfile(
      profile,
      currentShift,
      finalResults,
      clarity,
      maxCombo,
      bullseyes,
      fuses,
    );

    setProfile(outcome.profile);
    setSummary(outcome.summary);
    if (outcome.isFirstCompletion) {
      setIdCardBadge(true);
    }
    setScreen('finale');
    SoundFX.teleprinter();
    burstParticles('#0E7C55', 38);
    scrollDeskTop();
    announce(
      tr('Shift complete. Rank {r}, {s} percent clarity, top {p} percent today.', { r: outcome.summary.rank, s: outcome.summary.score, p: outcome.summary.topPct }),
    );
  }, [
    cardIndex,
    currentShift,
    results,
    currentCity.id,
    profile,
    clarity,
    maxCombo,
    bullseyes,
    fuses,
    burstParticles,
    scrollDeskTop,
    announce,
  ]);

  const handlePinToCaseBoard = useCallback(() => {
    const res = results[cardIndex];
    if (!res || exitingMode !== 'none') return;

    const isUnrelated = res.action === 'UNRELATED';
    if (isUnrelated) {
      SoundFX.shredderBuzz();
    } else {
      SoundFX.paperToss();
    }
    setExitingMode(isUnrelated ? 'shred' : 'toss');

    const delay = prefersReducedMotion() ? 40 : isUnrelated ? 340 : 300;
    exitTimerRef.current = window.setTimeout(() => {
      setExitingMode('none');
      exitTimerRef.current = null;
      if (isWidescreenRef.current) {
        handleBeatContinue();
      } else {
        setScreen('graph_beat');
        scrollDeskTop();
      }
    }, delay);
  }, [results, cardIndex, exitingMode, handleBeatContinue, scrollDeskTop]);

  const handleInspectShiftNode = useCallback(
    (nodeIdx: number) => {
      const node = buildInspectableNode(currentShift, nodeIdx, results);
      if (node) {
        setInspectNode(node);
      }
    },
    [currentShift, results],
  );

  const handleLockedNodeAttempt = useCallback(
    (nodeIdx: number) => {
      showFloatingCue(tr('STAMP LINK {n} TO UNLOCK', { n: nodeIdx }), '#1C1C1C');
    },
    [showFloatingCue],
  );

  const handleSelectAvatar = useCallback((avatarIdx: number) => {
    setProfile((prev) => ({ ...prev, avatarIdx }));
  }, []);

  const handleSelectCity = useCallback((cityIdx: number) => {
    setProfile((prev) => ({ ...prev, cityIdx }));
  }, []);

  const handleSelectInk = useCallback((inkId: DeskInkId) => {
    setProfile((prev) => {
      if (!prev.unlockedInks.includes(inkId)) return prev;
      return { ...prev, inkId };
    });
  }, []);

  const handleToggleBeat = useCallback(
    (beatId: BeatId) => {
      setProfile((prev) => {
        const isCurrentlyActive = prev.activeBeats.includes(beatId);
        if (isCurrentlyActive && prev.activeBeats.length <= 1) {
          showFloatingCue(tr('KEEP AT LEAST 1 BEAT ACTIVE'), '#1C1C1C');
          return prev;
        }
        const nextBeats = isCurrentlyActive
          ? prev.activeBeats.filter((b) => b !== beatId)
          : [...prev.activeBeats, beatId];
        return { ...prev, activeBeats: nextBeats };
      });
    },
    [showFloatingCue],
  );

  const handleUpdateCallsign = useCallback((callsign: string) => {
    const trimmed = callsign.trim().slice(0, 24);
    if (!trimmed) return;
    setProfile((prev) => ({ ...prev, callsign: trimmed }));
  }, []);

  const revealedCount = useMemo(
    () => results.filter(Boolean).length,
    [results],
  );

  const liveGraphLayout = useMemo(
    () => buildShiftGraphLayout(currentShift, results, revealedCount),
    [currentShift, results, revealedCount],
  );

  const beatGraphLayout = useMemo(
    () => buildShiftGraphLayout(currentShift, results, cardIndex + 1),
    [currentShift, results, cardIndex],
  );

  const finaleGraphLayout = useMemo(
    () => buildShiftGraphLayout(currentShift, results, currentShift.cards.length),
    [currentShift, results],
  );

  const showHud = activeTab === 'desk' && screen !== 'start';

  const handleOpenShifts = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    SoundFX.keyClick();
    setExitingMode('none');
    setLiveAnimateStep(null);
    setLiveHoveredAction(null);
    setScreen('start');
    scrollDeskTop();
  }, [scrollDeskTop]);

  return (
    <div
      ref={rootRef}
      className={`sb-root flex-1 min-h-0 w-full relative overflow-hidden flex flex-col ${crtEnabled ? 'sb-crt-enabled' : ''
        }`}
    >
      {/* Square Pixel Particle FX Canvas (scoped inside Switchboard frame) */}
      <canvas
        id="fx-canvas"
        ref={particleCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full z-50"
      />

      {/* 180ms Retro CRT Static Glitch Flash on Fuse Blow */}
      {showFuseFlash && fuseFlashKey > 0 && (
        <div key={fuseFlashKey} aria-hidden="true" className="static-glitch-flash" />
      )}

      {/* Floating 8-Bit Arcade Popup */}
      {floatingCue && (
        <div
          key={floatingCue.id}
          aria-hidden="true"
          className="float-popup font-arcade text-xs sm:text-sm left-1/2 top-[38%]"
          style={{ color: floatingCue.color }}
        >
          <PixelText text={floatingCue.text} />
        </div>
      )}

      {/* Polite Screen Reader Announcer */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Scrollable Inner Switchboard Desk Container */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 w-full overflow-y-auto relative z-10"
      >
        <div
          className={`max-w-[1480px] w-full mx-auto px-3 sm:px-5 lg:px-6 pt-3 pb-4 flex flex-col flex-1 min-h-full ${isShaking ? 'shake-active' : ''
            } ${isDeskRecoiling ? 'sb-desk-recoil' : ''}`}
        >
          {/* UNIFIED SINGLE-ROW TOP 8-BIT CONSOLE BAR */}
          <SwitchboardHud
            activeTab={activeTab}
            showTelemetry={showHud}
            showShiftsBtn={activeTab === 'desk' && screen !== 'start'}
            idCardBadge={idCardBadge}
            currentInk={currentInk}
            crtEnabled={crtEnabled}
            sfxEnabled={profile.sfxEnabled}
            onSwitchTab={handleSwitchTab}
            onOpenShifts={handleOpenShifts}
            onToggleCrt={handleToggleCrt}
            onToggleSfx={handleToggleSfx}
            shift={currentShift}
            cardIndex={cardIndex}
            clarity={clarity}
            combo={combo}
            comboPulseKey={comboPulseKey}
            fuses={fuses}
            scopeMode={scopeMode}
            scopeBurstKey={scopeBurstKey}
            results={results}
            isCardLocked={Boolean(results[cardIndex])}
            showCaseStrip={activeTab === 'desk' && screen === 'play'}
            justRevealedIdx={justRevealedIdx}
            onInspectNode={handleInspectShiftNode}
            onLockedNodeAttempt={handleLockedNodeAttempt}
          />

          {/* MAIN CONTENT AREA */}
          <main className="flex-1 min-h-0 flex flex-col">
            {activeTab === 'desk' ? (
              <>
                {screen === 'start' && (
                  <div className="flex-1 flex flex-col justify-center">
                    <StartScreen
                      profile={profile}
                      onStartShift={startShift}
                      onOpenIdCard={() => handleSwitchTab('idcard')}
                    />
                  </div>
                )}

                {screen === 'play' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0 items-stretch">
                    {/* LEFT COLUMN (7 cols): Papers-Please Signal Desk */}
                    <div className="lg:col-span-7 flex flex-col min-h-0">
                      <SignalDesk
                        shift={currentShift}
                        card={currentCard}
                        cardIndex={cardIndex}
                        result={results[cardIndex]}
                        deskInk={currentInk}
                        myCity={currentCity.id}
                        exitingMode={exitingMode}
                        isWidescreen={isWidescreen}
                        onCommitAction={handleCommitAction}
                        onPinToCaseBoard={handlePinToCaseBoard}
                        onStampImpact={handleStampImpact}
                        onHoverActionChange={setLiveHoveredAction}
                      />
                    </div>

                    {/* RIGHT COLUMN (5 cols, lg+ only): Live 2D Case Board pinning in real time */}
                    {isWidescreen && (
                      <div className="hidden lg:flex lg:col-span-5 flex-col min-h-0">
                        <CaseBoardGraph
                          layout={liveGraphLayout}
                          mode="live"
                          revealedCount={revealedCount}
                          activeAnimateStep={liveAnimateStep}
                          pendingCardIndex={results[cardIndex] ? null : cardIndex}
                          liveHoveredAction={liveHoveredAction}
                          compactBeatNote={results[cardIndex] ? currentCard.beatNote : null}
                          totalLinks={currentShift.cards.length}
                          isFinalLink={cardIndex >= currentShift.cards.length - 1}
                          onInspectNode={handleInspectShiftNode}
                          onPinLanded={(color) => burstParticles(color, 18)}
                        />
                      </div>
                    )}
                  </div>
                )}

                {screen === 'graph_beat' && (
                  <CaseBoardGraph
                    layout={beatGraphLayout}
                    mode="beat"
                    activeCardIndex={cardIndex}
                    totalLinks={currentShift.cards.length}
                    isFinalLink={cardIndex >= currentShift.cards.length - 1}
                    beatNote={currentCard.beatNote}
                    onInspectNode={handleInspectShiftNode}
                    onContinue={handleBeatContinue}
                    onPinLanded={(color) => burstParticles(color, 18)}
                  />
                )}

                {screen === 'finale' && summary && (
                  <ShiftSummary
                    summary={summary}
                    shift={currentShift}
                    graphLayout={finaleGraphLayout}
                    nextShift={nextShift}
                    cityName={currentCity.name}
                    onInspectNode={handleInspectShiftNode}
                    onNextShift={() => startShift((shiftIndex + 1) % SHIFTS.length)}
                    onReplayShift={() => startShift(shiftIndex)}
                    onOpenIdCard={() => handleSwitchTab('idcard')}
                  />
                )}
              </>
            ) : (
              <OperatorIdCard
                profile={profile}
                onSelectAvatar={handleSelectAvatar}
                onSelectCity={handleSelectCity}
                onSelectInk={handleSelectInk}
                onToggleBeat={handleToggleBeat}
                onStartShift={startShift}
                onUpdateCallsign={handleUpdateCallsign}
              />
            )}
          </main>
        </div>
      </div>

      {/* Native <dialog> Evidence Inspector Modal */}
      <NodeInspectModal node={inspectNode} onClose={() => setInspectNode(null)} />
    </div>
  );
}
