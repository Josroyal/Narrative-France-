import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UniverseView, type MapLens } from '../UniverseView';
import { RouteMapView } from '../routemap/RouteMapView';
import { AiCaseView } from '../aifield/AiCaseView';
import type { EcoCase } from '../../universe/ecosystem';
import type { AiUserSubmission } from '../../aifield/types';
import type { CaseGraph } from '../../types';
import { fmtMs } from '../routemap/format';
import { assetUrl } from '../../assetUrl';
import { ObservatoryHome } from './ObservatoryHome';
import { StoryCurtain } from './StoryCurtain';
import { CATEGORIES, categoryOfCase } from './categories';
import { useT } from '../../i18n/i18n';
import { routeNeedsReaders } from '../../aifield/communityRoutes';
import { Title } from '../../i18n/PostTranslation';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import './observatory.css';

/**
 * The Observatory: the map and the stories in one place.
 * Top: one search (stories, sources, public accounts) with the map's help and legend beside it.
 * Left: the stories, most-seen first ("hot topics"). Right: the map (Network or Vigie AI) until a
 * story is opened; then that story's own view, with its Verified route / What Vigie found switch.
 * The map and the story views are the existing components, unchanged in what they can do; the map
 * stays mounted while a story is open so the search keeps working and the map returns as it was.
 */
interface ObservatoryViewProps {
  availableFiles: string[];
  lens: MapLens;
  onLensChange: (lens: MapLens) => void;
  userSubmissions: AiUserSubmission[];
  onAddSubmission: (sub: AiUserSubmission) => void;
  onRemoveSubmission: (id: string) => void;
  onOpenSwitchboard: () => void;
  onOpenSubmitter: (caseId?: string) => void;
}

/** `sheet`: open that link's panel on arrival */
type Open = { id: string; layer: 'route' | 'ai'; signalId?: string | null; sheet?: boolean };

const compact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

export function ObservatoryView({
  availableFiles,
  lens,
  onLensChange,
  userSubmissions,
  onAddSubmission,
  onRemoveSubmission,
  onOpenSwitchboard,
  onOpenSubmitter,
}: ObservatoryViewProps) {
  const tr = useT();
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [cases, setCases] = useState<EcoCase[]>([]);
  const [open, setOpen] = useState<Open | null>(null);
  /* the story the reader left for the map: the map offers the way back to it */
  const [returnTo, setReturnTo] = useState<Open | null>(null);
  const [graph, setGraph] = useState<CaseGraph | null>(null);
  const [hoverStory, setHoverStory] = useState<string | null>(null);
  const landed = useRef(false);
  /* the Observatory opens on its home: one search, the hottest stories, the topics */
  const [home, setHome] = useState(true);
  /* the left column can fold away so the graph gets the full width */
  const [folded, setFolded] = useState(false);
  /* the category the reader came through: the left column lists its topics */
  const [categoryId, setCategoryId] = useState('politics');
  const category = CATEGORIES.find((c) => c.id === categoryId) ?? CATEGORIES[0];

  /* hot topics: the stories whose spreading post was seen most, then the most recent */
  const hot = useMemo(() => [...cases].sort((a, b) => b.views - a.views || (b.seedMs ?? 0) - (a.seedMs ?? 0)), [cases]);
  const byId = useMemo(() => new Map(cases.map((c) => [c.id, c])), [cases]);
  const fileOf = (id: string) => byId.get(id)?.file ?? `${id}.graph.json`;

  // a story opens on What Vigie found; the Verified route comes after, as the result. A story whose
  // Verified route readers haven't made yet never opens on it.
  // Opening a story from the Observatory home plays the landing's curtain: the circle closes first, then
  // the story is built behind it (building it holds the page still for a moment, which would freeze the
  // circle), then it fades. Inside the Observatory, stories open straight away.
  const [curtain, setCurtain] = useState<{ key: number; target: Open; fromHome: boolean; covered: boolean } | null>(null);
  const curtainRef = useRef(curtain);
  curtainRef.current = curtain;
  const [aiReadyFor, setAiReadyFor] = useState<string | null>(null);
  const go = useCallback((target: Open, fromHome = false) => {
    setHoverStory(null);
    setCurtain({ key: Date.now(), target, fromHome, covered: false });
  }, []);
  const onCovered = useCallback(() => {
    const c = curtainRef.current;
    if (!c) return;
    if (c.fromHome) setHome(false);
    setOpen(c.target);
    setCurtain({ ...c, covered: true });
  }, []);
  const endCurtain = useCallback(() => {
    // if the circle never finished (a paused tab), still open the story the reader picked
    const c = curtainRef.current;
    if (c && !c.covered) {
      if (c.fromHome) setHome(false);
      setOpen(c.target);
    }
    setCurtain(null);
  }, []);

  const openStory = useCallback((id: string, layer?: Open['layer'], signalId?: string | null, sheet = false) => {
    setHoverStory(null);
    setOpen({ id, layer: routeNeedsReaders(id) ? 'ai' : layer ?? 'ai', signalId, sheet });
  }, []);
  // the map hands over story files on double-click, and story ids elsewhere
  const openFromMap = useCallback((fileOrId: string) => openStory(fileOrId.replace(/\.graph\.json$/, '')), [openStory]);
  // leaving a story for the map keeps it, so the map can lead back to it
  const showMap = useCallback(() => {
    setOpen((prev) => {
      if (prev) setReturnTo(prev);
      return null;
    });
  }, []);

  // the Observatory opens on its most-seen story; after that, the reader decides
  useEffect(() => {
    if (landed.current || !hot.length) return;
    landed.current = true;
    setOpen((prev) => prev ?? { id: hot[0].id, layer: 'ai' });
  }, [hot]);

  // the verified route needs the story's graph
  useEffect(() => {
    if (!open || open.layer !== 'route') return;
    let live = true;
    setGraph((g) => (g?.case.id === open.id ? g : null));
    fetch(assetUrl(`/exports/${fileOf(open.id)}`))
      .then((r) => r.json())
      .then((g: CaseGraph) => live && setGraph(g))
      .catch(() => live && setGraph(null));
    return () => {
      live = false;
    };
  }, [open?.id, open?.layer]); // eslint-disable-line react-hooks/exhaustive-deps

  const storyReady =
    open?.layer === 'route' ? graph?.case.id === open.id : open?.layer === 'ai' ? aiReadyFor === open.id : false;
  const curtainEl = curtain && (
    <StoryCurtain
      key={curtain.key}
      title={byId.get(curtain.target.id)?.title ?? ''}
      ready={curtain.covered && storyReady}
      onOpened={onCovered}
      onDone={endCurtain}
    />
  );

  // Esc closes a story and brings the map back, unless a dialog inside the story is handling it
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      showMap();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, showMap]);

  const topics = useMemo(
    () => (category.live ? cases.filter((c) => categoryOfCase(c.id) === category.id).sort((a, b) => (b.seedMs ?? 0) - (a.seedMs ?? 0)) : []),
    [cases, category.id, category.live]
  );

  // the curtain stays the same element across home → story, so it never restarts
  if (home) {
    return (
      <>
        <ObservatoryHome
          availableFiles={availableFiles}
          initialCategory={categoryId}
          onOpenStory={(id, cat) => {
            setCategoryId(cat);
            landed.current = true;
            go({ id, layer: 'ai' }, true);
          }}
        />
        {curtainEl}
      </>
    );
  }
  const current = open ? byId.get(open.id) : undefined;

  return (
    <>
    <div className={`obs-root ${folded ? 'folded' : ''} ${open ? 'has-open' : ''}`}>
      <div className="obs-bar">
        <button type="button" className="obs-home" onClick={() => setHome(true)}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M10 3 L5 8 L10 13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {tr('All categories')}
        </button>
        <button type="button" className="obs-fold" onClick={() => setFolded(true)} aria-label={tr('Hide the topics panel')} title={tr('Hide the topics panel')}>
          <PanelLeftClose size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        {/* the map puts its search here, and its help and legend while it is shown */}
        <div className="obs-tools" ref={setSlot} />
      </div>

      <aside className="obs-list" aria-label={tr('{c} topics', { c: tr(category.name) })}>
        <div className="obs-list-head">
          <h2>
            <category.Icon size={20} strokeWidth={2.2} aria-hidden="true" />
            {tr(category.name)}
          </h2>
        </div>
        <ol>
          {topics.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={`obs-topic ${open?.id === c.id ? 'on' : ''}`}
                aria-current={open?.id === c.id ? 'true' : undefined}
                onClick={() => openStory(c.id)}
                onMouseEnter={() => !open && setHoverStory(c.id)}
                onMouseLeave={() => setHoverStory(null)}
                onFocus={() => !open && setHoverStory(c.id)}
                onBlur={() => setHoverStory(null)}
              >
                <span className="obs-thumb">
                  {c.image ? <img src={assetUrl(c.image)} alt="" loading="lazy" /> : null}
                </span>
                <span className="obs-topic-text">
                  <span className="obs-topic-title">
                    <Title text={c.title} />
                  </span>
                  <span className="obs-topic-meta">
                    {c.seedMs != null && fmtMs(c.seedMs, { year: true, time: false })}
                    {c.views > 0 && ` · ${tr('{n} views', { n: compact(c.views) })}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </aside>

      <main className="obs-main">
        {folded && (
          <button type="button" className="obs-unfold" onClick={() => setFolded(false)} aria-label={tr('Show the {c} topics', { c: tr(category.name) })} title={tr('Show the {c} topics', { c: tr(category.name) })}>
            <PanelLeftOpen size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
        {/* the map stays mounted while a story is open */}
        <div className="obs-map" hidden={Boolean(open)}>
          <UniverseView
            availableFiles={availableFiles}
            onSelectCase={openFromMap}
            lens={lens}
            onLensChange={onLensChange}
            userSubmissions={userSubmissions}
            onAddSubmission={onAddSubmission}
            onRemoveSubmission={onRemoveSubmission}
            onOpenAiCase={(id, signalId) => openStory(id, 'ai', signalId)}
            onOpenSwitchboard={onOpenSwitchboard}
            toolsSlot={slot}
            hidden={Boolean(open)}
            onCases={setCases}
            onOpenStory={openStory}
            onShowMap={showMap}
            backTo={!open && returnTo ? { title: byId.get(returnTo.id)?.title ?? '', onBack: () => setOpen(returnTo) } : null}
            hideHeader
            hideFindings
            hoverStory={hoverStory}
          />
        </div>

        {open?.layer === 'route' &&
          (graph && graph.case.id === open.id ? (
            <div className="obs-case">
              <RouteMapView
                key={graph.case.id}
                graph={graph}
                onOpenAi={(linkId) => openStory(open.id, 'ai', linkId ?? null, Boolean(linkId))}
                onOpenMap={showMap}
              />
            </div>
          ) : (
            <div className="obs-loading">{tr('Opening the story…')}</div>
          ))}

        {open?.layer === 'ai' && (
          <div className="obs-case">
            <AiCaseView
              initialCaseId={open.id}
              initialSignalId={open.signalId ?? null}
              openLinkId={open.sheet ? open.signalId ?? null : null}
              onReady={setAiReadyFor}
              userSubmissions={userSubmissions}
              onOpenField={() => {
                showMap();
                onLensChange('ai');
              }}
              onOpenDeterministicCase={(id) => openStory(id, 'route')}
              onOpenSwitchboard={onOpenSwitchboard}
              onOpenSubmitter={onOpenSubmitter}
              plainTitle
            />
          </div>
        )}
      </main>
    </div>
    {curtainEl}
    </>
  );
}
