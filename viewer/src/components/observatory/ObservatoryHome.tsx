import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FireIcon } from './FireIcon';
import { buildEcosystem, type EcoCase, type EcosystemFile } from '../../universe/ecosystem';
import type { CaseGraph } from '../../types';
import { formatGap } from '../../routemap/buildRoute';
import { assetUrl } from '../../assetUrl';
import { Vigie } from '../mascot/Vigie';
import { CATEGORIES, categoryOfCase } from './categories';
import { storyScore } from './storySearch';
import { useLang, useT, useTitleTranslator } from '../../i18n/i18n';
import { Title } from '../../i18n/PostTranslation';

/**
 * The Observatory's front door, all on the first screen: one question and a big search; the five
 * most-seen stories sliding slowly past; the categories as stations on one transit line. Picking a
 * station opens its topics under the line. Politics holds the stories we have traced and opens
 * them; the other categories show sample topics, labelled as such, until their stories are collected.
 */
interface ObservatoryHomeProps {
  availableFiles: string[];
  /** the story and the category it was opened from */
  onOpenStory: (caseId: string, categoryId: string) => void;
  /** the category to show selected; Politics on first arrival */
  initialCategory?: string;
}

const compact = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
/** sample dates are written "12 Nov 2026"; in French the month follows the language */
const MONTHS_FR: Record<string, string> = { Jan: 'janv.', Feb: 'févr.', Mar: 'mars', Apr: 'avr.', May: 'mai', Jun: 'juin', Jul: 'juil.', Aug: 'août', Sep: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'déc.' };
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function StoryPic({ c, size }: { c: EcoCase; size: 'sm' | 'md' | 'lg' }) {
  return <span className={`oh-pic ${size}`}>{c.image ? <img src={assetUrl(c.image)} alt="" loading="lazy" /> : null}</span>;
}

function Fire({ rank, size = 15 }: { rank: number; size?: number }) {
  const tr = useT();
  if (rank > 2) return null;
  return (
    <span className="oh-fire" aria-label={tr('Hot, rank {n}', { n: rank + 1 })}>
      {Array.from({ length: 3 - rank }, (_, k) => (
        <FireIcon key={k} size={size} />
      ))}
    </span>
  );
}

export function ObservatoryHome({ availableFiles, onOpenStory, initialCategory = 'politics' }: ObservatoryHomeProps) {
  const tr = useT();
  const { lang } = useLang();
  const titleOf = useTitleTranslator();
  const views = (n: number) => tr('{n} views', { n: compact(n) });
  const noteAfter = (ms: number) => tr('Note after {t}', { t: formatGap(ms) });
  const [cases, setCases] = useState<EcoCase[]>([]);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  // a category is always shown selected, so readers see the stations can be picked
  const [category, setCategory] = useState<string>(initialCategory);
  const firstCategory = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  /* the hot strip drifts slowly left on its own; a sideways two-finger swipe on a trackpad (or
     shift + wheel) pushes it faster either way, and pointing at it stops the drift */
  useEffect(() => {
    const rail = railRef.current;
    const track = trackRef.current;
    if (!rail || !track || !cases.length) return;
    const reduce = reduceMotion();
    let offset = 0;
    let hovering = false;
    let last = performance.now();
    let raf = 0;
    const half = () => track.scrollWidth / 2;
    const draw = () => {
      const h = half();
      if (h > 0) offset = ((offset % h) + h) % h;
      track.style.transform = `translateX(${-offset}px)`;
    };
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!hovering && !reduce) offset += (half() / 70) * dt; // one loop every 70 s
      draw();
      raf = requestAnimationFrame(tick);
    };
    const onWheel = (e: WheelEvent) => {
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!dx) return; // vertical scrolling still scrolls the page
      e.preventDefault();
      offset += dx;
      draw();
    };
    const enter = () => (hovering = true);
    const leave = () => (hovering = false);
    rail.addEventListener('wheel', onWheel, { passive: false });
    rail.addEventListener('pointerenter', enter);
    rail.addEventListener('pointerleave', leave);
    rail.addEventListener('focusin', enter);
    rail.addEventListener('focusout', leave);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      rail.removeEventListener('wheel', onWheel);
      rail.removeEventListener('pointerenter', enter);
      rail.removeEventListener('pointerleave', leave);
      rail.removeEventListener('focusin', enter);
      rail.removeEventListener('focusout', leave);
    };
  }, [cases.length]);

  // the same stories, figures and order as the Observatory's Hot topics
  useEffect(() => {
    if (!availableFiles.length) return;
    let live = true;
    Promise.all([
      fetch(assetUrl('/exports/ecosystem.json')).then((r) => r.json() as Promise<EcosystemFile>),
      Promise.all(
        availableFiles.map((file) =>
          fetch(assetUrl(`/exports/${file}`))
            .then((r) => (r.ok ? (r.json() as Promise<CaseGraph>) : null))
            .then((graph) => (graph ? { file, graph } : null))
            .catch(() => null)
        )
      ),
    ])
      .then(([eco, list]) => {
        if (!live) return;
        const graphs = list.filter((g): g is { file: string; graph: CaseGraph } => g !== null);
        setCases(buildEcosystem(eco, graphs).cases);
      })
      .catch(() => live && setCases([]));
    return () => {
      live = false;
    };
  }, [availableFiles]);

  const hot = useMemo(() => [...cases].sort((a, b) => b.views - a.views || (b.seedMs ?? 0) - (a.seedMs ?? 0)), [cases]);
  const rank = useMemo(() => new Map(hot.map((c, i) => [c.id, i])), [hot]);
  const top5 = hot.slice(0, 5);
  const results = useMemo(() => {
    if (query.trim().length < 2) return [];
    return hot
      .map((c) => ({
        c,
        score: storyScore(query, [
          { text: c.title, weight: 1 },
          { text: titleOf(c.title), weight: 1 },
          { text: c.noteText, weight: 0.5 },
          { text: titleOf(c.noteText), weight: 0.5 },
        ]),
      }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score) // ties keep the hot order
      .slice(0, 6)
      .map((r) => r.c);
  }, [hot, query, titleOf]);
  useEffect(() => setActive(0), [query]);
  const showResults = focused && query.trim().length >= 2;
  const picked = CATEGORIES.find((c) => c.id === category) ?? null;
  const pickedCases = useMemo(
    () => (picked?.live ? hot.filter((c) => categoryOfCase(c.id) === picked.id) : []),
    [hot, picked]
  );
  const countOf = (id: string) => {
    const cat = CATEGORIES.find((c) => c.id === id);
    if (cat?.live) return cases.filter((c) => categoryOfCase(c.id) === id).length || (id === 'politics' ? 12 : 0);
    return cat?.topics.length ?? 0;
  };

  // a category's topics open under the line: bring them into view
  useLayoutEffect(() => {
    if (firstCategory.current) {
      firstCategory.current = false;
      return;
    }
    if (!panelRef.current) return;
    panelRef.current.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, [category]);

  return (
    <div className="oh-root">
      <div className="oh-inner">
        {/* the first screen: question, search, hot strip and category line fill the window; topics follow below */}
        <div className="oh-first">
        <h1 className="oh-title">{tr('What story are you following?')}</h1>

        {/* the search: Vigie sits in it and keeps an eye on what you type */}
        <div className="oh-search">
          <span className="oh-vigie" aria-hidden="true">
            <Vigie mood={query ? 'following' : 'curious'} size={34} watch={query ? inputRef.current : null} />
          </span>
          <input
            ref={inputRef}
            value={query}
            role="combobox"
            aria-expanded={showResults}
            aria-controls="oh-results"
            aria-activedescendant={showResults && results[active] ? `oh-r-${results[active].id}` : undefined}
            aria-label={tr('Search the stories')}
            placeholder={tr('Search a story: Macron, dette, Ukraine…')}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => window.setTimeout(() => setFocused(false), 120)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && results.length) {
                e.preventDefault();
                setActive((i) => (i + 1) % results.length);
              } else if (e.key === 'ArrowUp' && results.length) {
                e.preventDefault();
                setActive((i) => (i - 1 + results.length) % results.length);
              } else if (e.key === 'Enter' && results[active]) {
                e.preventDefault();
                onOpenStory(results[active].id, categoryOfCase(results[active].id));
              } else if (e.key === 'Escape') {
                setQuery('');
              }
            }}
          />
          {showResults && (
            <div id="oh-results" className="oh-results" role="listbox" aria-label={tr('Matching stories')}>
              {results.length ? (
                results.map((c, i) => (
                  <button
                    key={c.id}
                    id={`oh-r-${c.id}`}
                    type="button"
                    role="option"
                    aria-selected={i === active}
                    className={i === active ? 'on' : ''}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onOpenStory(c.id, categoryOfCase(c.id))}
                  >
                    <StoryPic c={c} size="sm" />
                    <span className="oh-r-text">
                      <b>
                        <Title text={c.title} />
                      </b>
                      <small>
                        {c.views > 0 ? views(c.views) : ''}
                        {c.correctionMs != null && ` · ${noteAfter(c.correctionMs)}`}
                      </small>
                    </span>
                    <Fire rank={rank.get(c.id) ?? 9} />
                  </button>
                ))
              ) : (
                <p className="oh-empty">{tr('No story matches “{q}” yet. Try a name, a place or a theme.', { q: query.trim() })}</p>
              )}
            </div>
          )}
        </div>

        {/* the five most-seen stories, sliding slowly past; pointing at the strip holds it still */}
        <section className="oh-hot" aria-labelledby="oh-hot-h">
          <h2 id="oh-hot-h">
            <FireIcon size={32} className="oh-hot-fire" />
            {tr('Hot right now')}
          </h2>
          <div className="oh-rail" ref={railRef}>
            <div className="oh-track" ref={trackRef}>
              {[0, 1].map((copy) =>
                top5.map((c, i) => (
                  <button
                    key={`${copy}-${c.id}`}
                    type="button"
                    className="oh-card"
                    onClick={() => onOpenStory(c.id, categoryOfCase(c.id))}
                    tabIndex={copy ? -1 : 0}
                    aria-hidden={copy ? true : undefined}
                  >
                    <StoryPic c={c} size="md" />
                    <span className="oh-card-text">
                      <Fire rank={i} size={20} />
                      <span className="oh-card-title">
                        <Title text={c.title} />
                      </span>
                      <span className="oh-card-meta">
                        {c.views > 0 ? views(c.views) : ''}
                        {c.correctionMs != null && ` · ${noteAfter(c.correctionMs)}`}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </section>

        {/* the categories: stations on one line; picking one opens its topics under it */}
        <section className="oh-topics" aria-labelledby="oh-topics-h">
          <h2 id="oh-topics-h">{tr('Browse by category')}</h2>
          <div className="oh-line-wrap">
            <ol className="oh-line" role="tablist" aria-label={tr('Categories')}>
              {CATEGORIES.map((t, i) => (
                <li key={t.id} style={{ ['--i' as string]: i }}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={category === t.id}
                    aria-controls="oh-panel"
                    className={`oh-stop ${category === t.id ? 'on' : ''}`}
                    onClick={() => setCategory(t.id)}
                  >
                    <span className="oh-station" aria-hidden="true" />
                    <span className="oh-stop-sign">
                      <t.Icon size={16} strokeWidth={2.2} aria-hidden="true" />
                      {tr(t.name)}
                    </span>
                    <small>{tr('{n} topics', { n: countOf(t.id) })}</small>
                  </button>
                </li>
              ))}
            </ol>
          </div>

        </section>
        </div>

          {picked && (
          <div id="oh-panel" ref={panelRef} className="oh-panel" role="tabpanel" aria-label={tr('{c} topics', { c: tr(picked.name) })} key={picked.id}>
            {picked.live ? (
              <ul className="oh-grid">
                {pickedCases.map((c, i) => (
                  <li key={c.id} className={i < 2 ? `oh-rank-${i + 1}` : undefined} style={{ ['--i' as string]: i }}>
                    {i === 0 ? (
                      /* the hottest topic: a feature card with the Note's own words and the story's figures */
                      <button type="button" className="oh-topic oh-feature" onClick={() => onOpenStory(c.id, picked.id)}>
                        <span className="oh-feature-pic">{c.image ? <img src={assetUrl(c.image)} alt="" loading="lazy" /> : null}</span>
                        <span className="oh-feature-text">
                          <span className="oh-feature-top">
                            <Fire rank={0} size={22} />
                            <span className="oh-tag">{tr('Most seen')}</span>
                            {c.cutFrom && <span className="oh-tag cut">Context cut</span>}
                          </span>
                          <span className="oh-feature-title">
                            <Title text={c.title} />
                          </span>
                          {c.noteText && (
                            <span className="oh-feature-note">
                              <b>{tr('Community Note')}</b> <Title text={c.noteText} />
                            </span>
                          )}
                          <span className="oh-figures">
                            {c.views > 0 && (
                              <span>
                                <b>{compact(c.views)}</b> {tr('views')}
                              </span>
                            )}
                            {c.correctionMs != null && (
                              <span>
                                <b>{formatGap(c.correctionMs)}</b> {tr('to a Note')}
                              </span>
                            )}
                            <span>
                              <b>{c.nodeCount}</b> {tr('accounts')}
                            </span>
                          </span>
                        </span>
                      </button>
                    ) : (
                      <button type="button" className={`oh-topic ${i === 1 ? 'oh-wide' : ''}`} onClick={() => onOpenStory(c.id, picked.id)}>
                        <StoryPic c={c} size={i === 1 ? 'lg' : 'md'} />
                        <span className="oh-card-text">
                          <span className="oh-feature-top">
                            <Fire rank={i} size={i === 1 ? 18 : 15} />
                            {i === 1 && c.cutFrom && <span className="oh-tag cut">Context cut</span>}
                          </span>
                          <span className="oh-card-title">
                            <Title text={c.title} />
                          </span>
                          <span className="oh-card-meta">
                            {c.views > 0 ? views(c.views) : ''}
                            {c.correctionMs != null && ` · ${noteAfter(c.correctionMs)}`}
                            {i === 1 && ` · ${tr('{n} accounts & sources', { n: c.nodeCount })}`}
                          </span>
                        </span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <p className="oh-sample-note">{tr('Sample topics: this category’s stories are still being collected.')}</p>
                <ul className="oh-grid">
                  {picked.topics.map((t, i) => (
                    <li key={t.title} className={i < 2 ? `oh-rank-${i + 1}` : undefined} style={{ ['--i' as string]: i }}>
                      <div className={`oh-topic sample ${i === 0 ? 'oh-feature' : i === 1 ? 'oh-wide' : ''}`}>
                        <span className={`oh-pic ${i === 0 ? 'oh-feature-pic' : i === 1 ? 'lg' : 'md'} placeholder`} aria-hidden="true">
                          <picked.Icon size={i === 0 ? 44 : 26} strokeWidth={1.8} />
                        </span>
                        <span className={i === 0 ? "oh-feature-text" : "oh-card-text"}>
                          <span className={i === 0 ? "oh-feature-title" : "oh-card-title"} lang={lang}>
                            {lang === 'fr' ? t.title : t.en}
                          </span>
                          <span className="oh-card-meta">
                            {lang === 'fr' ? t.date.replace(/[A-Z][a-z]{2}/, (m) => MONTHS_FR[m] ?? m) : t.date} · {t.route}
                          </span>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
