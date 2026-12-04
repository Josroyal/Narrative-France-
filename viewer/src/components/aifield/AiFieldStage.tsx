import { usePostTranslator, useT } from '../../i18n/i18n';
import { TranslatedTag } from '../../i18n/PostTranslation';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import gsap from 'gsap';
import {
  buildTriageLayout,
  frameBox,
  projectSemanticToField,
  type AiBox,
  type AiEcosystemModel,
  type AiModeLayout,
  type AiPoint,
} from '../../aifield/ecosystemLayout';
import { buildRadialBloomLayout, type BloomLayout } from '../../aifield/bloomLayout';
import {
  isReplyPost,
  semanticBadgeFor,
  VERIFICATION_STATE_META,
} from '../../aifield/buildAiRoute';
import {
  deriveVerificationState,
  rubberband,
  signalRadius,
} from '../../aifield/physics';
import { assetUrl } from '../../assetUrl';
import type {
  AiAtlasData,
  AiCaseMeta,
  AiExtendedPlatform,
  AiFieldMode,
  AiFocus,
  AiPostLite,
  AiSignalItem,
  AiUserSubmission,
  AiVerificationState,
} from '../../aifield/types';

export interface AiFieldStageProps {
  atlas: AiAtlasData;
  model: AiEcosystemModel;
  mode: AiFieldMode;
  vigieOn: boolean;
  grayLow: number;
  grayHigh: number;
  leftInset: number;
  topInset: number;
  bottomInset: number;
  visibleIds: Set<string>;
  focus: AiFocus;
  hover: AiFocus;
  userSubmissions: AiUserSubmission[];
  spotlightSignalIds: Set<string> | null;
  fitNonce: number;
  resetNonce?: number;
  caseMap: Map<string, AiCaseMeta>;
  postMap: Map<string, AiPostLite>;
  onSelectFocus: (next: AiFocus) => void;
  onHoverFocus: (next: AiFocus) => void;
  onThresholdsChange: (low: number, high: number, dragging: boolean) => void;
}

interface WireSpec {
  key: string;
  signalId?: string;
  from: string; // "pin:<caseId>" | "node:<signalId>" | "conf:<signalId>" | "sub:<subId>"
  to: string; // "pin:<caseId>" | "node:<signalId>"
  state: AiVerificationState;
  relation?: AiSignalItem['relation'];
  curve: number;
  ambient?: boolean;
  clickable?: boolean;
}

const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const STAMP_LABELS: Record<AiSignalItem['relation'], string> = {
  TWISTED_IT: 'WORDING CHANGED',
  CALLS_IT_OUT: 'CALLS IT OUT',
  SAME_STORY: 'SAME STORY',
  UNRELATED: 'UNRELATED',
  UNLABELED: 'SAME TOPIC',
};

const STAMP_TONE: Record<AiSignalItem['relation'], string> = {
  TWISTED_IT: 'cut',
  CALLS_IT_OUT: 'note',
  SAME_STORY: 'same',
  UNRELATED: 'unrelated',
  UNLABELED: 'unlabeled',
};

const RELATION_TONE: Partial<Record<string, 'cut' | 'note' | 'ink' | 'muted'>> = {
  TWISTED_IT: 'cut',
  CALLS_IT_OUT: 'note',
  SAME_STORY: 'ink',
};

const PI_KIND: Partial<Record<string, string>> = {
  TWISTED_IT: 'Wording changed',
  CALLS_IT_OUT: 'Calls out',
  SAME_STORY: 'Same story',
  UNRELATED: 'Probably not linked',
};

const STATE_LABELS: Record<AiVerificationState, string> = {
  uncertain: VERIFICATION_STATE_META.uncertain.label,
  unverified_ai: VERIFICATION_STATE_META.unverified_ai.label,
  consensus: VERIFICATION_STATE_META.consensus.label,
  contested: VERIFICATION_STATE_META.contested.label,
};

const PLATFORM_BADGE: Record<AiExtendedPlatform, string> = {
  x: 'X',
  web: 'PRESS',
  telegram: 'TG',
  instagram: 'IG',
  facebook: 'FB',
  tiktok: 'TT',
};

function formatImpactLabel(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(val >= 10_000_000 ? 0 : 1)}M`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}K`;
  return String(Math.round(val));
}

function boundsOf(pts: AiPoint[], padX = 80, padTop = 120, padBottom = 70): AiBox {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 1200, h: 800 };
  return {
    x: minX - padX,
    y: minY - padTop,
    w: Math.max(260, maxX - minX + padX * 2),
    h: Math.max(220, maxY - minY + padTop + padBottom),
  };
}

function SignalMark({ s }: { s: AiSignalItem }) {
  const r = signalRadius(s);
  const haloColor =
    s.relation === 'TWISTED_IT'
      ? '#D7261E'
      : s.relation === 'CALLS_IT_OUT'
        ? '#12925F'
        : '#1C1C1C';

  return (
    <>
      <circle r={Math.max(r + 6, 13)} fill="transparent" className="af-node-hit" />

      {s.impactScore >= 1_000 && (
        <circle
          r={r + 5.2}
          fill="none"
          stroke={haloColor}
          strokeWidth={1.15}
          strokeOpacity={0.26}
          className="af-halo"
          pointerEvents="none"
        />
      )}
      {s.impactScore >= 100_000 && (
        <circle
          r={r + 9.8}
          fill="none"
          stroke={haloColor}
          strokeWidth={0.9}
          strokeOpacity={0.14}
          className="af-halo"
          pointerEvents="none"
        />
      )}

      {/* Dynamic Verification State ring / cage overlays toggled imperatively */}
      <g data-state-ring="consensus" style={{ display: 'none' }} pointerEvents="none">
        <circle
          r={r + 4.8}
          fill="none"
          stroke="#12925F"
          strokeWidth={2.1}
          className="af-vigie-ring"
        />
        <circle
          r={r + 8.6}
          fill="none"
          stroke="#12925F"
          strokeWidth={1.2}
          strokeOpacity={0.45}
          className="af-vigie-ring"
        />
      </g>
      <g data-state-ring="contested" style={{ display: 'none' }} pointerEvents="none">
        <rect
          x={-(r + 6.5)}
          y={-(r + 6.5)}
          width={(r + 6.5) * 2}
          height={(r + 6.5) * 2}
          rx={3}
          fill="rgba(215, 38, 30, 0.08)"
          stroke="#D7261E"
          strokeWidth={1.8}
          strokeDasharray="3.5 2.5"
          className="af-vigie-cage"
        />
      </g>

      {s.disputed && (
        <circle
          cx={2.8}
          cy={2.4}
          r={r + 1.4}
          fill="none"
          stroke="#D7261E"
          strokeWidth={1.8}
          className="af-dispute-echo"
          pointerEvents="none"
        />
      )}

      {s.relation === 'TWISTED_IT' ? (
        <>
          <rect
            x={-r}
            y={-r}
            width={r * 2}
            height={r * 2}
            rx={2.5}
            fill="#D7261E"
            stroke="#FFFFFF"
            strokeWidth={1.6}
            className="af-mark-cut"
          />
          <circle
            r={Math.max(2, r * 0.34)}
            fill="#FFFFFF"
            className="af-mark-cut-dot"
            pointerEvents="none"
          />
        </>
      ) : s.relation === 'CALLS_IT_OUT' ? (
        <circle
          r={r}
          fill="#12925F"
          stroke="#FFFFFF"
          strokeWidth={1.7}
          className="af-mark-note"
        />
      ) : s.relation === 'SAME_STORY' ? (
        <circle
          r={r}
          fill="#FFFFFF"
          stroke="#1C1C1C"
          strokeWidth={2.3}
          className="af-mark-same"
        />
      ) : s.relation === 'UNRELATED' ? (
        <g
          className="af-mark-unrelated"
          stroke="#757570"
          strokeWidth={2}
          strokeLinecap="round"
        >
          <line x1={-r * 0.72} y1={-r * 0.72} x2={r * 0.72} y2={r * 0.72} />
          <line x1={r * 0.72} y1={-r * 0.72} x2={-r * 0.72} y2={r * 0.72} />
        </g>
      ) : (
        <circle
          r={r}
          fill="#FFFFFF"
          stroke="#757570"
          strokeWidth={1.5}
          className="af-mark-unlabeled"
        />
      )}
    </>
  );
}

export function AiFieldStage({
  atlas,
  model,
  mode,
  vigieOn,
  grayLow,
  grayHigh,
  leftInset,
  topInset,
  bottomInset,
  visibleIds,
  focus,
  hover,
  userSubmissions,
  spotlightSignalIds,
  fitNonce,
  resetNonce = 0,
  caseMap,
  postMap,
  onSelectFocus,
  onHoverFocus,
  onThresholdsChange,
}: AiFieldStageProps) {
  const tx = useT();
  const postText = usePostTranslator();
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const focusCalloutRef = useRef<HTMLDivElement>(null);
  const syncFocusCalloutRef = useRef<() => void>(() => {});
  const miniCardRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const syncMiniCardsRef = useRef<() => void>(() => {});

  const posRef = useRef<Map<string, AiPoint>>(new Map());
  const pinRef = useRef<Map<string, AiPoint>>(new Map());
  const customEcoPosRef = useRef<Map<string, AiPoint>>(new Map());
  const customEcoPinsRef = useRef<Map<string, AiPoint>>(new Map());
  const justDraggedRef = useRef(false);
  const draggingEntityRef = useRef<{
    kind: 'node' | 'pin';
    id: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    committed: boolean;
    offsetSvgX: number;
    offsetSvgY: number;
    lastSvgX: number;
    lastSvgY: number;
  } | null>(null);

  const subPosRef = useRef<Map<string, AiPoint>>(new Map());
  const viewRef = useRef<AiBox>({ x: 0, y: 0, w: 1850, h: 1150 });
  const fitWRef = useRef(1850);
  const invRef = useRef(1);

  const animRef = useRef<gsap.core.Animation | null>(null);
  const camAnimRef = useRef<gsap.core.Tween | null>(null);
  const introTlRef = useRef<gsap.core.Timeline | null>(null);
  const beadTweenRef = useRef<gsap.core.Tween | null>(null);
  const captionTimerRef = useRef<number | null>(null);

  const touchedRef = useRef(false);
  const mountedRef = useRef(false);
  const prevModeRef = useRef<AiFieldMode>(mode);
  const prevVigieRef = useRef<boolean>(vigieOn);
  const prevResetNonceRef = useRef<number>(resetNonce);
  const prevBloomCaseIdRef = useRef<string | null>(null);
  const prevBottomInsetRef = useRef<number>(bottomInset);
  const prevLeftInsetRef = useRef<number>(leftInset);
  const prevSubCountRef = useRef<number>(userSubmissions.length);

  const [introHeroId, setIntroHeroId] = useState<string | null>(null);
  const [zoomedIn, setZoomedIn] = useState(false);
  const zoomedInRef = useRef(false);
  const [liveMessage, setLiveMessage] = useState('');
  const [kbdSignalId, setKbdSignalId] = useState<string | null>(null);
  const [hoveredRail, setHoveredRail] = useState<'low' | 'high' | null>(null);
  const [draggingRail, setDraggingRail] = useState<'low' | 'high' | null>(null);
  const [visualRailOverride, setVisualRailOverride] = useState<{
    low: number;
    high: number;
  } | null>(null);
  const [hoverCardPos, setHoverCardPos] = useState<{ x: number; y: number } | null>(null);

  const draggingRailRef = useRef<{
    which: 'low' | 'high';
    pointerId: number;
  } | null>(null);

  const grayRef = useRef({ low: grayLow, high: grayHigh });
  grayRef.current = { low: grayLow, high: grayHigh };

  // Reserve bottom clearance so permanent visual legend + Vigie guide stay uncluttered
  const effectiveBottomInset = Math.max(bottomInset, 72);

  const prevTopInsetRef = useRef<number>(topInset);
  const insetsRef = useRef({ left: leftInset, top: topInset, bottom: effectiveBottomInset });
  insetsRef.current = { left: leftInset, top: topInset, bottom: effectiveBottomInset };

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const triageLayout = useMemo<AiModeLayout>(
    () => buildTriageLayout(atlas, grayLow, grayHigh, vigieOn),
    [atlas, grayLow, grayHigh, vigieOn]
  );

  const activeLayout = mode === 'ecosystem' ? model.ecosystem : triageLayout;
  const activeLayoutRef = useRef(activeLayout);
  activeLayoutRef.current = activeLayout;

  const triageMetrics = triageLayout.triage ?? model.triage.triage;
  const triageMetricsRef = useRef(triageMetrics);
  triageMetricsRef.current = triageMetrics;

  const sortedVisibleSignals = useMemo(
    () =>
      atlas.signals
        .filter((s) => visibleIds.has(s.id))
        .sort((a, b) => a.caseId.localeCompare(b.caseId) || b.confidence - a.confidence),
    [atlas.signals, visibleIds]
  );

  // Resolve effective verification state strictly from real data + Vigie Sim flag
  const stateBySignalId = useMemo(() => {
    const map = new Map<string, AiVerificationState>();
    for (let i = 0; i < atlas.signals.length; i++) {
      const s = atlas.signals[i];
      map.set(s.id, deriveVerificationState(s, grayLow, grayHigh, vigieOn));
    }
    return map;
  }, [atlas.signals, grayLow, grayHigh, vigieOn]);

  // Compute live world coordinates for user submissions (nudged >= 88px clear of all 11 story pin centers)
  const computedSubPos = useMemo(() => {
    const map = new Map<string, AiPoint>();
    const placed: AiPoint[] = [];
    const tm = triageMetrics ?? {
      plotLeft: 140,
      plotTop: 186,
      plotWidth: 1440,
      plotHeight: 680,
      minLog: 1,
      maxLog: 7,
    };
    const ecoPins = Array.from(model.ecosystem.pins.values());
    const ecoBounds = model.ecosystem.bounds;

    userSubmissions.forEach((sub, idx) => {
      if (mode === 'triage') {
        const conf = Math.max(0.05, Math.min(0.95, sub.confidence));
        const x = tm.plotLeft + conf * tm.plotWidth;
        const y = tm.plotTop + 120 + (idx % 5) * 64;
        const pt = { x, y };
        placed.push(pt);
        map.set(sub.id, pt);
      } else {
        const base = projectSemanticToField(sub.sx, sub.sy);
        const angle = idx * 2.1 + 0.65;
        const dist = idx === 0 ? 0 : 42 + (idx % 3) * 18;
        let x = base.x + Math.cos(angle) * dist;
        let y = base.y + Math.sin(angle) * dist;

        // Deterministic repulsion clearing all 11 story pin centers (>= 90px) & badges (>= 84px)
        for (let pass = 0; pass < 12; pass++) {
          for (let p = 0; p < ecoPins.length; p++) {
            const pin = ecoPins[p];
            // Check both photo circle center (pin.y - 36) and badge anchor (pin.y - 12)
            const anchors: AiPoint[] = [
              { x: pin.x, y: pin.y - 36 },
              { x: pin.x, y: pin.y - 12 },
            ];
            for (let k = 0; k < anchors.length; k++) {
              const a = anchors[k];
              const dx = x - a.x;
              const dy = y - a.y;
              const rx = 104;
              const ry = 88;
              const ed = Math.hypot(dx / rx, dy / ry);
              if (ed < 1) {
                const ux = ed < 0.01 ? Math.cos(idx * 1.9 + p * 0.7 + 0.4) : dx / rx / ed;
                const uy = ed < 0.01 ? Math.sin(idx * 1.9 + p * 0.7 + 0.4) : dy / ry / ed;
                const push = (1 - Math.max(0.01, ed)) + 0.08;
                x += ux * push * rx;
                y += uy * push * ry;
              }
            }
          }
          // Also keep multiple user submission cards separated
          for (let j = 0; j < placed.length; j++) {
            const o = placed[j];
            const dx = x - o.x;
            const dy = y - o.y;
            const ed = Math.hypot(dx / 128, dy / 46);
            if (ed < 1) {
              const ux = ed < 0.01 ? 1 : dx / 128 / ed;
              const uy = ed < 0.01 ? 0.5 : dy / 46 / ed;
              x += ux * (1 - ed + 0.1) * 128;
              y += uy * (1 - ed + 0.1) * 46;
            }
          }
          x = Math.max(ecoBounds.x + 80, Math.min(ecoBounds.x + ecoBounds.w - 80, x));
          y = Math.max(ecoBounds.y + 72, Math.min(ecoBounds.y + ecoBounds.h - 48, y));
        }

        const pt = { x, y };
        placed.push(pt);
        map.set(sub.id, pt);
      }
    });
    return map;
  }, [userSubmissions, mode, triageMetrics, model.ecosystem.pins, model.ecosystem.bounds]);
  subPosRef.current = computedSubPos;

  const applyRef = useRef<(pos: Map<string, AiPoint>, pins: Map<string, AiPoint>) => void>(() => {});
  const modelRef = useRef(model);
  modelRef.current = model;

  // Dismiss intro cleanly without wiping a freshly triggered Vigie caption
  const markTouched = useCallback((clearCaption = true) => {
    if (!touchedRef.current) {
      touchedRef.current = true;
      if (introTlRef.current) {
        introTlRef.current.kill();
        introTlRef.current = null;
        animRef.current?.kill();
        animRef.current = null;
        const svg = svgRef.current;
        if (svg) {
          gsap.set(svg.querySelectorAll('.af-pin'), { clearProps: 'opacity' });
          if (modeRef.current === 'ecosystem') {
            gsap.set(svg.querySelectorAll('.af-hulls, .af-bridges, .af-bg-posts, .af-live-wires'), {
              opacity: 1,
            });
            applyRef.current(modelRef.current.ecosystem.pos, modelRef.current.ecosystem.pins);
          }
        }
      }
      setIntroHeroId(null);
      if (clearCaption && captionTimerRef.current) {
        window.clearTimeout(captionTimerRef.current);
        captionTimerRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (captionTimerRef.current) window.clearTimeout(captionTimerRef.current);
    };
  }, []);

  // Announce newly submitted live user signals cleanly
  useEffect(() => {
    if (userSubmissions.length > prevSubCountRef.current) {
      const latest = userSubmissions[0];
      if (latest) {
        markTouched(false);
        const stLabel = STATE_LABELS[latest.verificationState];
        setLiveMessage(
          `Added ${PLATFORM_BADGE[latest.targetPlatform]} signal (${latest.targetAuthor}) to the live map as ${stLabel} (${Math.round(latest.confidence * 100)}%).`
        );
      }
    }
    prevSubCountRef.current = userSubmissions.length;
  }, [userSubmissions, markTouched]);

  /* ── Effective active spotlight (hover > focus > keyboard > intro hero) ── */
  const effectiveActive: AiFocus = useMemo(() => {
    if (hover) return hover;
    if (focus) return focus;
    if (kbdSignalId && visibleIds.has(kbdSignalId)) return { kind: 'signal', id: kbdSignalId };
    if (introHeroId) return { kind: 'case', id: introHeroId };
    return null;
  }, [hover, focus, kbdSignalId, visibleIds, introHeroId]);

  const litSignals = useMemo<Set<string> | null>(() => {
    if (effectiveActive) {
      if (effectiveActive.kind === 'case') {
        const list = model.signalsByCase.get(effectiveActive.id) ?? [];
        return new Set(list.map((s) => s.id));
      }
      if (effectiveActive.kind === 'signal') {
        const sig = model.signalById.get(effectiveActive.id);
        if (!sig) return null;
        const set = new Set<string>([sig.id]);
        for (const sib of model.signalsByCase.get(sig.caseId) ?? []) {
          set.add(sib.id);
        }
        return set;
      }
      if (effectiveActive.kind === 'submission') {
        const sub = userSubmissions.find((s) => s.id === effectiveActive.id);
        if (!sub) return null;
        return new Set((model.signalsByCase.get(sub.caseId) ?? []).map((s) => s.id));
      }
      if (effectiveActive.kind === 'finding' && spotlightSignalIds) {
        return spotlightSignalIds;
      }
    }
    if (spotlightSignalIds) return spotlightSignalIds;
    if (vigieOn && !effectiveActive) {
      return new Set(
        atlas.signals.filter((s) => s.vigieStatus !== 'none').map((s) => s.id)
      );
    }
    return null;
  }, [effectiveActive, model, spotlightSignalIds, vigieOn, atlas.signals, userSubmissions]);

  const litCases = useMemo<Set<string> | null>(() => {
    if (effectiveActive) {
      if (effectiveActive.kind === 'case') return new Set([effectiveActive.id]);
      if (effectiveActive.kind === 'signal') {
        const sig = model.signalById.get(effectiveActive.id);
        if (!sig) return null;
        return new Set<string>([sig.caseId]);
      }
      if (effectiveActive.kind === 'submission') {
        const sub = userSubmissions.find((s) => s.id === effectiveActive.id);
        return sub ? new Set<string>([sub.caseId]) : null;
      }
    }
    if (litSignals) {
      const cases = new Set<string>();
      litSignals.forEach((id) => {
        const s = model.signalById.get(id);
        if (s) cases.add(s.caseId);
      });
      return cases;
    }
    return null;
  }, [effectiveActive, litSignals, model]);

  // Botanical Radial Bloom layout whenever user focuses a story or signal in Open Field mode
  const bloomCaseId = useMemo(() => {
    if (mode !== 'ecosystem' || !focus) return null;
    if (focus.kind === 'case') return focus.id;
    if (focus.kind === 'signal') return model.signalById.get(focus.id)?.caseId ?? null;
    return null;
  }, [mode, focus, model.signalById]);

  const bloom = useMemo<BloomLayout | null>(() => {
    if (!bloomCaseId) return null;
    const cm = caseMap.get(bloomCaseId);
    if (!cm) return null;
    const caseSigsAll = model.signalsByCase.get(bloomCaseId) ?? [];
    const visSigs = caseSigsAll.filter((s) => visibleIds.has(s.id));
    const useSigs = visSigs.length > 0 ? visSigs : caseSigsAll;
    const center =
      customEcoPinsRef.current.get(bloomCaseId) ??
      model.ecosystem.pins.get(bloomCaseId) ?? {
        x: cm.centroidX * 1740 + 90,
        y: cm.centroidY * 1020 + 150,
      };
    return buildRadialBloomLayout(
      cm,
      useSigs,
      stateBySignalId,
      focus?.kind === 'signal' ? focus.id : null,
      center
    );
  }, [bloomCaseId, caseMap, model.signalsByCase, model.ecosystem.pins, visibleIds, stateBySignalId, focus]);

  /* ── Persistent Ambient Open-Field Bridges (rich multi-spoke web at rest, 0 clutter during Bloom) ── */
  const ambientWires = useMemo<WireSpec[]>(() => {
    if (bloom || focus?.kind === 'signal') return [];
    const out: WireSpec[] = [];
    const perCaseCount = new Map<string, number>();

    const score = (s: AiSignalItem) => {
      const st = stateBySignalId.get(s.id) ?? 'unverified_ai';
      const stateBonus =
        st === 'contested' ? 50 : st === 'consensus' ? 42 : st === 'unverified_ai' ? 22 : 10;
      const relBonus =
        s.relation === 'TWISTED_IT'
          ? 44
          : s.relation === 'CALLS_IT_OUT'
            ? 36
            : s.relation === 'SAME_STORY'
              ? 26
              : s.disputed
                ? 28
                : s.labeled
                  ? 14
                  : 6;
      return stateBonus + relBonus + Math.log10(Math.max(10, s.impactScore));
    };

    const ranked = atlas.signals
      .filter((s) => visibleIds.has(s.id))
      .slice()
      .sort((a, b) => score(b) - score(a));

    const maxPerCase = 4;
    for (let i = 0; i < ranked.length && out.length < 44; i++) {
      const s = ranked[i];
      const st = stateBySignalId.get(s.id) ?? 'unverified_ai';
      const cCount = perCaseCount.get(s.caseId) ?? 0;
      if (cCount >= maxPerCase) continue;

      perCaseCount.set(s.caseId, cCount + 1);
      out.push({
        key: `amb:${s.id}`,
        signalId: s.id,
        from: `pin:${s.caseId}`,
        to: `node:${s.id}`,
        state: st,
        relation: s.relation,
        curve: (cCount % 2 === 0 ? -1 : 1) * (0.14 + cCount * 0.03),
        ambient: true,
        clickable: true,
      });
    }

    return out;
  }, [atlas.signals, visibleIds, stateBySignalId, bloom, focus?.kind]);

  /* ── Active Focused / Hovered / Vigie / User-Submission Animated Wires ── */
  const activeWires = useMemo<WireSpec[]>(() => {
    const out: WireSpec[] = [];
    const seen = new Set<string>();
    const pushWire = (spec: WireSpec) => {
      if (seen.has(spec.key)) return;
      seen.add(spec.key);
      out.push(spec);
    };

    // Always include live user submission wires so newly fed signals glow live on the map
    userSubmissions.forEach((sub, idx) => {
      pushWire({
        key: `subwire:${sub.id}`,
        from: `sub:${sub.id}`,
        to: `pin:${sub.caseId}`,
        state: sub.verificationState,
        curve: idx % 2 === 0 ? -0.2 : 0.2,
      });
    });

    if (bloom) return out;

    const priorityScore = (s: AiSignalItem) =>
      (s.relation === 'TWISTED_IT'
        ? 40
        : s.relation === 'CALLS_IT_OUT'
          ? 32
          : s.disputed
            ? 26
            : s.labeled
              ? 14
              : 0) + Math.log10(Math.max(10, s.impactScore));

    if (effectiveActive?.kind === 'signal') {
      const sig = model.signalById.get(effectiveActive.id);
      if (sig && visibleIds.has(sig.id)) {
        const sigState = stateBySignalId.get(sig.id) ?? 'unverified_ai';
        // Single clean animated bridge between the story beacon and the focused signal — zero overlapping spider-web curves
        pushWire({
          key: `focus:${sig.caseId}->${sig.id}:${sigState}`,
          signalId: sig.id,
          from: `pin:${sig.caseId}`,
          to: `node:${sig.id}`,
          state: sigState,
          relation: sig.relation,
          curve: -0.2,
        });
      }
      return out;
    }

    if (effectiveActive?.kind === 'case') {
      const list = (model.signalsByCase.get(effectiveActive.id) ?? [])
        .filter((s) => visibleIds.has(s.id))
        .sort((a, b) => priorityScore(b) - priorityScore(a))
        .slice(0, 6);
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const st = stateBySignalId.get(s.id) ?? 'unverified_ai';
        pushWire({
          key: `case:${effectiveActive.id}->${s.id}:${st}`,
          signalId: s.id,
          from: `pin:${effectiveActive.id}`,
          to: `node:${s.id}`,
          state: st,
          relation: s.relation,
          curve: (i % 2 === 0 ? -1 : 1) * (0.14 + (i % 3) * 0.04),
        });
      }
      return out;
    }

    if (effectiveActive?.kind === 'finding' && spotlightSignalIds) {
      const list = atlas.signals
        .filter((s) => spotlightSignalIds.has(s.id) && visibleIds.has(s.id))
        .sort((a, b) => priorityScore(b) - priorityScore(a))
        .slice(0, 14);
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const st = stateBySignalId.get(s.id) ?? 'unverified_ai';
        pushWire({
          key: `find:${effectiveActive.id}->${s.id}:${st}`,
          signalId: s.id,
          from: `pin:${s.caseId}`,
          to: `node:${s.id}`,
          state: st,
          relation: s.relation,
          curve: i % 2 === 0 ? -0.16 : 0.16,
        });
      }
      return out;
    }

    if (vigieOn) {
      const vSigs = atlas.signals.filter((s) => s.vigieStatus !== 'none' && visibleIds.has(s.id));
      for (let i = 0; i < vSigs.length; i++) {
        const s = vSigs[i];
        const isPromoted = s.vigieStatus === 'promoted';
        pushWire({
          key: `vigie:${mode}:${s.id}`,
          signalId: s.id,
          from: mode === 'triage' ? `conf:${s.id}` : `pin:${s.caseId}`,
          to: `node:${s.id}`,
          state: isPromoted ? 'consensus' : 'contested',
          relation: s.relation,
          curve: isPromoted ? -0.2 : 0.22,
        });
      }
    }

    return out;
  }, [
    effectiveActive,
    model,
    visibleIds,
    spotlightSignalIds,
    atlas.signals,
    vigieOn,
    mode,
    stateBySignalId,
    userSubmissions,
  ]);

  const arcSig = useMemo(
    () =>
      `${mode}:${vigieOn ? 1 : 0}:${bloom?.caseId ?? 'none'}:${activeWires.map((a) => a.key).join(',')}:${ambientWires.length}`,
    [activeWires, ambientWires.length, mode, vigieOn, bloom?.caseId]
  );

  /* ── Coordinate transforms (screen <-> SVG world) ── */
  const toSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0, s: 1 };
    const r = svg.getBoundingClientRect();
    const v = viewRef.current;
    const s = Math.max(v.w / Math.max(1, r.width), v.h / Math.max(1, r.height));
    return {
      x: v.x - (r.width * s - v.w) / 2 + (clientX - r.left) * s,
      y: v.y - (r.height * s - v.h) / 2 + (clientY - r.top) * s,
      s,
    };
  }, []);

  const svgToWrap = useCallback((wx: number, wy: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const r = svg.getBoundingClientRect();
    const v = viewRef.current;
    const s = Math.max(v.w / Math.max(1, r.width), v.h / Math.max(1, r.height));
    return {
      x: (wx - (v.x - (r.width * s - v.w) / 2)) / s,
      y: (wy - (v.y - (r.height * s - v.h) / 2)) / s,
    };
  }, []);

  /* ── Imperative DOM updates (zero React re-renders during drag/morph/flight) ── */
  const drawWires = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const pos = posRef.current;
    const pins = pinRef.current;
    const subs = subPosRef.current;
    const tm = triageMetricsRef.current;

    const resolveEndpoint = (ref: string): AiPoint | null => {
      if (ref.startsWith('node:')) return pos.get(ref.slice(5)) ?? null;
      if (ref.startsWith('pin:')) {
        const p = pins.get(ref.slice(4));
        return p ? { x: p.x, y: p.y - 12 } : null;
      }
      if (ref.startsWith('sub:')) {
        return subs.get(ref.slice(4)) ?? null;
      }
      if (ref.startsWith('conf:') && tm) {
        const id = ref.slice(5);
        const s = model.signalById.get(id);
        const cur = pos.get(id);
        if (!s || !cur) return null;
        return { x: tm.plotLeft + s.confidence * tm.plotWidth, y: cur.y };
      }
      return null;
    };

    const pathByKey = new Map<string, SVGPathElement>();

    svg.querySelectorAll<SVGPathElement>('[data-wire-from]').forEach((el) => {
      const a = resolveEndpoint(el.dataset.wireFrom ?? '');
      const b = resolveEndpoint(el.dataset.wireTo ?? '');
      if (!a || !b) {
        el.setAttribute('d', '');
        return;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 2) {
        el.setAttribute('d', '');
        return;
      }
      const curve = Number(el.dataset.wireCurve ?? '-0.18');
      const offset = Math.max(-92, Math.min(92, dist * curve));
      const nx = -dy / dist;
      const ny = dx / dist;
      const cx = (a.x + b.x) * 0.5 + nx * offset;
      const cy = (a.y + b.y) * 0.5 + ny * offset;
      el.setAttribute(
        'd',
        `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
      );
      if (el.dataset.wireKey) pathByKey.set(el.dataset.wireKey, el);
    });

    // Position midpoint red fracture crosses for contested wires
    svg.querySelectorAll<SVGGElement>('[data-fracture-for]').forEach((g) => {
      const key = g.dataset.fractureFor ?? '';
      const p =
        pathByKey.get(key) ??
        svg.querySelector<SVGPathElement>(`[data-wire-key="${CSS.escape(key)}"]`);
      if (!p) {
        g.setAttribute('opacity', '0');
        return;
      }
      const L = p.getTotalLength();
      if (L < 12) {
        g.setAttribute('opacity', '0');
        return;
      }
      const mid = p.getPointAtLength(L * 0.5);
      g.setAttribute('transform', `translate(${mid.x.toFixed(1)},${mid.y.toFixed(1)})`);
      g.setAttribute('opacity', '1');
    });

    // Position static midpoint beads immediately (live ticker animates them along the path)
    svg.querySelectorAll<SVGCircleElement>('[data-bead-for]').forEach((c) => {
      const p = pathByKey.get(c.dataset.beadFor ?? '');
      if (!p) {
        c.setAttribute('opacity', '0');
        return;
      }
      const L = p.getTotalLength();
      if (L < 12) {
        c.setAttribute('opacity', '0');
        return;
      }
      if (reduceMotion()) {
        const pt = p.getPointAtLength(L * 0.5);
        c.setAttribute('cx', pt.x.toFixed(1));
        c.setAttribute('cy', pt.y.toFixed(1));
        c.setAttribute('opacity', '1');
      }
    });
  }, [model.signalById]);

  const apply = useCallback(
    (pos: Map<string, AiPoint>, pins: Map<string, AiPoint>) => {
      const svg = svgRef.current;
      if (!svg) return;
      posRef.current = pos;
      pinRef.current = pins;

      svg.querySelectorAll<SVGGElement>('[data-node]').forEach((g) => {
        const p = pos.get(g.dataset.node!);
        if (p) g.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`);
      });

      svg.querySelectorAll<SVGGElement>('[data-pin]').forEach((g) => {
        const p = pins.get(g.dataset.pin!);
        if (p) g.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`);
      });

      drawWires();
      syncFocusCalloutRef.current();
      syncMiniCardsRef.current();
    },
    [drawWires]
  );
  applyRef.current = apply;

  const setView = useCallback((b: AiBox) => {
    viewRef.current = b;
    const svg = svgRef.current;
    if (!svg) return;
    svg.setAttribute(
      'viewBox',
      `${b.x.toFixed(2)} ${b.y.toFixed(2)} ${b.w.toFixed(2)} ${b.h.toFixed(2)}`
    );
    const r = svg.getBoundingClientRect();
    const s = r.width && r.height ? Math.min(r.width / b.w, r.height / b.h) : 1;
    const inv = Math.max(0.84, Math.min(2.6, 0.72 / Math.max(0.2, s)));
    if (Math.abs(inv - invRef.current) > 0.015) {
      invRef.current = inv;
      svg.style.setProperty('--inv', inv.toFixed(2));
    }
    const nextZoomedIn = b.w < 980;
    if (nextZoomedIn !== zoomedInRef.current) {
      zoomedInRef.current = nextZoomedIn;
      setZoomedIn(nextZoomedIn);
    }
    syncFocusCalloutRef.current();
    syncMiniCardsRef.current();
  }, []);

  const camera = useCallback(
    (to: AiBox, duration = 0.65) => {
      camAnimRef.current?.kill();
      const v0 = { ...viewRef.current };
      const k = { t: 0 };
      const d = reduceMotion() ? 0 : duration;
      if (d <= 0) {
        setView(to);
        return null;
      }
      const tw = gsap.to(k, {
        t: 1,
        duration: d,
        ease: 'power3.inOut',
        onUpdate: () =>
          setView({
            x: v0.x + (to.x - v0.x) * k.t,
            y: v0.y + (to.y - v0.y) * k.t,
            w: v0.w + (to.w - v0.w) * k.t,
            h: v0.h + (to.h - v0.h) * k.t,
          }),
      });
      camAnimRef.current = tw;
      return tw;
    },
    [setView]
  );

  const getFramed = useCallback(
    (
      box: AiBox,
      bInset = insetsRef.current.bottom,
      lInset = insetsRef.current.left,
      tInset = insetsRef.current.top
    ) => {
      const wrap = wrapRef.current;
      const W = wrap?.clientWidth || 1200;
      const H = wrap?.clientHeight || 640;
      return frameBox(box, W, H, lInset, 0, bInset, tInset);
    },
    []
  );

  /* ── Smooth GSAP Morph: move every node, pin, and camera as one gesture ── */
  const travel = useCallback(
    (
      target: AiModeLayout,
      opts: {
        from?: Map<string, AiPoint>;
        fromPins?: Map<string, AiPoint>;
        duration?: number;
        moveCamera?: boolean;
      } = {}
    ) => {
      const from = opts.from ?? new Map(posRef.current);
      const fromPins = opts.fromPins ?? new Map(pinRef.current);
      animRef.current?.kill();
      camAnimRef.current?.kill();

      const moveCamera = opts.moveCamera !== false;
      const v0 = { ...viewRef.current };
      const v1 = moveCamera
        ? getFramed(target.bounds, insetsRef.current.bottom, insetsRef.current.left)
        : v0;
      if (moveCamera) fitWRef.current = v1.w;

      const d = reduceMotion() ? 0 : (opts.duration ?? 0.95);
      const lerp = (a: AiPoint | undefined, b: AiPoint, t: number): AiPoint =>
        a ? { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } : b;

      const k = { t: 0 };
      const step = () => {
        const pos = new Map<string, AiPoint>();
        target.pos.forEach((p, id) => pos.set(id, lerp(from.get(id), p, k.t)));
        const pins = new Map<string, AiPoint>();
        target.pins.forEach((p, id) => pins.set(id, lerp(fromPins.get(id), p, k.t)));
        apply(pos, pins);
        if (moveCamera) {
          setView({
            x: v0.x + (v1.x - v0.x) * k.t,
            y: v0.y + (v1.y - v0.y) * k.t,
            w: v0.w + (v1.w - v0.w) * k.t,
            h: v0.h + (v1.h - v0.h) * k.t,
          });
        }
      };

      if (d <= 0) {
        k.t = 1;
        step();
        return gsap.timeline();
      }

      const tl = gsap.timeline().to(k, {
        t: 1,
        duration: d,
        ease: 'power3.inOut',
        onUpdate: step,
        onComplete: step,
      });
      animRef.current = tl;
      return tl;
    },
    [apply, getFramed, setView]
  );

  /* ── 1. Choreographed Opening Sequence (Interruptible + prefers-reduced-motion safe) ── */
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || !model) return;
    mountedRef.current = true;
    prevModeRef.current = modeRef.current;
    prevVigieRef.current = vigieOn;

    const eco = model.ecosystem;
    const initLayout = modeRef.current === 'ecosystem' ? eco : activeLayoutRef.current;
    const v = getFramed(initLayout.bounds, insetsRef.current.bottom, insetsRef.current.left);
    fitWRef.current = v.w;
    setView(v);

    const isTriageStart = modeRef.current === 'triage';
    gsap.set(svg.querySelectorAll('.af-triage-layer'), { opacity: isTriageStart ? 1 : 0 });
    gsap.set(svg.querySelectorAll('.af-hulls, .af-bridges, .af-bg-posts, .af-live-wires'), {
      opacity: isTriageStart ? 0 : 1,
    });

    const hero = eco.hulls.find((h) => h.hero) ?? eco.hulls[0];

    const spotlightHero = () => {
      if (!hero || touchedRef.current || modeRef.current !== 'ecosystem') return;
      setIntroHeroId(hero.id);
    };

    const releaseHero = () => {
      if (touchedRef.current) return;
      setIntroHeroId(null);
    };

    if (reduceMotion() || isTriageStart) {
      apply(initLayout.pos, initLayout.pins);
      if (!isTriageStart) {
        spotlightHero();
        captionTimerRef.current = window.setTimeout(releaseHero, 4500);
      }
      return;
    }

    const startPos = new Map<string, AiPoint>();
    atlas.signals.forEach((s) => {
      const pin = eco.pins.get(s.caseId) ?? { x: 920, y: 580 };
      startPos.set(s.id, { x: pin.x, y: pin.y + 38 });
    });
    apply(startPos, eco.pins);

    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      tl.from(
        '.af-pin',
        { opacity: 0, duration: 0.4, stagger: 0.05, ease: 'power3.out', clearProps: 'opacity' },
        0
      )
        .add(travel(eco, { from: startPos, fromPins: eco.pins, duration: 1.15 }), 0.1)
        .from('.af-bg-posts', { opacity: 0, duration: 0.6, ease: 'power2.out' }, 0.45)
        .from('.af-bridges', { opacity: 0, duration: 0.65, ease: 'power2.out' }, 0.6)
        .from('.af-hulls', { opacity: 0, duration: 0.7, ease: 'power2.out' }, 0.7)
        .from('.af-live-wires', { opacity: 0, duration: 0.75, ease: 'power2.out' }, 0.85)
        .call(spotlightHero, undefined, 1.35)
        .call(releaseHero, undefined, 5.6);
      introTlRef.current = tl;
    }, svg.parentElement!);

    return () => {
      introTlRef.current?.kill();
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  /* ── 2. Self-Drawing GSAP Arcs + Continuous Traveling Emerald Consensus Signal Beads ── */
  useLayoutEffect(() => {
    drawWires();
    const svg = svgRef.current;
    if (!svg) return;

    // Self-draw newly focused active arcs (skip during active layout morph to avoid stale length clip)
    const activePaths = svg.querySelectorAll<SVGPathElement>('.af-arcs .af-wire');
    if (activePaths.length) {
      gsap.killTweensOf(activePaths);
      if (reduceMotion() || animRef.current?.isActive()) {
        gsap.set(activePaths, { clearProps: 'strokeDasharray,strokeDashoffset' });
      } else {
        activePaths.forEach((p, idx) => {
          // Only draw non-marching solid/contested wires with strokeDashoffset; let CSS dashflow animate unverified_ai
          if (p.classList.contains('state-unverified_ai')) {
            gsap.set(p, { clearProps: 'strokeDasharray,strokeDashoffset' });
            return;
          }
          const L = p.getTotalLength();
          if (!L) return;
          gsap.fromTo(
            p,
            { strokeDasharray: L, strokeDashoffset: L },
            {
              strokeDashoffset: 0,
              duration: 0.6,
              delay: Math.min(0.16, idx * 0.02),
              ease: 'power2.inOut',
              onComplete: () => {
                gsap.set(p, { clearProps: 'strokeDasharray,strokeDashoffset' });
              },
            }
          );
        });
      }
    }

    // Continuous smooth traveling bead along every visible Consensus wire (Open Field + Bloom)
    beadTweenRef.current?.kill();
    const beads = Array.from(svg.querySelectorAll<SVGCircleElement>('[data-bead-for]'));
    if (!beads.length || reduceMotion()) return;

    const ticker = { t: 0 };
    beadTweenRef.current = gsap.to(ticker, {
      t: 1,
      duration: 2.3,
      repeat: -1,
      ease: 'none',
      onUpdate: () => {
        for (let i = 0; i < beads.length; i++) {
          const bead = beads[i];
          const key = bead.dataset.beadFor;
          if (!key) continue;
          const path = svg.querySelector<SVGPathElement>(`[data-wire-key="${CSS.escape(key)}"]`);
          if (!path) continue;
          const L = path.getTotalLength();
          if (L < 12) {
            bead.setAttribute('opacity', '0');
            continue;
          }
          const phase = (ticker.t + (i * 0.27)) % 1;
          const pt = path.getPointAtLength(phase * L);
          bead.setAttribute('cx', pt.x.toFixed(1));
          bead.setAttribute('cy', pt.y.toFixed(1));
          const edgeAlpha = Math.min(1, phase * 8, (1 - phase) * 8);
          bead.setAttribute('opacity', edgeAlpha.toFixed(2));
        }
      },
    });

    return () => {
      beadTweenRef.current?.kill();
    };
  }, [arcSig, drawWires, bloom]);

  /* ── 3. Smooth GSAP Morph: Open Field <-> Triage Lanes ── */
  useEffect(() => {
    const svg = svgRef.current;
    if (!mountedRef.current || !svg || prevModeRef.current === mode) return;
    prevModeRef.current = mode;
    markTouched(false);

    const target = mode === 'ecosystem' ? model.ecosystem : triageLayout;
    const ecoLayers = svg.querySelectorAll('.af-hulls, .af-bridges, .af-bg-posts, .af-live-wires');
    const triageLayer = svg.querySelectorAll('.af-triage-layer');
    gsap.killTweensOf(ecoLayers);
    gsap.killTweensOf(triageLayer);

    if (mode === 'triage') {
      gsap.to(ecoLayers, { opacity: 0, duration: reduceMotion() ? 0 : 0.26, ease: 'power2.out' });
      travel(target, { duration: 0.92 });
      gsap.to(triageLayer, {
        opacity: 1,
        duration: reduceMotion() ? 0 : 0.36,
        delay: reduceMotion() ? 0 : 0.42,
        ease: 'power2.out',
      });
    } else {
      gsap.to(triageLayer, { opacity: 0, duration: reduceMotion() ? 0 : 0.22, ease: 'power2.out' });
      travel(target, { duration: 0.92 });
      gsap.to(ecoLayers, {
        opacity: 1,
        duration: reduceMotion() ? 0 : 0.42,
        delay: reduceMotion() ? 0 : 0.52,
        ease: 'power2.out',
      });
    }
  }, [mode, model, triageLayout, travel, markTouched]);

  /* ── 3B. Botanical Radial Bloom Choreography (Interruptible GSAP Morph in/out of Story Sectors) ── */
  useEffect(() => {
    if (!mountedRef.current || mode !== 'ecosystem') return;
    const nextCaseId = bloom?.caseId ?? null;
    const prevCaseId = prevBloomCaseIdRef.current;
    prevBloomCaseIdRef.current = nextCaseId;

    if (bloom) {
      const targetPos = new Map<string, AiPoint>(posRef.current);
      // Snap non-bloom nodes back toward their resting field coordinates if switching directly between stories
      if (prevCaseId && prevCaseId !== bloom.caseId) {
        model.ecosystem.pos.forEach((p, id) => {
          targetPos.set(id, customEcoPosRef.current.get(id) ?? p);
        });
      }
      bloom.leaves.forEach((leaf) => {
        targetPos.set(leaf.signal.id, { x: leaf.x, y: leaf.y });
      });
      const targetPins = new Map<string, AiPoint>(model.ecosystem.pins);
      customEcoPinsRef.current.forEach((p, id) => targetPins.set(id, p));
      targetPins.set(bloom.caseId, bloom.center);

      const bloomModeLayout: AiModeLayout = {
        pos: targetPos,
        pins: targetPins,
        hulls: model.ecosystem.hulls,
        bounds: bloom.bounds,
      };
      // Only move camera cleanly on initial story entry or switch (not while stepping leaves inside the same bloom)
      travel(bloomModeLayout, {
        duration: prevCaseId === bloom.caseId ? 0.25 : 0.68,
        moveCamera: prevCaseId !== bloom.caseId,
      });
    } else if (prevCaseId) {
      // Morph cleanly back from Radial Bloom to the Open Field (preserving custom dragged spots)
      const restoredPos = new Map<string, AiPoint>(model.ecosystem.pos);
      customEcoPosRef.current.forEach((p, id) => restoredPos.set(id, p));
      const restoredPins = new Map<string, AiPoint>(model.ecosystem.pins);
      customEcoPinsRef.current.forEach((p, id) => restoredPins.set(id, p));
      travel(
        {
          pos: restoredPos,
          pins: restoredPins,
          hulls: model.ecosystem.hulls,
          bounds: model.ecosystem.bounds,
        },
        { duration: 0.62, moveCamera: true }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bloom?.caseId, mode]);

  /* ── 3C. Reset dragged node positions when user triggers Reset ── */
  useEffect(() => {
    if (resetNonce === prevResetNonceRef.current || !mountedRef.current) return;
    prevResetNonceRef.current = resetNonce;
    customEcoPosRef.current.clear();
    customEcoPinsRef.current.clear();
    if (mode === 'ecosystem' && !bloom) {
      travel(model.ecosystem, { duration: 0.65, moveCamera: true });
    }
  }, [resetNonce, mode, bloom, model.ecosystem, travel]);
  useEffect(() => {
    if (!mountedRef.current) return;
    const vigieChanged = prevVigieRef.current !== vigieOn;
    prevVigieRef.current = vigieOn;

    if (vigieChanged) {
      markTouched(false);
    }

    if (mode === 'triage') {
      if (draggingRailRef.current) {
        apply(triageLayout.pos, triageLayout.pins);
      } else {
        travel(triageLayout, {
          duration: vigieChanged ? 0.78 : 0.35,
          moveCamera: false,
        });
      }
    }
  }, [triageLayout, mode, vigieOn, apply, travel, markTouched]);

  /* ── 5. Imperative class & Verification State rings on 220 signal marks ── */
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const selSignalId = focus?.kind === 'signal' ? focus.id : null;
    const hovSignalId = hover?.kind === 'signal' ? hover.id : kbdSignalId;

    svg.querySelectorAll<SVGGElement>('[data-node]').forEach((g) => {
      const id = g.dataset.node!;
      const off = !visibleIds.has(id);
      const isLit = !litSignals || litSignals.has(id);
      const st = stateBySignalId.get(id) ?? 'unverified_ai';
      const sig = model.signalById.get(id);

      g.classList.toggle('af-off', off);
      g.classList.toggle('af-faint', !off && Boolean(litSignals && !isLit));
      g.classList.toggle('lit', !off && Boolean(litSignals && isLit));
      g.classList.toggle('sel', id === selSignalId);
      g.classList.toggle('hov', id === hovSignalId && id !== selSignalId);
      g.classList.toggle('state-uncertain', st === 'uncertain');
      g.classList.toggle('state-consensus', st === 'consensus');
      g.classList.toggle('state-contested', st === 'contested');

      const showConsensusRing =
        (id === selSignalId && st === 'consensus') ||
        (vigieOn && sig?.vigieStatus === 'promoted' && st === 'consensus');
      const showContestedCage =
        (id === selSignalId && st === 'contested') ||
        (vigieOn && sig?.vigieStatus === 'sybil_blocked' && st === 'contested');

      const consEl = g.querySelector<SVGGElement>('[data-state-ring="consensus"]');
      const contEl = g.querySelector<SVGGElement>('[data-state-ring="contested"]');
      if (consEl) consEl.style.display = showConsensusRing ? '' : 'none';
      if (contEl) contEl.style.display = showContestedCage ? '' : 'none';
    });
  }, [visibleIds, litSignals, focus, hover, kbdSignalId, vigieOn, stateBySignalId, model.signalById]);

  /* ── 6. Camera Framing on Focus, Fit, and Bottom Deck / Findings Inset Changes ── */
  const frameFocusedTarget = useCallback(
    (targetFocus: NonNullable<AiFocus>, bInset: number, lInset: number, duration = 0.62) => {
      if (modeRef.current === 'triage') {
        camera(getFramed(activeLayoutRef.current.bounds, bInset, lInset), duration);
        return;
      }

      if (targetFocus.kind === 'case') {
        const pts: AiPoint[] = [];
        const sigs = model.signalsByCase.get(targetFocus.id) ?? [];
        for (let i = 0; i < sigs.length; i++) {
          const p = posRef.current.get(sigs[i].id);
          if (p) pts.push(p);
        }
        const pin = pinRef.current.get(targetFocus.id);
        if (pin) pts.push(pin);
        if (pts.length) {
          const box = boundsOf(pts, 100, 130, 80);
          const minW = fitWRef.current * 0.36;
          if (box.w < minW) {
            const grow = (minW - box.w) * 0.5;
            box.x -= grow;
            box.w += grow * 2;
          }
          camera(getFramed(box, bInset, lInset), duration);
        }
        return;
      }

      if (targetFocus.kind === 'signal') {
        const sig = model.signalById.get(targetFocus.id);
        if (!sig) return;
        const pts: AiPoint[] = [];
        const sp = posRef.current.get(sig.id);
        const pin = pinRef.current.get(sig.caseId);
        if (sp) pts.push(sp);
        if (pin) pts.push(pin);
        if (pts.length) {
          const box = boundsOf(pts, 130, 140, 90);
          const minW = fitWRef.current * 0.34;
          if (box.w < minW) {
            const grow = (minW - box.w) * 0.5;
            box.x -= grow;
            box.w += grow * 2;
          }
          camera(getFramed(box, bInset, lInset), duration);
        }
        return;
      }

      if (targetFocus.kind === 'submission') {
        const sub = userSubmissions.find((s) => s.id === targetFocus.id);
        if (!sub) return;
        const pts: AiPoint[] = [];
        const sp = subPosRef.current.get(sub.id);
        const pin = pinRef.current.get(sub.caseId);
        if (sp) pts.push(sp);
        if (pin) pts.push(pin);
        if (pts.length) {
          const box = boundsOf(pts, 130, 140, 90);
          const minW = fitWRef.current * 0.34;
          if (box.w < minW) {
            const grow = (minW - box.w) * 0.5;
            box.x -= grow;
            box.w += grow * 2;
          }
          camera(getFramed(box, bInset, lInset), duration);
        }
        return;
      }

      if (targetFocus.kind === 'finding' && spotlightSignalIds) {
        const pts: AiPoint[] = [];
        spotlightSignalIds.forEach((id) => {
          const p = posRef.current.get(id);
          if (p) pts.push(p);
        });
        if (pts.length) {
          const box = boundsOf(pts, 90, 120, 80);
          const minW = fitWRef.current * 0.45;
          if (box.w < minW) {
            const grow = (minW - box.w) * 0.5;
            box.x -= grow;
            box.w += grow * 2;
          }
          camera(getFramed(box, bInset, lInset), duration);
        }
      }
    },
    [camera, getFramed, model, spotlightSignalIds, userSubmissions]
  );

  useEffect(() => {
    if (!mountedRef.current || !focus) return;
    markTouched(false);
    // When Open Field radial bloom owns camera framing for case/signal focus, skip competing frameFocusedTarget
    if (modeRef.current === 'ecosystem' && (focus.kind === 'case' || focus.kind === 'signal')) {
      return;
    }
    frameFocusedTarget(
      focus,
      effectiveBottomInset,
      leftInset,
      focus.kind === 'signal' ? 0.62 : 0.65
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  // Reframe cleanly when bottom deck/pill opens/closes or findings drawer/viewport insets change
  useEffect(() => {
    if (!mountedRef.current) return;
    const bottomChanged = prevBottomInsetRef.current !== effectiveBottomInset;
    const leftChanged = prevLeftInsetRef.current !== leftInset;
    const topChanged = prevTopInsetRef.current !== topInset;
    prevBottomInsetRef.current = effectiveBottomInset;
    prevLeftInsetRef.current = leftInset;
    prevTopInsetRef.current = topInset;
    if (!bottomChanged && !leftChanged && !topChanged) return;
    if (bloom) {
      camera(getFramed(bloom.bounds, effectiveBottomInset, leftInset, topInset), 0.45);
      return;
    }
    if (!focus) {
      const targetBox = getFramed(
        activeLayoutRef.current.bounds,
        effectiveBottomInset,
        leftInset,
        topInset
      );
      fitWRef.current = targetBox.w;
      camera(targetBox, 0.5);
    } else {
      frameFocusedTarget(focus, effectiveBottomInset, leftInset, 0.5);
    }
  }, [effectiveBottomInset, leftInset, topInset, focus, bloom, camera, getFramed, frameFocusedTarget]);

  // Fit button trigger
  useEffect(() => {
    if (fitNonce === 0 || !mountedRef.current) return;
    markTouched();
    const targetBox = getFramed(
      activeLayoutRef.current.bounds,
      effectiveBottomInset,
      leftInset,
      topInset
    );
    fitWRef.current = targetBox.w;
    camera(targetBox, 0.52);
  }, [fitNonce, camera, getFramed, effectiveBottomInset, leftInset, topInset, markTouched]);

  // Keep framing responsive on container resize
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      if (!mountedRef.current) return;
      const targetBox = getFramed(
        activeLayoutRef.current.bounds,
        insetsRef.current.bottom,
        insetsRef.current.left
      );
      fitWRef.current = targetBox.w;
      setView(targetBox);
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [getFramed, setView]);

  /* ── 7. Snappy Trackpad Zoom, Momentum Pan, Direct Drag on Nodes/Pins & Triage Rails ── */
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camAnimRef.current?.kill();
      markTouched();
      const p = toSvg(e.clientX, e.clientY);
      const v = viewRef.current;
      // Snappy response for both macOS trackpad pinch (ctrlKey) and scroll zoom
      const factor = e.ctrlKey ? Math.exp(e.deltaY * 0.011) : Math.exp(e.deltaY * 0.0038);
      const w = Math.max(240, Math.min(4600, v.w * factor));
      const h = (v.h * w) / v.w;
      setView({
        x: p.x - ((p.x - v.x) * w) / v.w,
        y: p.y - ((p.y - v.y) * h) / v.h,
        w,
        h,
      });
    };

    let panDrag: {
      x: number;
      y: number;
      v: AiBox;
      s: number;
      pointerId: number;
      moved: boolean;
      history: { x: number; y: number; t: number }[];
    } | null = null;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      camAnimRef.current?.kill();
      const targetEl = e.target as Element;

      const railEl = targetEl.closest<SVGGElement>('[data-rail]');
      if (railEl && modeRef.current === 'triage' && triageMetricsRef.current) {
        const which = railEl.dataset.rail as 'low' | 'high';
        e.stopPropagation();
        markTouched();
        draggingRailRef.current = { which, pointerId: e.pointerId };
        setDraggingRail(which);
        svg.setPointerCapture(e.pointerId);
        svg.classList.add('af-dragging-rail');
        return;
      }

      // Direct manipulation: drag any signal node or story beacon 1:1 in Open Field rest state
      if (modeRef.current === 'ecosystem' && !prevBloomCaseIdRef.current) {
        const nodeEl = targetEl.closest<SVGGElement>('[data-node]');
        if (nodeEl && nodeEl.dataset.node) {
          const id = nodeEl.dataset.node;
          const cur = posRef.current.get(id);
          if (cur) {
            const ptr = toSvg(e.clientX, e.clientY);
            draggingEntityRef.current = {
              kind: 'node',
              id,
              pointerId: e.pointerId,
              startClientX: e.clientX,
              startClientY: e.clientY,
              committed: false,
              offsetSvgX: cur.x - ptr.x,
              offsetSvgY: cur.y - ptr.y,
              lastSvgX: cur.x,
              lastSvgY: cur.y,
            };
            return;
          }
        }
        const pinEl = targetEl.closest<SVGGElement>('[data-pin]');
        if (pinEl && pinEl.dataset.pin) {
          const id = pinEl.dataset.pin;
          const cur = pinRef.current.get(id);
          if (cur) {
            const ptr = toSvg(e.clientX, e.clientY);
            draggingEntityRef.current = {
              kind: 'pin',
              id,
              pointerId: e.pointerId,
              startClientX: e.clientX,
              startClientY: e.clientY,
              committed: false,
              offsetSvgX: cur.x - ptr.x,
              offsetSvgY: cur.y - ptr.y,
              lastSvgX: cur.x,
              lastSvgY: cur.y,
            };
            return;
          }
        }
      }

      if (targetEl.closest('[data-node],[data-pin],[data-wire-hit],[data-user-sub],[data-bloom-hit]')) return;
      panDrag = {
        x: e.clientX,
        y: e.clientY,
        v: { ...viewRef.current },
        s: toSvg(e.clientX, e.clientY).s,
        pointerId: e.pointerId,
        moved: false,
        history: [{ x: e.clientX, y: e.clientY, t: performance.now() }],
      };
    };

    const onMove = (e: PointerEvent) => {
      if (draggingEntityRef.current && draggingEntityRef.current.pointerId === e.pointerId) {
        const d = draggingEntityRef.current;
        const distPx = Math.hypot(e.clientX - d.startClientX, e.clientY - d.startClientY);
        if (!d.committed && distPx < 6) return;
        if (!d.committed) {
          d.committed = true;
          markTouched(false);
          try {
            svg.setPointerCapture(e.pointerId);
          } catch {}
          svg.classList.add('af-grabbing');
        }
        const ptr = toSvg(e.clientX, e.clientY);
        const nx = ptr.x + d.offsetSvgX;
        const ny = ptr.y + d.offsetSvgY;
        const dx = nx - d.lastSvgX;
        const dy = ny - d.lastSvgY;
        d.lastSvgX = nx;
        d.lastSvgY = ny;

        if (d.kind === 'node') {
          const nextPt = { x: nx, y: ny };
          posRef.current.set(d.id, nextPt);
          customEcoPosRef.current.set(d.id, nextPt);
          const g = svg.querySelector<SVGGElement>(`[data-node="${CSS.escape(d.id)}"]`);
          if (g) g.setAttribute('transform', `translate(${nx.toFixed(1)},${ny.toFixed(1)})`);
        } else {
          const nextPin = { x: nx, y: ny };
          pinRef.current.set(d.id, nextPin);
          customEcoPinsRef.current.set(d.id, nextPin);
          const pg = svg.querySelector<SVGGElement>(`[data-pin="${CSS.escape(d.id)}"]`);
          if (pg) pg.setAttribute('transform', `translate(${nx.toFixed(1)},${ny.toFixed(1)})`);
          // Pull child signals gently with their story pin
          const children = model.signalsByCase.get(d.id) ?? [];
          for (let i = 0; i < children.length; i++) {
            const cid = children[i].id;
            const curChild = posRef.current.get(cid);
            if (!curChild) continue;
            const shifted = { x: curChild.x + dx, y: curChild.y + dy };
            posRef.current.set(cid, shifted);
            customEcoPosRef.current.set(cid, shifted);
            const cg = svg.querySelector<SVGGElement>(`[data-node="${CSS.escape(cid)}"]`);
            if (cg) cg.setAttribute('transform', `translate(${shifted.x.toFixed(1)},${shifted.y.toFixed(1)})`);
          }
        }
        drawWires();
        syncFocusCalloutRef.current();
        syncMiniCardsRef.current();
        return;
      }

      if (draggingRailRef.current && draggingRailRef.current.pointerId === e.pointerId) {
        const tm = triageMetricsRef.current;
        if (!tm) return;
        const p = toSvg(e.clientX, e.clientY);
        const rawNorm = (p.x - tm.plotLeft) / Math.max(1, tm.plotWidth);
        const { low, high } = grayRef.current;

        if (draggingRailRef.current.which === 'low') {
          const minL = 0.15;
          const maxL = high - 0.1;
          let visLow = rawNorm;
          if (rawNorm < minL) visLow = minL - rubberband(minL - rawNorm, 0.25, 0.5);
          else if (rawNorm > maxL) visLow = maxL + rubberband(rawNorm - maxL, 0.25, 0.5);
          const clamped = Math.max(minL, Math.min(maxL, rawNorm));
          setVisualRailOverride({ low: visLow, high });
          onThresholdsChange(Number(clamped.toFixed(3)), high, true);
        } else {
          const minH = low + 0.1;
          const maxH = 0.94;
          let visHigh = rawNorm;
          if (rawNorm < minH) visHigh = minH - rubberband(minH - rawNorm, 0.25, 0.5);
          else if (rawNorm > maxH) visHigh = maxH + rubberband(rawNorm - maxH, 0.25, 0.5);
          const clamped = Math.max(minH, Math.min(maxH, rawNorm));
          setVisualRailOverride({ low, high: visHigh });
          onThresholdsChange(low, Number(clamped.toFixed(3)), true);
        }
        return;
      }

      if (!panDrag || panDrag.pointerId !== e.pointerId) return;
      if (!panDrag.moved) {
        if (Math.hypot(e.clientX - panDrag.x, e.clientY - panDrag.y) < 4) return;
        panDrag.moved = true;
        try {
          svg.setPointerCapture(e.pointerId);
        } catch {}
        svg.classList.add('af-grabbing');
      }
      const now = performance.now();
      panDrag.history.push({ x: e.clientX, y: e.clientY, t: now });
      if (panDrag.history.length > 5) panDrag.history.shift();

      const dx = (e.clientX - panDrag.x) * panDrag.s;
      const dy = (e.clientY - panDrag.y) * panDrag.s;
      if (Math.abs(dx) + Math.abs(dy) > 3) {
        markTouched();
      }
      setView({ ...panDrag.v, x: panDrag.v.x - dx, y: panDrag.v.y - dy });
    };

    const onUp = (e: PointerEvent) => {
      if (draggingEntityRef.current && draggingEntityRef.current.pointerId === e.pointerId) {
        const wasCommitted = draggingEntityRef.current.committed;
        draggingEntityRef.current = null;
        svg.classList.remove('af-grabbing');
        if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
        if (wasCommitted) {
          justDraggedRef.current = true;
          window.setTimeout(() => {
            justDraggedRef.current = false;
          }, 80);
        }
        return;
      }
      if (draggingRailRef.current && draggingRailRef.current.pointerId === e.pointerId) {
        draggingRailRef.current = null;
        setDraggingRail(null);
        setVisualRailOverride(null);
        svg.classList.remove('af-dragging-rail');
        if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
        onThresholdsChange(grayRef.current.low, grayRef.current.high, false);
        return;
      }
      if (panDrag && panDrag.pointerId === e.pointerId) {
        const hist = panDrag.history;
        const scale = panDrag.s;
        const wasMoved = panDrag.moved;
        panDrag = null;
        svg.classList.remove('af-grabbing');
        if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
        if (wasMoved) {
          justDraggedRef.current = true;
          window.setTimeout(() => {
            justDraggedRef.current = false;
          }, 80);
        }

        // Exponential momentum glide if the user flicked the canvas
        if (wasMoved && hist.length >= 2 && !reduceMotion()) {
          const oldest = hist[0];
          const newest = hist[hist.length - 1];
          const dt = (newest.t - oldest.t) / 1000;
          if (dt > 0.008 && dt < 0.16) {
            const vx = ((newest.x - oldest.x) * scale) / dt;
            const vy = ((newest.y - oldest.y) * scale) / dt;
            const speed = Math.hypot(vx, vy);
            if (speed > 140) {
              const vNow = viewRef.current;
              const projX = Math.max(-480, Math.min(480, vx * 0.14));
              const projY = Math.max(-480, Math.min(480, vy * 0.14));
              camera({ ...vNow, x: vNow.x - projX, y: vNow.y - projY }, 0.42);
            }
          }
        }
      }
    };

    svg.addEventListener('wheel', onWheel, { passive: false });
    svg.addEventListener('pointerdown', onDown);
    svg.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      svg.removeEventListener('wheel', onWheel);
      svg.removeEventListener('pointerdown', onDown);
      svg.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [camera, drawWires, markTouched, model.signalsByCase, onThresholdsChange, setView, toSvg]);

  /* ── 8. Hover preview card positioning + Focused on-map callout pill sync ── */
  const focusedSigObj =
    focus?.kind === 'signal' && mode === 'ecosystem'
      ? model.signalById.get(focus.id) ?? null
      : null;

  const syncFocusCallout = useCallback(() => {
    const el = focusCalloutRef.current;
    const wrap = wrapRef.current;
    if (!el || !wrap || !focusedSigObj) return;
    const sp = posRef.current.get(focusedSigObj.id);
    const pin = pinRef.current.get(focusedSigObj.caseId);
    if (!sp || !pin) {
      el.style.opacity = '0';
      return;
    }
    const ax = pin.x;
    const ay = pin.y - 12;
    const dx = sp.x - ax;
    const dy = sp.y - ay;
    const dist = Math.hypot(dx, dy);
    const offset = dist > 2 ? Math.max(-92, Math.min(92, dist * -0.2)) : 0;
    const nx = dist > 2 ? -dy / dist : 0;
    const ny = dist > 2 ? dx / dist : 0;
    const cx = (ax + sp.x) * 0.5 + nx * offset;
    const cy = (ay + sp.y) * 0.5 + ny * offset;
    // Quadratic Bezier point at t = 0.5
    const midX = 0.25 * ax + 0.5 * cx + 0.25 * sp.x;
    const midY = 0.25 * ay + 0.5 * cy + 0.25 * sp.y;
    const screen = svgToWrap(midX, midY);
    const W = wrap.clientWidth || 1200;
    const H = wrap.clientHeight || 640;
    const maxY = Math.max(24, H - bottomInset - 36);
    const x = Math.max(Math.max(120, leftInset + 120), Math.min(W - 120, screen.x));
    const y = Math.max(28, Math.min(maxY, screen.y - 26));
    el.style.left = `${x.toFixed(1)}px`;
    el.style.top = `${y.toFixed(1)}px`;
    el.style.opacity = '1';
  }, [focusedSigObj, svgToWrap, bottomInset, leftInset]);

  syncFocusCalloutRef.current = syncFocusCallout;

  useEffect(() => {
    syncFocusCallout();
  }, [syncFocusCallout, vigieOn]);

  const hoveredSignal =
    hover?.kind === 'signal' &&
    !bloom &&
    !draggingRail &&
    !(focus?.kind === 'signal' && focus.id === hover.id)
      ? model.signalById.get(hover.id) ?? null
      : null;

  useEffect(() => {
    if (!hoveredSignal || !wrapRef.current) {
      setHoverCardPos(null);
      return;
    }
    const p = posRef.current.get(hoveredSignal.id);
    if (!p) {
      setHoverCardPos(null);
      return;
    }
    const pt = svgToWrap(p.x, p.y);
    const pin = pinRef.current.get(hoveredSignal.caseId);
    const pinPt = pin ? svgToWrap(pin.x, pin.y - 24) : null;
    const W = wrapRef.current.clientWidth || 1200;
    const H = wrapRef.current.clientHeight || 640;
    const cardW = 300;
    const cardH = 98;
    const gap = 28;

    const minX = Math.max(12, leftInset + 12);
    const maxX = Math.max(minX, W - cardW - 12);
    // Prefer pushing card away from the story beacon so it never covers the connecting wire
    const pushRight = !pinPt || pt.x >= pinPt.x;
    let x = pushRight ? pt.x + gap : pt.x - cardW - gap;
    if (x > maxX) x = pt.x - cardW - gap;
    if (x < minX) x = pt.x + gap;
    x = Math.max(minX, Math.min(maxX, x));

    const maxY = Math.max(12, H - bottomInset - cardH - 12);
    let y = pt.y - cardH * 0.5;
    if (y < 12) y = Math.min(maxY, pt.y + gap);
    if (y > maxY) y = Math.max(12, pt.y - cardH - gap);
    y = Math.max(12, Math.min(maxY, y));

    setHoverCardPos({ x, y });
  }, [hoveredSignal, svgToWrap, leftInset, bottomInset]);

  /* ── 9. Keyboard navigation on SVG stage (Arrow stepping, Enter, Escape) ── */
  const handleStageKeyDown = (e: ReactKeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'Escape') {
      markTouched();
      setKbdSignalId(null);
      onHoverFocus(null);
      onSelectFocus(null);
      return;
    }
    if (!sortedVisibleSignals.length) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      markTouched();
      const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
      const curId = kbdSignalId ?? (focus?.kind === 'signal' ? focus.id : null);
      const curIdx = curId ? sortedVisibleSignals.findIndex((s) => s.id === curId) : -1;
      const nextIdx =
        curIdx < 0
          ? dir > 0
            ? 0
            : sortedVisibleSignals.length - 1
          : (curIdx + dir + sortedVisibleSignals.length) % sortedVisibleSignals.length;
      const next = sortedVisibleSignals[nextIdx];
      setKbdSignalId(next.id);
      onHoverFocus({ kind: 'signal', id: next.id });
      const cm = caseMap.get(next.caseId);
      const st = stateBySignalId.get(next.id) ?? 'unverified_ai';
      setLiveMessage(
        `${STAMP_LABELS[next.relation]} (${STATE_LABELS[st]}): ${next.sourceAuthor} to ${next.targetAuthor}, Story ${cm?.num ?? next.caseId}, ${Math.round(next.confidence * 100)}% confidence. Press Enter to inspect.`
      );
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      if (kbdSignalId && visibleIds.has(kbdSignalId)) {
        e.preventDefault();
        markTouched();
        onSelectFocus({ kind: 'signal', id: kbdSignalId });
      }
    }
  };

  /* ── Memoized static SVG subtrees ── */
  const bgPostEls = useMemo(
    () =>
      model.postPoints.map((p) => (
        <circle
          key={p.id}
          cx={p.x.toFixed(1)}
          cy={p.y.toFixed(1)}
          r={2.1}
          fill="#D5D5CF"
          className="af-bg-dot"
        />
      )),
    [model.postPoints]
  );

  const hullById = useMemo(
    () => new Map(model.ecosystem.hulls.map((h) => [h.id, h])),
    [model.ecosystem.hulls]
  );

  const selectRef = useRef(onSelectFocus);
  selectRef.current = onSelectFocus;
  const hoverRef = useRef(onHoverFocus);
  hoverRef.current = onHoverFocus;
  const markTouchedRef = useRef(markTouched);
  markTouchedRef.current = markTouched;

  const nodeEls = useMemo(
    () =>
      atlas.signals.map((s) => (
        <g
          key={s.id}
          data-node={s.id}
          className="af-node"
          tabIndex={0}
          role="button"
          aria-label={`${STAMP_LABELS[s.relation]} link from ${s.sourceAuthor} to ${s.targetAuthor}, ${Math.round(s.confidence * 100)}% match`}
          onMouseEnter={() => hoverRef.current({ kind: 'signal', id: s.id })}
          onMouseLeave={() => hoverRef.current(null)}
          onClick={(e) => {
            e.stopPropagation();
            if (justDraggedRef.current) return;
            markTouchedRef.current(false);
            selectRef.current({ kind: 'signal', id: s.id });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              markTouchedRef.current(false);
              selectRef.current({ kind: 'signal', id: s.id });
            }
          }}
        >
          <SignalMark s={s} />
        </g>
      )),
    [atlas.signals]
  );

  // Triage backdrop metrics (aligned exactly with @atlas-layout #29: STORIES y=74 -> rails y=148 -> plotTop=186 -> plotBot=866)
  const dispLow = visualRailOverride?.low ?? grayLow;
  const dispHigh = visualRailOverride?.high ?? grayHigh;
  const tm = triageMetrics ?? {
    plotLeft: 140,
    plotTop: 186,
    plotWidth: 1440,
    plotHeight: 680,
    minLog: 1,
    maxLog: 7,
  };
  const lowX = tm.plotLeft + dispLow * tm.plotWidth;
  const highX = tm.plotLeft + dispHigh * tm.plotWidth;
  const detX = tm.plotLeft + tm.plotWidth;
  const plotBot = tm.plotTop + tm.plotHeight;
  const railPillY = tm.plotTop - 38; // y = 148: cleanly clear of pins (y=112) and plotTop (186)

  const logTicks = useMemo(() => {
    const arr: { lg: number; y: number; label: string }[] = [];
    for (let lg = tm.minLog; lg <= tm.maxLog; lg++) {
      const normY = (lg - tm.minLog) / Math.max(0.5, tm.maxLog - tm.minLog);
      const y = tm.plotTop + (1 - normY) * tm.plotHeight;
      const val = Math.pow(10, lg);
      arr.push({
        lg,
        y,
        label: lg === tm.maxLog ? `${formatImpactLabel(val)}+` : formatImpactLabel(val),
      });
    }
    return arr;
  }, [tm.minLog, tm.maxLog, tm.plotTop, tm.plotHeight]);

  // Hover card resolved metadata
  const hoverPostA = hoveredSignal ? postMap.get(hoveredSignal.sourceId) : undefined;
  const hoverPostB = hoveredSignal ? postMap.get(hoveredSignal.targetId) : undefined;
  const hoverCase = hoveredSignal ? caseMap.get(hoveredSignal.caseId) : undefined;
  const hoverThumb = hoverPostA?.image ?? hoverPostB?.image ?? hoverCase?.image ?? null;
  const hoverState = hoveredSignal
    ? stateBySignalId.get(hoveredSignal.id) ?? 'unverified_ai'
    : null;
  const hoverSemantic = hoveredSignal
    ? semanticBadgeFor(hoveredSignal.relation, hoveredSignal.confidence, hoveredSignal.disputed)
    : null;
  // Floating Mini Post-It Cards for Radial Bloom leaves and Semantic Zoom-In
  const hoveredSignalId = hover?.kind === 'signal' ? hover.id : null;
  const focusedSignalId = focus?.kind === 'signal' ? focus.id : null;

  interface MiniPostItItem {
    id: string;
    signal: AiSignalItem;
    state: AiVerificationState;
    author: string;
    excerpt: string;
    /** source language when the excerpt is a translation */
    from: string | null;
    worldX: number;
    worldY: number;
    isSelected: boolean;
    angle?: number;
  }

  const miniCards = useMemo<MiniPostItItem[]>(() => {
    if (mode !== 'ecosystem') return [];
    const buildExcerpt = (s: AiSignalItem) => {
      const pB = postMap.get(s.targetId);
      const t = pB?.text ? postText(pB.text) : null;
      const raw = (t?.shown || s.framingShift || `${s.sourceAuthor} → ${s.targetAuthor}`).replace(/\s+/g, ' ').trim();
      return raw.length > 74 ? `${raw.slice(0, 72)}…` : raw;
    };
    const fromOf = (s: AiSignalItem) => {
      const pB = postMap.get(s.targetId);
      return pB?.text ? postText(pB.text).from : null;
    };
    if (bloom) {
      return bloom.leaves
        .filter(
          (lf) =>
            lf.showMiniCard ||
            lf.signal.id === focusedSignalId ||
            lf.signal.id === hoveredSignalId
        )
        .map((lf) => ({
          id: lf.signal.id,
          signal: lf.signal,
          state: lf.state,
          author: lf.signal.targetAuthor,
          excerpt: buildExcerpt(lf.signal),
          from: fromOf(lf.signal),
          worldX: lf.x,
          worldY: lf.y,
          angle: lf.angle,
          isSelected: lf.signal.id === focusedSignalId,
        }));
    }
    if (!zoomedIn) return [];
    const v = viewRef.current;
    const inView = atlas.signals
      .filter((s) => {
        if (!visibleIds.has(s.id)) return false;
        const p = posRef.current.get(s.id);
        return p && p.x >= v.x - 40 && p.x <= v.x + v.w + 40 && p.y >= v.y - 40 && p.y <= v.y + v.h + 40;
      })
      .sort((a, b) => {
        const pa = (a.relation === 'TWISTED_IT' ? 200 : a.relation === 'CALLS_IT_OUT' ? 150 : 50) + a.confidence * 20;
        const pb = (b.relation === 'TWISTED_IT' ? 200 : b.relation === 'CALLS_IT_OUT' ? 150 : 50) + b.confidence * 20;
        return pb - pa;
      })
      .slice(0, 6);

    return inView.map((s) => {
      const p = posRef.current.get(s.id)!;
      return {
        id: s.id,
        signal: s,
        state: stateBySignalId.get(s.id) ?? 'unverified_ai',
        author: s.targetAuthor,
        excerpt: buildExcerpt(s),
        from: fromOf(s),
        worldX: p.x,
        worldY: p.y - 26,
        isSelected: s.id === focusedSignalId,
      };
    });
  }, [mode, bloom, zoomedIn, atlas.signals, visibleIds, postMap, stateBySignalId, focusedSignalId, hoveredSignalId, postText]);

  const syncMiniCards = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap || miniCards.length === 0) return;
    const W = wrap.clientWidth || 1200;
    const H = wrap.clientHeight || 640;
    const minX = Math.max(92, leftInset + 92);
    const maxX = Math.max(minX, W - 96);
    const minY = bloom ? 150 : 58; // below the story key
    const maxY = Math.max(minY, H - effectiveBottomInset - 38);

    // cards never sit on top of each other: the selected one stays put, later ones step aside
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const order = [...miniCards].sort((a, b) => Number(b.isSelected) - Number(a.isSelected));
    for (let i = 0; i < order.length; i++) {
      const mc = order[i];
      const el = miniCardRefs.current.get(mc.id);
      if (!el) continue;
      const w = el.offsetWidth + 8;
      const h = el.offsetHeight + 8;
      let scr = svgToWrap(mc.worldX, mc.worldY);
      if (bloom && mc.angle != null) {
        // in a story, cards sit just outside the ring so the story and its lines stay readable
        const c = svgToWrap(bloom.center.x, bloom.center.y);
        const ringR = svgToWrap(bloom.center.x + bloom.outerRingR, bloom.center.y).x - c.x;
        const cos = Math.cos(mc.angle);
        const sin = Math.sin(mc.angle);
        const d = ringR + 12 + Math.abs(cos) * (w / 2) + Math.abs(sin) * (h / 2);
        scr = { x: c.x + cos * d, y: c.y + sin * d };
      }
      let cx = Math.max(minX, Math.min(maxX, scr.x));
      let cy = Math.max(minY, Math.min(maxY, scr.y));
      for (let k = 0; k < 10; k++) {
        const hit = placed.find((p) => Math.abs(p.x - cx) < (p.w + w) / 2 && Math.abs(p.y - cy) < (p.h + h) / 2);
        if (!hit) break;
        const down = cy >= hit.y;
        const ny = down ? hit.y + (hit.h + h) / 2 : hit.y - (hit.h + h) / 2;
        if (ny < minY || ny > maxY) cx = cx >= hit.x ? hit.x + (hit.w + w) / 2 : hit.x - (hit.w + w) / 2;
        else cy = ny;
        cx = Math.max(minX, Math.min(maxX, cx));
      }
      placed.push({ x: cx, y: cy, w, h });
      el.style.left = `${cx.toFixed(1)}px`;
      el.style.top = `${cy.toFixed(1)}px`;
    }
  }, [miniCards, svgToWrap, leftInset, effectiveBottomInset, bloom]);

  syncMiniCardsRef.current = syncMiniCards;

  useLayoutEffect(() => {
    syncMiniCards();
  }, [syncMiniCards]);

  const zoomBy = useCallback(
    (factor: number) => {
      markTouched();
      const v = viewRef.current;
      const cx = v.x + v.w * 0.5;
      const cy = v.y + v.h * 0.5;
      const w = Math.max(240, Math.min(4600, v.w * factor));
      const h = (v.h * w) / v.w;
      camera({ x: cx - w * 0.5, y: cy - h * 0.5, w, h }, 0.32);
    },
    [camera, markTouched]
  );

  const hoverIsReply = isReplyPost(hoverPostB?.text);
  const focusedWireState = focusedSigObj
    ? stateBySignalId.get(focusedSigObj.id) ?? 'unverified_ai'
    : null;
  const focusedWireSemantic = focusedSigObj
    ? semanticBadgeFor(focusedSigObj.relation, focusedSigObj.confidence, focusedSigObj.disputed)
    : null;

  const renderWireGroup = (list: WireSpec[], isAmbient: boolean) =>
    list.map((w) => {
      const isFaintAmbient =
        isAmbient && Boolean(litSignals && w.signalId && !litSignals.has(w.signalId));
      const wireCls = `af-wire af-wire-${w.state} state-${w.state} ${isAmbient ? 'af-bg-wire' : 'af-arc'} ${isFaintAmbient ? 'af-faint' : ''}`;
      return (
        <g key={w.key}>
          {w.signalId && (
            <path
              data-wire-from={w.from}
              data-wire-to={w.to}
              data-wire-curve={w.curve}
              data-wire-hit={w.signalId}
              fill="none"
              stroke="transparent"
              strokeWidth={14}
              className="af-wire-hit"
              tabIndex={0}
              role="button"
              aria-label={`Inspect link (${STATE_LABELS[w.state]})`}
              style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
              onMouseEnter={() => onHoverFocus({ kind: 'signal', id: w.signalId! })}
              onMouseLeave={() => onHoverFocus(null)}
              onClick={(e) => {
                e.stopPropagation();
                markTouched(false);
                onSelectFocus({ kind: 'signal', id: w.signalId! });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  markTouched(false);
                  onSelectFocus({ kind: 'signal', id: w.signalId! });
                }
              }}
            />
          )}
          <path
            data-wire-key={w.key}
            data-wire-from={w.from}
            data-wire-to={w.to}
            data-wire-curve={w.curve}
            fill="none"
            className={wireCls}
            pointerEvents="none"
          />
          {w.state === 'consensus' && !isFaintAmbient && (
            <circle
              data-bead-for={w.key}
              r={isAmbient ? 3.8 : 4.8}
              fill="#12925F"
              stroke="#FFFFFF"
              strokeWidth={1.6}
              opacity={0}
              className="af-wire-bead"
              pointerEvents="none"
            />
          )}
          {w.state === 'contested' && !isFaintAmbient && (
            <g
              data-fracture-for={w.key}
              opacity={0}
              className="af-wire-fracture"
              pointerEvents="none"
            >
              <circle r={isAmbient ? 7 : 8.5} fill="#FFFFFF" stroke="#D7261E" strokeWidth={1.6} />
              <path
                d="M -3.2 -3.2 L 3.2 3.2 M 3.2 -3.2 L -3.2 3.2"
                stroke="#D7261E"
                strokeWidth={1.8}
                strokeLinecap="round"
              />
            </g>
          )}
        </g>
      );
    });

  return (
    <div className="af-svg-wrap" ref={wrapRef}>
      <svg
        ref={svgRef}
        className={`af-svg ${mode === 'triage' ? 'triage-mode' : 'ecosystem-mode'} ${litSignals ? 'focused' : ''}`}
        tabIndex={0}
        role="application"
        aria-label={`Narro’s links in ${mode === 'ecosystem' ? 'Open Field' : 'Triage Lanes'} mode showing ${visibleIds.size} of ${atlas.signals.length} links across ${atlas.cases.length} stories. Click any animated bridge or use arrow keys to inspect.`}
        onKeyDown={handleStageKeyDown}
        onClick={(e) => {
          if (justDraggedRef.current) return;
          if (
            !(e.target as Element).closest(
              '[data-node],[data-pin],[data-rail],[data-wire-hit],[data-user-sub],[data-bloom-hit]'
            )
          ) {
            markTouched();
            setKbdSignalId(null);
            onSelectFocus(null);
          }
        }}
      >
        <defs>
          {model.ecosystem.hulls.map((h) => (
            <clipPath key={h.id} id={`af-clip-${h.id}`}>
              <circle r={24} />
            </clipPath>
          ))}
          <pattern id="af-gray-hatch" width={14} height={14} patternUnits="userSpaceOnUse">
            <rect width={14} height={14} fill="#F7F7F4" />
            <path d="M-2,14 L14,-2 M0,16 L16,0" stroke="#E7E7E1" strokeWidth={1} />
          </pattern>
        </defs>

        {/* 1. Triage Backdrop Layer (hidden from a11y tree when in Open Field mode) */}
        <g
          className="af-triage-layer"
          aria-hidden={mode !== 'triage'}
          style={{ opacity: 0, pointerEvents: mode === 'triage' ? 'auto' : 'none' }}
        >
          <rect
            x={Math.min(lowX, highX)}
            y={tm.plotTop}
            width={Math.max(0, highX - lowX)}
            height={tm.plotHeight}
            fill="url(#af-gray-hatch)"
            className="af-triage-gray-zone"
          />

          <line
            x1={tm.plotLeft}
            x2={detX}
            y1={tm.plotTop}
            y2={tm.plotTop}
            stroke="#DEDED9"
            strokeWidth={1.2}
          />
          <line
            x1={tm.plotLeft}
            x2={detX}
            y1={plotBot}
            y2={plotBot}
            stroke="#DEDED9"
            strokeWidth={1.2}
          />

          <g className="af-triage-grid" pointerEvents="none">
            {logTicks.map((t) => (
              <g key={t.lg}>
                <line
                  x1={tm.plotLeft}
                  x2={detX}
                  y1={t.y}
                  y2={t.y}
                  stroke="#ECECE8"
                  strokeWidth={1}
                  className="af-triage-gridline"
                />
                <text
                  x={tm.plotLeft - 14}
                  y={t.y + 4}
                  textAnchor="end"
                  className="af-triage-ylabel af-axis-lbl"
                >
                  {t.label}
                </text>
              </g>
            ))}
            <text
              x={tm.plotLeft - 16}
              y={74}
              textAnchor="end"
              dominantBaseline="central"
              className="af-triage-ytitle af-axis-sub"
            >
              {tx('STORIES')}
            </text>
            <text
              transform={`translate(${tm.plotLeft - 88}, ${tm.plotTop + tm.plotHeight * 0.5}) rotate(-90)`}
              textAnchor="middle"
              className="af-triage-ytitle af-axis-sub"
            >
              REACH &amp; REACTIONS (LOG)
            </text>
          </g>

          {/* Bottom band headers with clean clearance before 100% Deterministic */}
          <g className="af-triage-headers" pointerEvents="none">
            {lowX - tm.plotLeft > 95 && (
              <text
                x={(tm.plotLeft + lowX) * 0.5}
                y={plotBot + 40}
                textAnchor="middle"
                className="af-triage-band-lbl af-axis-lbl mute"
              >
                {tx('PRUNED')}
              </text>
            )}
            {highX - lowX > 160 && (
              <text
                x={(lowX + highX) * 0.5}
                y={plotBot + 40}
                textAnchor="middle"
                className="af-triage-band-lbl af-axis-lbl"
              >
                {tx('GRAY ZONE · SWITCHBOARD')}
              </text>
            )}
            {detX - highX > 135 && (
              <text
                x={(highX + detX) * 0.5}
                y={plotBot + 40}
                textAnchor="middle"
                className="af-triage-band-lbl af-axis-lbl"
              >
                {tx('AUTO-DRAFT')}
              </text>
            )}
          </g>

          {/* 100% Deterministic right anchor rail — 100% aligned cleanly at y=148, Deterministic sits in 140px right margin */}
          <g className="af-triage-det-rail" pointerEvents="none">
            <line
              x1={detX}
              x2={detX}
              y1={tm.plotTop}
              y2={plotBot}
              stroke="#1C1C1C"
              strokeWidth={2.5}
            />
            <text
              x={detX}
              y={railPillY}
              textAnchor="middle"
              dominantBaseline="central"
              className="af-triage-det-pct af-axis-lbl"
            >
              100%
            </text>
            <text
              x={detX + 10}
              y={plotBot + 40}
              textAnchor="start"
              className="af-triage-det-lbl af-axis-sub"
            >
              {tx('Verified')}
            </text>
          </g>

          {/* Draggable 45% (low) and 80% (high) vertical threshold rails at y=148 */}
          {(
            [
              { which: 'low' as const, x: lowX, pct: grayLow },
              { which: 'high' as const, x: highX, pct: grayHigh },
            ] as const
          ).map(({ which, x, pct }) => {
            const isActive = draggingRail === which || hoveredRail === which;
            const color = isActive ? '#D7261E' : '#1C1C1C';
            return (
              <g
                key={which}
                data-rail={which}
                className={`af-rail af-rail-handle ${isActive ? 'active' : ''}`}
                style={{ cursor: 'ew-resize' }}
                onMouseEnter={() => setHoveredRail(which)}
                onMouseLeave={() => setHoveredRail((cur) => (cur === which ? null : cur))}
              >
                <rect
                  x={x - 24}
                  y={railPillY - 18}
                  width={48}
                  height={plotBot - railPillY + 26}
                  fill="transparent"
                />
                <line
                  x1={x}
                  x2={x}
                  y1={railPillY + 17}
                  y2={plotBot}
                  stroke={color}
                  strokeWidth={isActive ? 2.4 : 1.6}
                  strokeDasharray="6 4"
                  className="af-rail-line"
                />
                <g transform={`translate(${x}, ${railPillY})`}>
                  <rect
                    x={-36}
                    y={-17}
                    width={72}
                    height={34}
                    rx={5}
                    fill={color}
                    className="af-rail-pill"
                  />
                  <text
                    y={0}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#FFFFFF"
                    className="af-rail-pct"
                  >
                    {Math.round(pct * 100)}%
                  </text>
                </g>
              </g>
            );
          })}
        </g>

        {/* 2. Subtle Overlapping Ambient Density Contours (open-stream terrain; faded in Bloom) */}
        <g
          className="af-hulls"
          pointerEvents="none"
          style={bloom ? { opacity: 0.16 } : undefined}
        >
          {model.ecosystem.hulls.map((h) => {
            const isLit = litCases?.has(h.id) ?? false;
            const isFaint = Boolean(litCases && !isLit);
            return (
              <path
                key={h.id}
                d={h.d}
                className={`af-hull af-contour ambient ${h.hero ? 'hero' : ''} ${isLit ? 'lit' : ''} ${isFaint ? 'af-faint' : ''}`}
              />
            );
          })}
        </g>

        {/* 3. Cross-case semantic bridges (dimmed in Bloom or single-link focus) */}
        <g
          className="af-bridges"
          pointerEvents="none"
          style={bloom ? { opacity: 0.14 } : undefined}
        >
          {model.crossCaseBridges.map((br) => {
            const ha = hullById.get(br.a);
            const hb = hullById.get(br.b);
            if (!ha || !hb) return null;
            const singleSignalFocus = effectiveActive?.kind === 'signal' || Boolean(bloom);
            const isLit = !singleSignalFocus && Boolean(litCases && (litCases.has(br.a) || litCases.has(br.b)));
            const isFaint = singleSignalFocus || Boolean(litCases && !isLit);
            return (
              <line
                key={`${br.a}|${br.b}`}
                x1={ha.centroid.x.toFixed(1)}
                y1={ha.centroid.y.toFixed(1)}
                x2={hb.centroid.x.toFixed(1)}
                y2={hb.centroid.y.toFixed(1)}
                className={`af-bridge ${br.sim >= 0.85 ? 'strong' : ''} ${isLit ? 'lit' : ''} ${isFaint ? 'af-faint' : ''}`}
              />
            );
          })}
        </g>

        {/* 4. Whisper-quiet 756 background posts */}
        <g className="af-bg-posts" pointerEvents="none" style={bloom ? { opacity: 0.15 } : undefined}>
          {bgPostEls}
        </g>

        {/* 4B. Botanical Radial Bloom Sectors, Curved Organic Stems & Reference Rings */}
        {bloom && (
          <g className="af-bloom-layer">
            <circle
              cx={bloom.center.x}
              cy={bloom.center.y}
              r={bloom.innerRingR}
              className="af-bloom-ring"
              pointerEvents="none"
            />
            <circle
              cx={bloom.center.x}
              cy={bloom.center.y}
              r={bloom.outerRingR}
              className="af-bloom-ring"
              pointerEvents="none"
            />
            {bloom.sectors.map((sec) => (
              <g key={`sec:${sec.key}`} className={`af-bloom-sector tone-${sec.tone}`}>
                <path d={sec.trunkPath} className="af-bloom-trunk" pointerEvents="none" />
                <circle
                  cx={sec.hub.x}
                  cy={sec.hub.y}
                  r={4.5}
                  className="af-bloom-hub"
                  pointerEvents="none"
                />
                <path d={sec.bracketPath} className="af-bloom-bracket" pointerEvents="none" />
                <text
                  x={sec.labelPos.x}
                  y={sec.labelPos.y}
                  textAnchor={sec.labelAlign}
                  dominantBaseline="central"
                  className="af-bloom-sector-lbl"
                  pointerEvents="none"
                >
                  {tx(sec.label).toUpperCase()}
                </text>
              </g>
            ))}
            {bloom.leaves.map((lf) => {
              const isSel = focusedSignalId === lf.signal.id;
              const isHov = hoveredSignalId === lf.signal.id;
              // one meaning per visual: colour = kind of link, dashed = no person has checked it yet
              const stemCls = `af-bloom-stem rel-${RELATION_TONE[lf.signal.relation] ?? 'muted'} ${lf.state === 'consensus' ? 'is-checked' : 'is-open'} ${isSel || isHov ? 'lit' : ''}`;
              const wireKey = `bloom:${lf.signal.id}`;
              return (
                <g key={wireKey}>
                  <path
                    d={lf.stemPath}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    data-bloom-hit={lf.signal.id}
                    className="af-wire-hit"
                    tabIndex={0}
                    role="button"
                    aria-label={`${STAMP_LABELS[lf.signal.relation]} link to ${lf.signal.targetAuthor}, ${Math.round(lf.signal.confidence * 100)}%`}
                    onMouseEnter={() => onHoverFocus({ kind: 'signal', id: lf.signal.id })}
                    onMouseLeave={() => onHoverFocus(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      markTouched(false);
                      onSelectFocus({ kind: 'signal', id: lf.signal.id });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        markTouched(false);
                        onSelectFocus({ kind: 'signal', id: lf.signal.id });
                      }
                    }}
                  />
                  <path
                    data-wire-key={wireKey}
                    d={lf.stemPath}
                    fill="none"
                    className={stemCls}
                    pointerEvents="none"
                  />
                </g>
              );
            })}
          </g>
        )}

        {/* 5. Persistent Living Open-Field Probabilistic Bridges (fade + disable hit when single signal or bloom is active) */}
        <g
          className="af-live-wires af-ambient-wires"
          style={
            bloom || focus?.kind === 'signal'
              ? { opacity: 0.04, pointerEvents: 'none' }
              : undefined
          }
        >
          {renderWireGroup(ambientWires, true)}
        </g>

        {/* 6. Active Focused / Vigie / User-Submission Animated Wires */}
        <g className="af-arcs" style={{ pointerEvents: 'auto' }}>
          {renderWireGroup(activeWires, false)}
        </g>

        {/* 7. 220 Interactive Signal Marks */}
        <g className="af-nodes">{nodeEls}</g>

        {/* 8. Live Multi-Platform User Submissions on the Map */}
        {userSubmissions.length > 0 && (
          <g className="af-user-nodes">
            {userSubmissions.map((sub) => {
              const pt = computedSubPos.get(sub.id);
              if (!pt) return null;
              const toneColor =
                sub.verificationState === 'consensus'
                  ? '#12925F'
                  : sub.verificationState === 'contested'
                    ? '#D7261E'
                    : '#1C1C1C';
              return (
                <g
                  key={sub.id}
                  data-user-sub={sub.id}
                  transform={`translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)})`}
                  className={`af-user-node state-${sub.verificationState}`}
                  tabIndex={0}
                  role="button"
                  aria-label={`Submitted ${PLATFORM_BADGE[sub.targetPlatform]} signal from ${sub.targetAuthor}, ${STATE_LABELS[sub.verificationState]}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    markTouched(false);
                    onSelectFocus({ kind: 'submission', id: sub.id });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      markTouched(false);
                      onSelectFocus({ kind: 'submission', id: sub.id });
                    }
                  }}
                >
                  <circle
                    r={18}
                    fill="none"
                    stroke={toneColor}
                    strokeWidth={2}
                    className="af-user-pulse"
                  />
                  <g className="af-user-node-inner">
                    <rect
                      x={-68}
                      y={-18}
                      width={136}
                      height={36}
                      rx={6}
                      fill="#FFFFFF"
                      stroke={toneColor}
                      strokeWidth={2.2}
                      className="af-user-card"
                    />
                    <rect x={-62} y={-12} width={38} height={24} rx={3} fill={toneColor} />
                    <text
                      x={-43}
                      y={0}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#FFFFFF"
                      stroke="none"
                      style={{ font: "700 15px 'Barlow Condensed', sans-serif", letterSpacing: '0.03em' }}
                    >
                      {PLATFORM_BADGE[sub.targetPlatform]}
                    </text>
                    <text
                      x={-18}
                      y={0}
                      textAnchor="start"
                      dominantBaseline="central"
                      fill="#1C1C1C"
                      stroke="none"
                      style={{ font: '700 15px Barlow, sans-serif' }}
                    >
                      {short(sub.targetAuthor.replace(/^@/, ''), 10)}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        )}

        {/* 9. 11 Circular Real-Photography Story Beacons */}
        <g className="af-pins">
          {model.ecosystem.hulls.map((h) => {
            const isSelected = focus?.kind === 'case' && focus.id === h.id;
            const isHovered = hover?.kind === 'case' && hover.id === h.id;
            const isFaint = Boolean(litCases && !litCases.has(h.id));
            const showTitle = mode === 'ecosystem' || isSelected || isHovered;
            const twistLabel =
              h.twistCount > 0
                ? `, ${h.twistCount} ${h.twistCount === 1 ? 'framing twist' : 'framing twists'}`
                : '';
            return (
              <g
                key={h.id}
                data-pin={h.id}
                className={`af-pin ${mode === 'triage' ? 'triage-pin' : ''} ${isSelected ? 'sel' : ''} ${isFaint ? 'af-faint' : ''}`}
                tabIndex={0}
                role="button"
                aria-label={`${h.title}. ${h.totalLinks} ${h.totalLinks === 1 ? 'link' : 'links'}${twistLabel}.`}
                onMouseEnter={() => onHoverFocus({ kind: 'case', id: h.id })}
                onMouseLeave={() => onHoverFocus(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (justDraggedRef.current) return;
                  markTouched(false);
                  onSelectFocus({ kind: 'case', id: h.id });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    markTouched(false);
                    onSelectFocus({ kind: 'case', id: h.id });
                  }
                }}
              >
                <g className="af-pin-body">
                  <text
                    y={-74}
                    textAnchor="middle"
                    className="af-pin-title"
                    style={{ opacity: showTitle ? 1 : 0, pointerEvents: 'none' }}
                  >
                    {short(postText(h.title).shown, 28)}
                  </text>
                  <g transform="translate(0, -40)">
                    <circle
                      r={26}
                      fill="#FFFFFF"
                      stroke="#1C1C1C"
                      strokeWidth={isSelected ? 4 : 3}
                      className="af-pin-ring"
                    />
                    {h.image && (
                      <image
                        href={assetUrl(h.image)}
                        x={-24}
                        y={-24}
                        width={48}
                        height={48}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#af-clip-${h.id})`}
                      />
                    )}
                    {h.twistCount > 0 && (
                      <g transform="translate(20, -20)" className="af-pin-cut">
                        <rect x={-11} y={-10} width={22} height={20} rx={3} fill="#D7261E" />
                        <text y={4.5} textAnchor="middle" fill="#FFFFFF">
                          ✂
                        </text>
                      </g>
                    )}
                  </g>
                </g>
                <title>{`${h.title} (${h.totalLinks} ${h.totalLinks === 1 ? 'link' : 'links'}${twistLabel})`}</title>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Accessible hidden-until-focused keyboard rail sliders in Triage mode */}
      {mode === 'triage' && (
        <div className="af-sr-rails" aria-label={tx('Adjust Triage Gray Zone threshold rails')}>
          <label>
            <span>{tx('Pruned / Gray')}</span>
            <b>{Math.round(grayLow * 100)}%</b>
            <input
              type="range"
              min={15}
              max={Math.round((grayHigh - 0.1) * 100)}
              value={Math.round(grayLow * 100)}
              onChange={(e) => onThresholdsChange(Number(e.target.value) / 100, grayHigh, false)}
            />
          </label>
          <label>
            <span>{tx('Gray / Auto-Draft')}</span>
            <b>{Math.round(grayHigh * 100)}%</b>
            <input
              type="range"
              min={Math.round((grayLow + 0.1) * 100)}
              max={94}
              value={Math.round(grayHigh * 100)}
              onChange={(e) => onThresholdsChange(grayLow, Number(e.target.value) / 100, false)}
            />
          </label>
        </div>
      )}

      {/* Back to Full Field button during Botanical Radial Bloom */}
      {bloom && (
        <div className="af-bloom-bar">
          <button
            type="button"
            className="af-bloom-exit"
            onClick={() => {
              markTouched(false);
              onSelectFocus(null);
            }}
          >
            {tx('← Full field ·')} {bloom.caseMeta.title.length > 34 ? `${bloom.caseMeta.title.slice(0, 33)}…` : bloom.caseMeta.title} ({bloom.leaves.length} links)
          </button>
          <div className="af-bloom-key" aria-label={tx('How to read this story')}>
            <span><i className="k-line cut" />{tx('Wording changed')}</span>
            <span><i className="k-line note" />{tx('Calls out')}</span>
            <span><i className="k-line ink" />{tx('Same story')}</span>
            <span><i className="k-line muted" />{tx('Same topic')}</span>
            <span><i className="k-line dashed" />{tx('Not checked by a person yet')}</span>
            <span className="k-hint">{tx('Click a card or a line to compare the two posts')}</span>
          </div>
        </div>
      )}

      {/* Semantic Zoom-In & Radial Bloom Mini Post-It Cards (synced imperatively at 60fps) */}
      {miniCards.length > 0 && (
        <div className="af-mini-postits" aria-label={tx('Post snippets')}>
          {miniCards.map((mc) => {
            const sem = semanticBadgeFor(mc.signal.relation, mc.signal.confidence, mc.signal.disputed);
            return (
              <button
                key={`pi:${mc.id}`}
                ref={(el) => {
                  if (el) miniCardRefs.current.set(mc.id, el);
                  else miniCardRefs.current.delete(mc.id);
                }}
                type="button"
                className={`af-mini-postit tone-${sem.tone} st-${mc.state} ${mc.isSelected ? 'on' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  markTouched(false);
                  onSelectFocus({ kind: 'signal', id: mc.id });
                }}
                onMouseEnter={() => onHoverFocus({ kind: 'signal', id: mc.id })}
                onMouseLeave={() => onHoverFocus(null)}
              >
                <div className="af-pi-head">
                  <i className={`af-pi-dot tone-${sem.tone}`} aria-hidden="true" />
                  <span className="af-pi-author">{short(mc.author, 18)}</span>
                  <span className="af-pi-pct" title={tx('How sure Narro is that this post is linked to the story')}>
                    {Math.round(mc.signal.confidence * 100)}%
                  </span>
                </div>
                {mc.from && (
                  <span className="af-pi-tl">
                    <TranslatedTag from={mc.from} compact />
                  </span>
                )}
                <p className="af-pi-copy" lang={mc.from ? undefined : 'fr'}>
                  {mc.excerpt}
                </p>
                <span className={`af-pi-kind tone-${RELATION_TONE[mc.signal.relation] ?? 'muted'}`}>
                  {tx(PI_KIND[mc.signal.relation] ?? 'Same topic')}
                  {` · ${tx(mc.state === 'consensus' ? 'confirmed' : 'not checked yet')}`}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Snappy Translucent Zoom Controls (bottom-right) */}
      <div
        className={`af-zoom-controls ${bottomInset > 0 ? 'above-deck' : ''}`}
        role="group"
        aria-label={tx('Map zoom controls')}
      >
        <button type="button" aria-label={tx('Zoom in')} onClick={() => zoomBy(0.7)}>
          +
        </button>
        <button type="button" aria-label={tx('Zoom out')} onClick={() => zoomBy(1.42)}>
          −
        </button>
        <button
          type="button"
          className="fit"
          aria-label={tx('Reset zoom to fit view')}
          onClick={() => {
            markTouched(false);
            if (bloom) {
              camera(getFramed(bloom.bounds, effectiveBottomInset, leftInset, topInset), 0.45);
            } else {
              camera(getFramed(activeLayoutRef.current.bounds, effectiveBottomInset, leftInset, topInset), 0.45);
            }
          }}
        >
          {tx('Fit')}
        </button>
      </div>

      {/* Live On-Map Callout Pill for the Selected Bridge (non-Bloom focus) */}
      {!bloom && focusedSigObj && focusedWireState && focusedWireSemantic && (
        <div
          ref={focusCalloutRef}
          className={`af-focus-wire-pill st-${focusedWireState}`}
          role="note"
          aria-hidden="true"
        >
          <div className="af-fw-top">
            <span className={`af-fw-stamp tone-${focusedWireSemantic.tone}`}>
              {tx(focusedWireSemantic.label)}
            </span>
            <span className="af-fw-pct">{Math.round(focusedSigObj.confidence * 100)}%</span>
            <span className="af-fw-state">
              {tx(VERIFICATION_STATE_META[focusedWireState].label)}
              {focusedWireState === 'consensus'
                ? ' · separate groups agree'
                : focusedWireState === 'contested' && focusedSigObj.vigieStatus === 'sybil_blocked'
                  ? ' · one invite chain'
                  : ''}
            </span>
          </div>
          <div className="af-fw-route">
            {short(focusedSigObj.sourceAuthor, 20)} → {short(focusedSigObj.targetAuthor, 20)}
          </div>
        </div>
      )}

      {/* Anchored Hover Preview Card with real mini photography (never covers already-selected node) */}
      {hoveredSignal && hoverCardPos && (
        <div
          className="af-hover-card"
          style={{ left: hoverCardPos.x, top: hoverCardPos.y }}
          role="tooltip"
        >
          {hoverThumb && <img className="af-hc-thumb" src={assetUrl(hoverThumb)} alt="" />}
          <div className="af-hc-body">
            <div className="af-hc-top">
              <span className={`af-hc-stamp ${hoverSemantic?.tone === 'note' ? 'note' : hoverSemantic?.tone === 'cut' ? 'cut' : hoveredSignal.relation === 'UNRELATED' ? 'unrelated' : hoverSemantic?.tone === 'muted' ? 'unlabeled' : STAMP_TONE[hoveredSignal.relation]}`}>
                {tx(hoverSemantic?.label ?? STAMP_LABELS[hoveredSignal.relation] ?? '')}
              </span>
              {hoverIsReply && <span className="af-hc-reply">{tx('Reply')}</span>}
              <span className="af-hc-conf">{Math.round(hoveredSignal.confidence * 100)}%</span>
            </div>
            <div className="af-hc-route">
              {short(hoveredSignal.sourceAuthor, 20)} → {short(hoveredSignal.targetAuthor, 20)}
            </div>
            <div className="af-hc-meta">
              {tx('Story')} {hoverCase?.num ?? hoveredSignal.caseId.replace('fr-', '')} ·{' '}
              {hoverState ? STATE_LABELS[hoverState] : 'Needs a person'}
              {hoveredSignal.relation === 'UNLABELED' ? ' · Unjudged match' : ''}
            </div>
          </div>
        </div>
      )}

      {/* Live region for keyboard stepping announcements */}
      <div className="af-sr-only" aria-live="polite">
        {liveMessage}
      </div>
    </div>
  );
}
