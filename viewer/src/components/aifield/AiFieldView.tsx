import { currentLang, translate, useT } from '../../i18n/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildAiEcosystemModel, type AiEcosystemModel } from '../../aifield/ecosystemLayout';
import { useTour, type TourStep } from '../tour/Tour';
import { VERIFICATION_STATE_META } from '../../aifield/buildAiRoute';
import {
  computeBandForSignal,
  deriveVerificationState,
  filterVisibleSignal,
} from '../../aifield/physics';
import { fetchPublicXHandles, sanitizeAtlasForPrivacy } from '../../aifield/privacy';
import { useVigieSim } from '../../aifield/vigieSimStore';
import type {
  AiAtlasData,
  AiBandCounts,
  AiFieldMode,
  AiFindingItem,
  AiFocus,
  AiSignalItem,
  AiStampFilters,
  AiUserSubmission,
  AiVerificationState,
} from '../../aifield/types';
import type { VigieMood } from '../mascot/Vigie';
import { VigieDock, type VigieMove } from '../vigie/VigieDock';
import { AiEditorialDossier } from './AiEditorialDossier';
import { AiFeedSubmitter } from './AiFeedSubmitter';
import { AiFieldStage } from './AiFieldStage';
import { assetUrl } from '../../assetUrl';
import './aifield.css';

export interface AiFieldViewProps {
  embedded?: boolean;
  userSubmissions?: AiUserSubmission[];
  onAddSubmission?: (sub: AiUserSubmission) => void;
  onRemoveSubmission?: (id: string) => void;
  onOpenCase: (caseId: string) => void;
  onOpenAiCase: (caseId: string, signalId?: string) => void;
  onOpenSwitchboard: () => void;
}

interface SearchResult {
  key: string;
  kind: 'case' | 'signal';
  id: string;
  badge: string;
  badgeTone?: 'cut' | 'note' | 'ink';
  label: string;
  sub: string;
}

const DEFAULT_FILTERS: AiStampFilters = {
  TWISTED_IT: true,
  CALLS_IT_OUT: true,
  SAME_STORY: true,
  disputedOnly: false,
  UNLABELED: true,
  UNRELATED: false,
};

const STAMP_SHORT: Record<AiSignalItem['relation'], string> = {
  TWISTED_IT: 'WORDING CHANGED',
  CALLS_IT_OUT: 'CALLS OUT',
  SAME_STORY: 'SAME STORY',
  UNRELATED: 'UNRELATED',
  UNLABELED: 'TOPIC MATCH',
};

const STATE_ITEMS: { key: AiVerificationState; label: string; tip: string }[] = [
  { key: 'uncertain', label: VERIFICATION_STATE_META.uncertain.label, tip: VERIFICATION_STATE_META.uncertain.tip },
  { key: 'unverified_ai', label: VERIFICATION_STATE_META.unverified_ai.label, tip: VERIFICATION_STATE_META.unverified_ai.tip },
  { key: 'consensus', label: VERIFICATION_STATE_META.consensus.label, tip: VERIFICATION_STATE_META.consensus.tip },
  { key: 'contested', label: VERIFICATION_STATE_META.contested.label, tip: VERIFICATION_STATE_META.contested.tip },
];

const AI_TOUR: TourStep[] = [
  { title: 'Links Vigie found', body: 'Vigie reads the posts and suggests which ones repeat, twist or correct the same story. These are suggestions, not proof.' },
  { target: '.af-root [data-pin="fr-006"]', title: 'Each picture is a story', body: 'A red ✂ means the story lost its context on the way. The small circles near it are posts Vigie linked to it. Click a picture to open the story.' },
  { target: '.af-legend-dock', title: 'Colours show the kind of link', body: 'Red: the post changed the wording. Green: it corrects the claim. Click one to show only that kind.' },
  { target: '.af-findings', title: 'Start here', body: 'Click a number to light up those links.' },
];

const STORY_TOUR: TourStep[] = [
  { target: '.af-bloom-layer > .af-bloom-ring:nth-of-type(2)', title: 'One story and the posts around it', body: 'The picture in the middle is the story. Each line leads to a post Vigie thinks is linked to it.' },
  { target: '.af-bloom-key', title: 'Colour says what kind of link', body: 'Red: the post changed the wording. Green: it corrects the claim. Dashed: no person has checked it yet.' },
  { target: '.af-mini-postit', title: 'Click a card to compare', body: 'You will see both texts side by side, with a link to each original.' },
];

const COMPARE_TOUR: TourStep[] = [
  { target: '#cs-title', title: 'The link in one sentence', body: 'How the post relates to its source, in plain words.' },
  { target: '.cs-pair', title: 'Read both in full', body: 'Source on the left, post on the right. Highlighted words are what changed. Each side links to the original.' },
  { target: '.cs-sure', title: 'How sure is Vigie?', body: 'Click “What does this mean?” to learn how to read the percentage. Previous and Next show the story’s other links.' },
];

/** singular / plural, in the reader's language (callers re-render on a language change) */
const plural = (n: number, one: string, many: string) => translate(currentLang(), n === 1 ? one : many);
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function AiFieldView({
  embedded = false,
  userSubmissions: externalSubmissions,
  onAddSubmission,
  onRemoveSubmission,
  onOpenCase,
  onOpenAiCase,
  onOpenSwitchboard,
}: AiFieldViewProps) {
  const tx = useT();
  const [atlas, setAtlas] = useState<AiAtlasData | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>('loading');

  const [mode, setMode] = useState<AiFieldMode>('ecosystem');
  const [vigieOn, setVigieOn] = useVigieSim();
  const [grayLow, setGrayLow] = useState(0.45);
  const [grayHigh, setGrayHigh] = useState(0.8);
  const [draggingRail, setDraggingRail] = useState(false);

  const [filters, setFilters] = useState<AiStampFilters>(DEFAULT_FILTERS);
  const [stateFilter, setStateFilter] = useState<AiVerificationState | null>(null);

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [focus, setFocus] = useState<AiFocus>(null);
  const [hover, setHover] = useState<AiFocus>(null);
  const [fitNonce, setFitNonce] = useState(0);
  const [resetNonce, setResetNonce] = useState(0);

  const [localSubmissions, setLocalSubmissions] = useState<AiUserSubmission[]>([]);
  const [removedSubIds, setRemovedSubIds] = useState<Set<string>>(() => new Set());
  const [moreOpen, setMoreOpen] = useState(false);
  const [submitterOpen, setSubmitterOpen] = useState(false);
  const userSubmissions = useMemo(
    () => (externalSubmissions ?? localSubmissions).filter((s) => !removedSubIds.has(s.id)),
    [externalSubmissions, localSubmissions, removedSubIds]
  );

  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1280 : false
  );
  const [isNarrow, setIsNarrow] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)').matches : false
  );
  const preDeckCollapsedRef = useRef<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    setIsNarrow(mq.matches);
    if (mq.matches) setCollapsed(true);
    const onChange = (e: MediaQueryListEvent) => {
      setIsNarrow(e.matches);
      if (e.matches) setCollapsed(true);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Auto-collapse "What AI found" when comparison deck or Radial Bloom is active
  const hasDeckOpen = Boolean(
    focus && (focus.kind === 'signal' || focus.kind === 'submission' || (focus.kind === 'case' && mode === 'triage'))
  );
  useEffect(() => {
    if (hasDeckOpen || focus?.kind === 'case') {
      if (preDeckCollapsedRef.current === null) {
        preDeckCollapsedRef.current = collapsed;
      }
      if (!collapsed) setCollapsed(true);
    } else if (preDeckCollapsedRef.current !== null) {
      const restore = preDeckCollapsedRef.current;
      preDeckCollapsedRef.current = null;
      if (!isNarrow && window.innerWidth >= 1280) setCollapsed(restore);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasDeckOpen, focus?.kind, isNarrow]);

  useEffect(() => {
    let live = true;
    Promise.all([
      fetch(assetUrl('/ai/ai_atlas.json')).then((r) => {
        if (!r.ok) throw new Error('missing');
        return r.json() as Promise<AiAtlasData>;
      }),
      fetchPublicXHandles(),
    ])
      .then(([rawAtlas, publicHandles]) => {
        if (!live) return;
        const sanitized = sanitizeAtlasForPrivacy(rawAtlas, publicHandles);
        setAtlas(sanitized);
        setGrayLow(sanitized.meta.triageThresholds?.grayLow ?? 0.45);
        setGrayHigh(sanitized.meta.triageThresholds?.grayHigh ?? 0.8);
        setStatus('ready');
      })
      .catch(() => {
        if (live) setStatus('missing');
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const onOutside = (e: PointerEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (submitterOpen) return;
      const tag = (document.activeElement as HTMLElement | null)?.tagName ?? '';
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
        return;
      }
      if (e.key === 'Escape') {
        if (document.activeElement?.id === 'af-search') return;
        setFocus(null);
        setHover(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [submitterOpen]);

  const model = useMemo<AiEcosystemModel | null>(() => {
    if (!atlas) return null;
    const initLow = atlas.meta.triageThresholds?.grayLow ?? 0.45;
    const initHigh = atlas.meta.triageThresholds?.grayHigh ?? 0.8;
    return buildAiEcosystemModel(atlas, initLow, initHigh, false);
  }, [atlas]);

  const postMap = useMemo(() => new Map((atlas?.posts ?? []).map((p) => [p.id, p])), [atlas]);
  const caseMap = useMemo(() => new Map((atlas?.cases ?? []).map((c) => [c.id, c])), [atlas]);


  const disputedCount = useMemo(
    () => (atlas ? atlas.signals.filter((s) => s.disputed).length : 0),
    [atlas]
  );

  const unlabeledTotalCount = useMemo(
    () => (atlas ? atlas.signals.filter((s) => s.relation === 'UNLABELED').length : 0),
    [atlas]
  );

  const stampFilteredSignals = useMemo<AiSignalItem[]>(() => {
    if (!atlas) return [];
    const q = query.trim().toLowerCase();
    return atlas.signals.filter((s) =>
      filterVisibleSignal(s, filters, q, caseMap, postMap, vigieOn)
    );
  }, [atlas, filters, query, caseMap, postMap, vigieOn]);

  const visibleSignals = useMemo<AiSignalItem[]>(() => {
    if (!stateFilter) return stampFilteredSignals;
    return stampFilteredSignals.filter(
      (s) => deriveVerificationState(s, grayLow, grayHigh, vigieOn) === stateFilter
    );
  }, [stampFilteredSignals, stateFilter, grayLow, grayHigh, vigieOn]);

  const hiddenUnrelatedCount = useMemo(() => {
    if (!atlas || filters.UNRELATED || filters.disputedOnly || query.trim()) return 0;
    return atlas.signals.filter((s) => s.relation === 'UNRELATED' && !(vigieOn && s.vigieStatus !== 'none')).length;
  }, [atlas, filters.UNRELATED, filters.disputedOnly, query, vigieOn]);

  const twistedVisibleCount = useMemo(
    () => visibleSignals.filter((s) => s.relation === 'TWISTED_IT').length,
    [visibleSignals]
  );

  const visibleIds = useMemo(
    () => new Set(visibleSignals.map((s) => s.id)),
    [visibleSignals]
  );

  const counts = useMemo<AiBandCounts>(() => {
    let pruned = 0;
    let gray = 0;
    let auto = 0;
    for (let i = 0; i < visibleSignals.length; i++) {
      const b = computeBandForSignal(visibleSignals[i], grayLow, grayHigh, vigieOn);
      if (b === 'pruned') pruned += 1;
      else if (b === 'gray') gray += 1;
      else auto += 1;
    }
    return { pruned, gray, auto, visible: visibleSignals.length };
  }, [visibleSignals, grayLow, grayHigh, vigieOn]);

  // two plain points; counts use the same rule as the line key so the numbers match
  const findings = useMemo<AiFindingItem[]>(() => {
    if (!atlas) return [];
    const twisted = atlas.signals.filter((s) => s.relation === 'TWISTED_IT');
    const needsPerson = stampFilteredSignals.filter(
      (s) => deriveVerificationState(s, grayLow, grayHigh, vigieOn) === 'unverified_ai'
    );
    const out: AiFindingItem[] = [];
    if (twisted.length > 0) {
      out.push({
        id: 'twisted',
        figure: String(twisted.length),
        text: twisted.length === 1 ? 'post changes the wording of what it quotes.' : 'posts change the wording of what they quote.',
        signalIds: twisted.map((s) => s.id),
        tone: 'cut',
      });
    }
    out.push({
      id: 'grayzone',
      figure: String(needsPerson.length),
      text: needsPerson.length === 1 ? 'link needs a person to check it.' : 'links need a person to check them.',
      signalIds: needsPerson.map((s) => s.id),
    });
    return out;
  }, [atlas, stampFilteredSignals, grayLow, grayHigh, vigieOn]);

  const stateCounts = useMemo<Record<AiVerificationState, number>>(() => {
    const c: Record<AiVerificationState, number> = {
      uncertain: 0,
      unverified_ai: 0,
      consensus: 0,
      contested: 0,
    };
    for (let i = 0; i < stampFilteredSignals.length; i++) {
      const st = deriveVerificationState(stampFilteredSignals[i], grayLow, grayHigh, vigieOn);
      c[st] += 1;
    }
    for (let i = 0; i < userSubmissions.length; i++) {
      c[userSubmissions[i].verificationState] += 1;
    }
    return c;
  }, [stampFilteredSignals, grayLow, grayHigh, vigieOn, userSubmissions]);

  const activeFindingId =
    hover?.kind === 'finding'
      ? hover.id
      : focus?.kind === 'finding'
        ? focus.id
        : null;

  const spotlightSignalIds = useMemo(() => {
    if (!activeFindingId) return null;
    const f = findings.find((x) => x.id === activeFindingId);
    return f ? new Set(f.signalIds) : null;
  }, [activeFindingId, findings]);

  const searchResults = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    if (!atlas || q.length < 2) return [];

    const storyMatches: SearchResult[] = atlas.cases
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.num.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          c.subclusters.some((sc) => sc.title.toLowerCase().includes(q))
      )
      .map((c) => ({
        key: `case:${c.id}`,
        kind: 'case',
        id: c.id,
        badge: 'Story',
        badgeTone: 'ink',
        label: c.title,
        sub: `${c.posts} posts · ${model?.signalsByCase.get(c.id)?.length ?? 0} links`,
      }));

    const signalMatches: SearchResult[] = atlas.signals
      .filter((s) => {
        if (s.sourceAuthor.toLowerCase().includes(q) || s.targetAuthor.toLowerCase().includes(q)) {
          return true;
        }
        if (s.twistedSpans.some((sp) => sp.toLowerCase().includes(q))) return true;
        if (s.framingShift.toLowerCase().includes(q)) return true;
        return false;
      })
      .sort((a, b) => {
        const pa =
          (a.relation === 'TWISTED_IT' ? 30 : a.relation === 'CALLS_IT_OUT' ? 20 : a.disputed ? 15 : 0) +
          Math.log10(Math.max(10, a.impactScore));
        const pb =
          (b.relation === 'TWISTED_IT' ? 30 : b.relation === 'CALLS_IT_OUT' ? 20 : b.disputed ? 15 : 0) +
          Math.log10(Math.max(10, b.impactScore));
        return pb - pa;
      })
      .slice(0, 6)
      .map((s) => {
        const cm = caseMap.get(s.caseId);
        const spanHint = s.twistedSpans.find((sp) => sp.toLowerCase().includes(q));
        return {
          key: `sig:${s.id}`,
          kind: 'signal',
          id: s.id,
          badge: STAMP_SHORT[s.relation],
          badgeTone:
            s.relation === 'TWISTED_IT'
              ? 'cut'
              : s.relation === 'CALLS_IT_OUT'
                ? 'note'
                : 'ink',
          label: `${s.sourceAuthor} → ${s.targetAuthor}`,
          sub: spanHint
            ? `${short(cm?.title ?? s.caseId, 22)} · “${short(spanHint, 30)}”`
            : `${short(cm?.title ?? s.caseId, 30)} · ${Math.round(s.confidence * 100)}% confidence`,
        };
      });

    return [...storyMatches, ...signalMatches].slice(0, 8);
  }, [atlas, query, caseMap, model]);

  const handleSelectFocus = useCallback((next: AiFocus) => {
    setFocus(next);
  }, []);

  const chooseSearchResult = useCallback((r: SearchResult) => {
    setQuery('');
    setSearchFocused(false);
    setHover(null);
    if (r.kind === 'case') {
      setFocus({ kind: 'case', id: r.id });
    } else {
      setFocus({ kind: 'signal', id: r.id });
    }
  }, []);

  const handlePublishSubmission = useCallback(
    (sub: AiUserSubmission) => {
      if (onAddSubmission) {
        onAddSubmission(sub);
      } else {
        setLocalSubmissions((prev) => [sub, ...prev]);
      }
      setSubmitterOpen(false);
      setFocus({ kind: 'submission', id: sub.id });
    },
    [onAddSubmission]
  );

  const handleRemoveSubmission = useCallback(
    (id: string) => {
      setRemovedSubIds((prev) => new Set([...prev, id]));
      setLocalSubmissions((prev) => prev.filter((s) => s.id !== id));
      onRemoveSubmission?.(id);
      setFocus((cur) => (cur?.kind === 'submission' && cur.id === id ? null : cur));
    },
    [onRemoveSubmission]
  );

  const handleThresholdsChange = useCallback((low: number, high: number, dragging: boolean) => {
    setGrayLow(low);
    setGrayHigh(high);
    setDraggingRail(dragging);
  }, []);

  const handleFit = useCallback(() => {
    setFocus(null);
    setHover(null);
    setFitNonce((n) => n + 1);
  }, []);

  const handleReset = useCallback(() => {
    if (atlas) {
      setGrayLow(atlas.meta.triageThresholds?.grayLow ?? 0.45);
      setGrayHigh(atlas.meta.triageThresholds?.grayHigh ?? 0.8);
    }
    setFocus(null);
    setHover(null);
    setQuery('');
    setSearchFocused(false);
    setStateFilter(null);
    setFilters(DEFAULT_FILTERS);
    setResetNonce((n) => n + 1);
    setFitNonce((n) => n + 1);
  }, [atlas]);

  const vigieMood: VigieMood = useMemo(() => {
    if (draggingRail) return 'following';
    const refFocus = hover ?? focus;
    if (refFocus?.kind === 'submission') {
      const sub = userSubmissions.find((s) => s.id === refFocus.id);
      if (sub?.verificationState === 'consensus') return 'noted';
      if (sub?.verificationState === 'contested') return 'twisted';
      return 'curious';
    }
    if (refFocus?.kind === 'signal' && model) {
      const sig = model.signalById.get(refFocus.id);
      if (sig) {
        if (sig.relation === 'TWISTED_IT' || (vigieOn && sig.vigieStatus === 'sybil_blocked')) {
          return 'twisted';
        }
        if (sig.relation === 'CALLS_IT_OUT' || (vigieOn && sig.vigieStatus === 'promoted')) {
          return 'noted';
        }
        return 'following';
      }
    }
    if (refFocus?.kind === 'case' && model) {
      const hull = model.ecosystem.hulls.find((h) => h.id === refFocus.id);
      if (hull && hull.twistCount > 0) return 'twisted';
      return 'following';
    }
    if (refFocus?.kind === 'finding') {
      if (refFocus.id === 'twisted' || refFocus.id === 'disputes') return 'twisted';
      if (refFocus.id === 'vigie') return 'noted';
      return 'following';
    }
    if (vigieOn) return 'noted';
    return 'curious';
  }, [draggingRail, hover, focus, model, vigieOn, userSubmissions]);

  const vigieCaption = useMemo(() => {
    if (draggingRail) {
      return `Only links I am ${Math.round(grayLow * 100)}–${Math.round(grayHigh * 100)}% sure about go to people to check.`;
    }
    const refFocus = hover ?? focus;
    if (refFocus?.kind === 'submission') {
      const sub = userSubmissions.find((s) => s.id === refFocus.id);
      if (sub) return `Your test post: ${sub.sourceAuthor} → ${sub.targetAuthor}. I am ${Math.round(sub.confidence * 100)}% sure.`;
    }
    if (refFocus?.kind === 'signal' && model) {
      const sig = model.signalById.get(refFocus.id);
      const cm = sig ? caseMap.get(sig.caseId) : undefined;
      if (sig && cm) {
        return `${short(cm.title, 40)}: ${sig.sourceAuthor} → ${sig.targetAuthor}. I am ${Math.round(sig.confidence * 100)}% sure they are linked.`;
      }
    }
    if (refFocus?.kind === 'case') {
      const cm = caseMap.get(refFocus.id);
      if (cm) return cm.title;
    }
    if (vigieOn) {
      return 'Simulation on: volunteers confirm links, and votes from fake accounts are blocked.';
    }
    return 'Click a story to see the links I found.';
  }, [
    draggingRail,
    grayLow,
    grayHigh,
    hover,
    focus,
    userSubmissions,
    model,
    caseMap,
    vigieOn,
    atlas,
    filters.UNLABELED,
    counts.visible,
    unlabeledTotalCount,
  ]);

  const tour = useTour('map-ai', AI_TOUR, status === 'ready');
  const storyOpen = status === 'ready' && focus?.kind === 'case' && mode === 'ecosystem';
  const sheetOpen = status === 'ready' && focus?.kind === 'signal';
  const storyTour = useTour('map-ai-story', STORY_TOUR, storyOpen);
  const compareTour = useTour('compare', COMPARE_TOUR, sheetOpen);

  // Vigie's guided moves on this lens
  const vigieHome = useRef<() => void>(() => {});
  const vigieMoves = useMemo<VigieMove[]>(() => {
    if (!atlas) return [];
    const out: VigieMove[] = [];
    const twist = atlas.signals
      .filter((s) => s.relation === 'TWISTED_IT')
      .sort((a, b) => b.impactScore - a.impactScore || b.confidence - a.confidence)[0];
    if (twist)
      out.push({
        id: 'twist',
        label: 'Show me a changed wording',
        line: 'This post repeats its source but changes the words.',
        mood: 'twisted',
        run: () => {
          setMode('ecosystem');
          setFocus({ kind: 'signal', id: twist.id });
          return '.cs-sheet';
        },
      });
    out.push({
      id: 'needs',
      label: 'Which links need a person?',
      line: 'I’m not sure about these. People check them in Switchboard.',
      mood: 'curious',
      run: () => {
        setCollapsed(false);
        setFocus({ kind: 'finding', id: 'grayzone' });
        return '.af-f-item.on';
      },
    });
    const perCase = new Map<string, number>();
    atlas.signals.forEach((s) => perCase.set(s.caseId, (perCase.get(s.caseId) ?? 0) + 1));
    const busiest = [...perCase.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (busiest)
      out.push({
        id: 'busiest',
        label: 'Open the busiest story',
        line: 'Here is everything I linked to this story.',
        mood: 'following',
        run: () => {
          setMode('ecosystem');
          setFocus({ kind: 'case', id: busiest });
          return '.af-bloom-layer > .af-bloom-ring:nth-of-type(2)';
        },
      });
    return out;
  }, [atlas]);
  // Vigie comes home when what it showed is cleared, or the layout changes
  useEffect(() => {
    if (!focus) vigieHome.current();
  }, [focus]);
  useEffect(() => () => vigieHome.current(), [mode]);

  if (status === 'loading') {
    return (
      <div className="af-root">
        <div className="af-loading">{tx('Vigie is loading its links…')}</div>
      </div>
    );
  }

  if (status === 'missing' || !atlas || !model) {
    return (
      <div className="af-root">
        <div className="af-setup">
          <h2>{tx('Vigie’s links are unavailable')}</h2>
          <p>
            {tx('Vigie’s link index could not be loaded from')} <code>{tx('/ai/ai_atlas.json')}</code>{tx('. Generate or restore the compiled atlas dataset, then reload this view.')}
          </p>
        </div>
      </div>
    );
  }

  const toggleFilter = (key: keyof AiStampFilters) => {
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const dossierFocus =
    focus && (focus.kind === 'signal' || focus.kind === 'submission' || (focus.kind === 'case' && mode === 'triage'))
      ? focus
      : null;

  const activeCaseIdForSubmitter =
    focus?.kind === 'case'
      ? focus.id
      : focus?.kind === 'signal'
        ? model.signalById.get(focus.id)?.caseId ?? null
        : focus?.kind === 'submission'
          ? userSubmissions.find((s) => s.id === focus.id)?.caseId ?? null
          : null;

  const leftInset = collapsed || isNarrow ? 0 : 304;
  const topInset = isNarrow ? 52 : collapsed ? 46 : 0;
  const bottomInset = dossierFocus && !isNarrow ? (dossierFocus.kind === 'signal' ? 470 : 228) : 0;

  return (
    <div className={`af-root ${embedded ? 'embedded' : ''}`}>
      {!embedded && (
        <div className="af-head">
          <div className="af-title">
            <div className="af-title-row">
              <h1>
                {tx('Vigie’s links —')} {counts.visible} {plural(counts.visible, 'active link', 'active links')},{' '}
                {atlas.cases.length} {plural(atlas.cases.length, 'story', 'stories')}
              </h1>
              {vigieOn && (
                <span className="af-sim-banner" role="status">
                  {tx('Simulation, not real volunteers')}
                </span>
              )}
            </div>
            <div className="af-sub">
              {tx(mode === 'ecosystem'
                ? 'Drag nodes or story pins freely · Zoom in for post-it cards · Click any story to bloom its connections radially.'
                : 'Left to right: how sure Vigie is. Only the middle band goes to people to check.')}
            </div>
          </div>
          <div className="af-head-stats">
            {mode === 'ecosystem' ? (
              <>
                <div className="af-head-stat">
                  <b>{counts.visible}</b>
                  <span>{tx('Active links')}</span>
                </div>
                <div className="af-head-stat cut">
                  <b>{twistedVisibleCount}</b>
                  <span>{tx('Framing twists')}</span>
                </div>
                <div className="af-head-stat note">
                  <b>{stateCounts.consensus}</b>
                  <span>{vigieOn ? 'Confirmed (simulated)' : 'Confirmed'}</span>
                </div>
              </>
            ) : (
              <>
                <div className="af-head-stat">
                  <b>{counts.gray}</b>
                  <span>{tx('Review zone')}</span>
                </div>
                <div className={`af-head-stat ${vigieOn ? 'note' : ''}`}>
                  <b>{counts.auto}</b>
                  <span>{vigieOn ? 'Auto + Sim' : 'Auto-Draft'}</span>
                </div>
                <div className="af-head-stat">
                  <b>{counts.pruned}</b>
                  <span>{tx('Held back')}</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Apple-Minimal 5-Control Toolbar (Legend lives visibly on the canvas below) */}
      <div className="af-toolbar">
        <div className="af-seg" role="tablist" aria-label={tx('AI Field layout')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ecosystem'}
            className={mode === 'ecosystem' ? 'on' : ''}
            onClick={() => setMode('ecosystem')}
          >
            {tx('Map')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'triage'}
            className={mode === 'triage' ? 'on' : ''}
            onClick={() => setMode('triage')}
          >
            {tx('By how sure Vigie is')}
          </button>
        </div>

        <div className="af-search" ref={searchWrapRef}>
          <input
            ref={searchInputRef}
            id="af-search"
            name="af-search"
            value={query}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchFocused(true);
            }}
            placeholder={tx('Find a story, account or phrase')}
            aria-label={tx('Search stories, authors, or phrases')}
            aria-expanded={searchFocused && searchResults.length > 0}
            autoComplete="off"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchResults[0]) {
                e.preventDefault();
                chooseSearchResult(searchResults[0]);
              }
              if (e.key === 'Escape') {
                setQuery('');
                setSearchFocused(false);
              }
            }}
          />
          {query.length > 0 && (
            <button
              type="button"
              className="af-search-clear"
              aria-label={tx('Clear search')}
              onClick={() => {
                setQuery('');
                setSearchFocused(false);
              }}
            >
              ×
            </button>
          )}
          {searchFocused && searchResults.length > 0 && (
            <div className="af-search-results" role="listbox" aria-label={tx('Search matches')}>
              {searchResults.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  role="option"
                  className="af-sr-row"
                  onClick={() => chooseSearchResult(r)}
                >
                  <span className={`af-sr-badge ${r.badgeTone ?? 'ink'}`}>{r.badge}</span>
                  <span className="af-sr-text">
                    <b>{short(r.label, 42)}</b>
                    <span>{short(r.sub, 56)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          aria-pressed={vigieOn}
          className={`af-tb shield ${vigieOn ? 'on' : ''}`}
          onClick={() => setVigieOn((v) => !v)}
          title={tx('Simulate volunteers checking the links: real agreement confirms a link, fake-account votes are blocked')}
        >
          {tx('Simulate volunteers')}
        </button>

        <button
          type="button"
          className="tour-help"
          onClick={() => (sheetOpen ? compareTour.start() : storyOpen ? storyTour.start() : tour.start())}
        >
          {tx('How to read this')}
        </button>

        <button type="button" className="af-tb" onClick={handleReset} title={tx('Reset filters and node positions')}>
          {tx('Reset')}
        </button>

        <button
          type="button"
          className="af-tb feed af-feed-btn"
          onClick={() => setSubmitterOpen(true)}
          title={tx('Paste a post and a source to see what Vigie makes of it')}
        >
          {tx('+ Try your own post')}
        </button>
        {embedded && vigieOn && (
          <span className="af-sim-banner" role="status">
            {tx('Simulation, not real volunteers')}
          </span>
        )}
      </div>

      <div className="af-stage">
        <AiFieldStage
          atlas={atlas}
          model={model}
          mode={mode}
          vigieOn={vigieOn}
          grayLow={grayLow}
          grayHigh={grayHigh}
          leftInset={leftInset}
          topInset={topInset}
          bottomInset={bottomInset}
          visibleIds={visibleIds}
          focus={focus}
          hover={hover}
          userSubmissions={userSubmissions}
          spotlightSignalIds={spotlightSignalIds}
          fitNonce={fitNonce}
          resetNonce={resetNonce}
          caseMap={caseMap}
          postMap={postMap}
          onSelectFocus={handleSelectFocus}
          onHoverFocus={setHover}
          onThresholdsChange={handleThresholdsChange}
        />

        <aside
          className={`af-findings ${collapsed ? 'collapsed' : ''}`}
          aria-label={tx('What Albert found')}
        >
          <button
            type="button"
            className="af-f-head"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((c) => !c)}
          >
            <span className="af-f-dot" aria-hidden="true" />
            <span>{tx('What Vigie found')}</span>
            <span className="af-f-head-chev">{collapsed ? '+' : '−'}</span>
          </button>
          {!collapsed && (
            <>
              {findings.map((f) => {
                const isOn = focus?.kind === 'finding' && focus.id === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={`af-f-item ${f.tone ?? ''} ${isOn ? 'on' : ''}`}
                    aria-pressed={isOn}
                    onMouseEnter={() => setHover({ kind: 'finding', id: f.id })}
                    onMouseLeave={() =>
                      setHover((cur) => (cur?.kind === 'finding' && cur.id === f.id ? null : cur))
                    }
                    onClick={() => {
                      if (isOn) {
                        setFocus(null);
                        setFitNonce((n) => n + 1);
                      } else {
                        setFocus({ kind: 'finding', id: f.id });
                      }
                    }}
                  >
                    <b>{f.figure}</b>
                    <span>{tx(f.text)}</span>
                  </button>
                );
              })}
              <div className="af-f-foot">{tx('Vigie reads with Albert AI.')}</div>
            </>
          )}
        </aside>

        {/* Vigie's dock; it steps aside while the Compare sheet covers the bottom of the map */}
        <VigieDock
          id="map-ai"
          className={`af-dock ${dossierFocus && !isNarrow ? 'above-deck' : ''} ${dossierFocus?.kind === 'signal' ? 'is-hidden' : ''}`}
          line={vigieCaption}
          mood={vigieMood}
          moves={vigieMoves}
          compact={dossierFocus != null}
          onReady={(api) => (vigieHome.current = api.home)}
        />

        {/* Permanent Visual Key & Interactive Filter Dock (inspired by editorial diagrams) */}
        {!isNarrow && !dossierFocus && focus?.kind !== 'case' && (
          <div
            className="af-legend-dock"
            role="region"
            aria-label={tx('Symbol and line key')}
          >
            <div className="af-ld-group" role="group" aria-label={tx('Filter by symbol')}>
              <button
                type="button"
                className="af-filter-btn"
                aria-pressed={filters.TWISTED_IT}
                onClick={() => toggleFilter('TWISTED_IT')}
              >
                <i className="af-swatch cut" aria-hidden="true" />
                <span>{tx('Wording changed')}</span>
              </button>
              <button
                type="button"
                className="af-filter-btn"
                aria-pressed={filters.CALLS_IT_OUT}
                onClick={() => toggleFilter('CALLS_IT_OUT')}
              >
                <i className="af-swatch note" aria-hidden="true" />
                <span>{tx('Calls out')}</span>
              </button>
              <button
                type="button"
                className="af-filter-btn"
                aria-pressed={filters.SAME_STORY}
                onClick={() => toggleFilter('SAME_STORY')}
              >
                <i className="af-swatch same" aria-hidden="true" />
                <span>{tx('Same story')}</span>
              </button>
              <button
                type="button"
                className="af-filter-btn"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
              >
                <span>{tx('More filters')} {moreOpen ? '▴' : '▾'}</span>
              </button>
            </div>

            {moreOpen && (
            <div className="af-ld-more">
            <div className="af-ld-group" role="group" aria-label={tx('More filters')}>
              <button
                type="button"
                className="af-filter-btn"
                aria-pressed={filters.UNLABELED}
                onClick={() => toggleFilter('UNLABELED')}
                title={tx('AI topic similarity matches (all 171 pairs across stories)')}
              >
                <i className="af-swatch unlabeled" aria-hidden="true" />
                <span>Topic match ({unlabeledTotalCount})</span>
              </button>
              <button
                type="button"
                className="af-filter-btn dispute-only"
                aria-pressed={filters.disputedOnly}
                onClick={() => toggleFilter('disputedOnly')}
                title={tx('Show only links where the two AI models disagreed')}
              >
                <i className="af-swatch dispute" aria-hidden="true" />
                <span>Vigie’s two readings disagree ({disputedCount})</span>
              </button>
            </div>

                <div className="af-ld-group" role="group" aria-label={tx('Filter by verification line')}>
                  {STATE_ITEMS.map((item) => {
                    const isOn = stateFilter === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        className={`af-state-pill ${item.key} ${isOn ? 'on' : ''}`}
                        aria-pressed={isOn}
                        title={tx(item.tip)}
                        onClick={() => setStateFilter((cur) => (cur === item.key ? null : item.key))}
                      >
                        <i className={`af-state-swatch af-state-line ${item.key}`} aria-hidden="true" />
                        <span>{tx(item.label)}</span>
                        <span className="af-dispute-count">({stateCounts[item.key]})</span>
                      </button>
                    );
                  })}
                </div>
            </div>
            )}
          </div>
        )}

        {counts.visible === 0 && (
          <div className="af-empty-filter">
            <span>{tx('No links match the active filters.')}</span>
            <button type="button" className="af-tb" onClick={handleReset}>
              {tx('Reset filters')}
            </button>
          </div>
        )}

        {dossierFocus && (
          <AiEditorialDossier
            atlas={atlas}
            focus={dossierFocus}
            visibleSignals={visibleSignals}
            userSubmissions={userSubmissions}
            postMap={postMap}
            caseMap={caseMap}
            vigieOn={vigieOn}
            grayLow={grayLow}
            grayHigh={grayHigh}
            onSelectSignal={(signalId) => {
              setFocus({ kind: 'signal', id: signalId });
            }}
            onSelectCase={(caseId) => {
              setFocus({ kind: 'case', id: caseId });
            }}
            onRemoveSubmission={handleRemoveSubmission}
            onClose={() => {
              setFocus(null);
            }}
            onOpenCase={onOpenCase}
            onOpenAiCase={onOpenAiCase}
            onOpenSwitchboard={onOpenSwitchboard}
          />
        )}

        {submitterOpen && (
          <AiFeedSubmitter
            atlas={atlas}
            defaultCaseId={activeCaseIdForSubmitter}
            onClose={() => setSubmitterOpen(false)}
            onPublishSubmission={handlePublishSubmission}
          />
        )}
      </div>

      <footer className="af-footbar">
        <span className="af-foot-hint">
          {tx(mode === 'ecosystem'
            ? 'Click a story to see its links · scroll to zoom'
            : 'Click a dot to read the link')}
        </span>
        <span
          className={`af-foot-count ${counts.visible < atlas.signals.length ? 'filtered' : ''}`}
        >
          {tx('Showing')} {counts.visible} {tx('of')} {atlas.signals.length}{' '}
          {plural(atlas.signals.length, 'link', 'links')}
          {userSubmissions.length > 0
            ? ` + ${userSubmissions.length} live ${plural(userSubmissions.length, 'submission', 'submissions')}`
            : ''}
        </span>
      </footer>
      {tour.layer}
      {storyTour.layer}
      {compareTour.layer}
    </div>
  );
}
