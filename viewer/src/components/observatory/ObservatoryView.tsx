import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UniverseView, type MapLens } from '../UniverseView';
import { RouteMapView } from '../routemap/RouteMapView';
import { AiCaseView } from '../aifield/AiCaseView';
import type { EcoCase } from '../../universe/ecosystem';
import type { AiUserSubmission } from '../../aifield/types';
import type { CaseGraph } from '../../types';
import { formatGap } from '../../routemap/buildRoute';
import { fmtMs } from '../routemap/format';
import { assetUrl } from '../../assetUrl';
import { Flame } from 'lucide-react';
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

type Open = { id: string; layer: 'route' | 'ai'; signalId?: string | null };

const num = (id: string) => id.replace(/^fr-/, '');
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
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [cases, setCases] = useState<EcoCase[]>([]);
  const [open, setOpen] = useState<Open | null>(null);
  const [graph, setGraph] = useState<CaseGraph | null>(null);
  const [hoverStory, setHoverStory] = useState<string | null>(null);
  const landed = useRef(false);

  /* hot topics: the stories whose spreading post was seen most, then the most recent */
  const hot = useMemo(() => [...cases].sort((a, b) => b.views - a.views || (b.seedMs ?? 0) - (a.seedMs ?? 0)), [cases]);
  const byId = useMemo(() => new Map(cases.map((c) => [c.id, c])), [cases]);
  const fileOf = (id: string) => byId.get(id)?.file ?? `${id}.graph.json`;

  // a story opens in the reading you were already using (Verified route by default)
  const openStory = useCallback((id: string, layer?: Open['layer'], signalId?: string | null) => {
    setHoverStory(null);
    setOpen((prev) => ({ id, layer: layer ?? prev?.layer ?? 'route', signalId }));
  }, []);
  // the map hands over story files on double-click, and story ids elsewhere
  const openFromMap = useCallback((fileOrId: string) => openStory(fileOrId.replace(/\.graph\.json$/, '')), [openStory]);

  // the Observatory opens on its most-seen story; after that, the reader decides
  useEffect(() => {
    if (landed.current || !hot.length) return;
    landed.current = true;
    setOpen((prev) => prev ?? { id: hot[0].id, layer: 'route' });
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

  // Esc closes a story and brings the map back, unless a dialog inside the story is handling it
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      setOpen(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const stories = hot.map((c) => ({ value: c.file, label: c.title }));
  const current = open ? byId.get(open.id) : undefined;

  return (
    <div className="obs-root">
      <div className="obs-bar">
        {/* the map puts its search here, and its help and legend while it is shown */}
        <div className="obs-tools" ref={setSlot} />
      </div>

      <aside className="obs-list" aria-label="Hot topics">
        <div className="obs-list-head">
          <h2>
            <Flame size={22} strokeWidth={2.4} aria-hidden="true" className="obs-flame" />
            Hot topics
          </h2>
        </div>
        <ol>
          {hot.map((c, i) => (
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
                  <b>{num(c.id)}</b>
                </span>
                <span className="obs-topic-text">
                  <span className="obs-topic-title" lang="fr">
                    {c.title}
                  </span>
                  <span className="obs-topic-meta">
                    {i < 3 && c.views > 0 && (
                      <span className="obs-fire" aria-label={`Hot, rank ${i + 1}`}>
                        {Array.from({ length: 3 - i }, (_, k) => (
                          <Flame key={k} size={14} strokeWidth={2.4} aria-hidden="true" />
                        ))}
                      </span>
                    )}
                    {c.views > 0 ? `${compact(c.views)} views` : c.seedMs != null ? fmtMs(c.seedMs, { year: true, time: false }) : ''}
                    {c.correctionMs != null && ` · Note after ${formatGap(c.correctionMs)}`}
                    {c.cutFrom && <i className="obs-cut">Context cut</i>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </aside>

      <main className="obs-main">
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
            onShowMap={() => setOpen(null)}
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
                stories={stories}
                currentStory={fileOf(open.id)}
                onPickStory={(file) => openStory(file.replace(/\.graph\.json$/, ''), 'route')}
                onOpenAi={() => openStory(open.id, 'ai')}
                onOpenMap={() => setOpen(null)}
              />
            </div>
          ) : (
            <div className="obs-loading">Opening {current ? `story ${num(current.id)}` : 'the story'}…</div>
          ))}

        {open?.layer === 'ai' && (
          <div className="obs-case">
            <AiCaseView
              initialCaseId={open.id}
              initialSignalId={open.signalId ?? null}
              userSubmissions={userSubmissions}
              onOpenField={() => {
                setOpen(null);
                onLensChange('ai');
              }}
              onOpenDeterministicCase={(id) => openStory(id, 'route')}
              onOpenSwitchboard={onOpenSwitchboard}
              onOpenSubmitter={onOpenSubmitter}
            />
          </div>
        )}
      </main>
    </div>
  );
}
