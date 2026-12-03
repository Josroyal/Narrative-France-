import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { UniverseView, type MapLens } from './components/UniverseView';
import { SwitchboardView } from './components/switchboard/SwitchboardView';
import { RouteMapView } from './components/routemap/RouteMapView';
import { Landing } from './components/landing/Landing';
import { AiCaseView } from './components/aifield/AiCaseView';
import { AiFeedSubmitter } from './components/aifield/AiFeedSubmitter';
import { fetchPublicXHandles, sanitizeAtlasForPrivacy } from './aifield/privacy';
import type { AiAtlasData, AiUserSubmission } from './aifield/types';
import { HERO_CASE_ID } from './caseAnnotations';
import type { CaseGraph } from './types';
import { Vigie } from './components/mascot/Vigie';
import { GuardView } from './components/guard/GuardView';
import { ExtensionView } from './components/extension/ExtensionView';
import { AboutView } from './components/about/AboutView';
import { ObservatoryView } from './components/observatory/ObservatoryView';
import { assetUrl } from './assetUrl';
import { Languages } from 'lucide-react';
import { useLang, useT } from './i18n/i18n';
import './i18n/i18n.css';

type AppMode = 'landing' | 'observatory' | 'universe' | 'case' | 'ai-case' | 'switchboard' | 'guard' | 'extension' | 'about';

function parseLocation(): { mode: AppMode; lens: MapLens } {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  const lensParam = params.get('lens');
  const lens: MapLens = lensParam === 'ai' ? lensParam : 'network';
  if (view === 'ai-field') return { mode: 'universe', lens: 'ai' };
  if (view === 'observatory' || view === 'universe' || view === 'case' || view === 'ai-case' || view === 'switchboard' || view === 'guard' || view === 'extension' || view === 'about') {
    return { mode: view, lens };
  }
  return { mode: 'landing', lens };
}

export default function App() {
  const initial = parseLocation();
  const [appMode, setAppMode] = useState<AppMode>(initial.mode);
  const [mapLens, setMapLens] = useState<MapLens>(initial.lens);
  const [availableFiles, setAvailableFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [graph, setGraph] = useState<CaseGraph | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [curtain, setCurtain] = useState<{ x: number; y: number } | null>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const [aiCaseTarget, setAiCaseTarget] = useState<{ caseId?: string | null; signalId?: string | null }>({});
  const [aiSubmissions, setAiSubmissions] = useState<AiUserSubmission[]>([]);
  const [caseSubmitter, setCaseSubmitter] = useState<{ open: boolean; caseId?: string }>({ open: false });
  const [aiAtlas, setAiAtlas] = useState<AiAtlasData | null>(null);
  const skipNextPushRef = useRef(true);
  /* clicking the Observatory tab while inside it brings back its home (search and categories) */
  const [obsVisit, setObsVisit] = useState(0);

  useEffect(() => {
    const onPopState = () => {
      skipNextPushRef.current = true;
      const next = parseLocation();
      setAppMode(next.mode);
      setMapLens(next.lens);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (appMode === 'landing') {
      url.searchParams.delete('view');
      url.searchParams.delete('lens');
    } else {
      url.searchParams.set('view', appMode);
      if (appMode === 'universe' || appMode === 'observatory') url.searchParams.set('lens', mapLens);
      else url.searchParams.delete('lens');
    }
    const nextSearch = url.searchParams.toString();
    const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
    const curUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      if (nextUrl !== curUrl) window.history.replaceState(null, '', nextUrl);
      return;
    }
    if (nextUrl !== curUrl) window.history.pushState(null, '', nextUrl);
  }, [appMode, mapLens]);

  useEffect(() => {
    if (!caseSubmitter.open || aiAtlas) return;
    let live = true;
    Promise.all([
      fetch(assetUrl('/ai/ai_atlas.json')).then((r) => (r.ok ? (r.json() as Promise<AiAtlasData>) : null)),
      fetchPublicXHandles(),
    ])
      .then(([rawAtlas, publicHandles]) => {
        if (!live || !rawAtlas) return;
        setAiAtlas(sanitizeAtlasForPrivacy(rawAtlas, publicHandles));
      })
      .catch(() => { });
    return () => {
      live = false;
    };
  }, [caseSubmitter.open, aiAtlas]);

  const addAiSubmission = useCallback((sub: AiUserSubmission) => {
    setAiSubmissions((prev) => [sub, ...prev]);
  }, []);

  const removeAiSubmission = useCallback((id: string) => {
    setAiSubmissions((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const openAiCase = useCallback((caseId: string, signalId?: string) => {
    setAiCaseTarget({ caseId, signalId: signalId ?? null });
    setAppMode('ai-case');
  }, []);

  /* the hand-off from the landing: a circle grows from the button, the map opens underneath */
  const explore = useCallback((from?: { x: number; y: number }) => {
    if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setAppMode('universe');
    setCurtain(from);
  }, []);
  useLayoutEffect(() => {
    const el = curtainRef.current;
    if (!curtain || !el) return;
    const r = Math.hypot(Math.max(curtain.x, window.innerWidth - curtain.x), Math.max(curtain.y, window.innerHeight - curtain.y));
    const tl = gsap
      .timeline({ onComplete: () => setCurtain(null) })
      .fromTo(el, { clipPath: `circle(0px at ${curtain.x}px ${curtain.y}px)` }, { clipPath: `circle(${r}px at ${curtain.x}px ${curtain.y}px)`, duration: 0.6, ease: 'power3.inOut' })
      // Vigie hops from the button into the middle of the growing circle
      .from(el.querySelector('.ld-curtain-in'), { x: curtain.x - window.innerWidth / 2, y: curtain.y - window.innerHeight / 2, scale: 0.5, opacity: 0, duration: 0.55, ease: 'back.out(1.6)' }, 0.1)
      .call(() => setAppMode('universe'), undefined, 0.65)
      .to(el, { opacity: 0, duration: 0.45, ease: 'power1.out' }, 0.95);
    return () => {
      tl.kill();
    };
  }, [curtain]);

  // Discover exported cases, and their titles for the case picker
  useEffect(() => {
    fetch(assetUrl('/exports/index.json'))
      .then((r) => (r.ok ? r.json() : []))
      .then((list: string[]) => {
        if (!Array.isArray(list) || list.length === 0) return;
        setAvailableFiles(list);
        setSelectedFile((prev) => prev ?? list.find((f) => f === `${HERO_CASE_ID}.graph.json`) ?? list[0]);
        Promise.all(
          list.map((f) =>
            fetch(assetUrl(`/exports/${f}`))
              .then((r) => r.json())
              .then((g: CaseGraph) => [f, g.case.title] as const)
              .catch(() => [f, f.replace('.graph.json', '')] as const)
          )
        ).then((pairs) => setTitles(Object.fromEntries(pairs)));
      })
      .catch(() => { });
  }, []);

  // Load the selected case
  useEffect(() => {
    if (!selectedFile) return;
    let live = true;
    fetch(assetUrl(`/exports/${selectedFile}`))
      .then((r) => r.json())
      .then((g: CaseGraph) => live && setGraph(g))
      .catch(() => live && setGraph(null));
    return () => {
      live = false;
    };
  }, [selectedFile]);

  const openCase = useCallback(
    (fileOrId: string) => {
      const file = fileOrId.endsWith('.graph.json')
        ? fileOrId
        : availableFiles.find((f) => f.startsWith(`${fileOrId}.`)) ?? `${fileOrId}.graph.json`;
      setSelectedFile(file);
      setAppMode('case');
    },
    [availableFiles]
  );

  const { lang, setLang } = useLang();
  const t = useT();
  const tab = (mode: AppMode, label: string, active = appMode === mode) => (
    <button
      onClick={() => {
        if (mode === 'observatory') setObsVisit((n) => n + 1);
        setAppMode(mode);
      }}
      aria-current={active ? 'page' : undefined}
      className={`press shrink-0 h-14 px-3 border-b-2 font-['Barlow_Condensed'] text-[17px] font-semibold cursor-pointer ${
        active ? 'border-[#1C1C1C] text-[#1C1C1C]' : 'border-transparent text-[#5E5E5E] hover:text-[#1C1C1C]'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="h-dvh w-screen flex flex-col overflow-hidden bg-white text-[#1C1C1C]">
      <header className="app-bar h-14 px-3 sm:px-5 border-b border-[#DEDED9] bg-white flex items-center gap-3 sm:gap-6 shrink-0 z-20 min-w-0">
        <button onClick={() => setAppMode('landing')} className="press flex items-center gap-2.5 min-w-0 shrink-0 cursor-pointer rounded-[4px]" aria-label="Narrative Observatory, home">
          <span className="w-6 h-6 rounded-full border-[5px] border-[#1C1C1C] shrink-0" aria-hidden="true" />
          <span className="text-[17px] font-bold truncate hidden sm:inline">Narrative Observatory</span>
        </button>
        <nav aria-label="Surfaces" className="flex items-center self-stretch gap-1 min-w-0 overflow-x-auto overflow-y-hidden">
          {tab('observatory', t('Observatory'), appMode === 'observatory')}
          {tab('universe', t('Map'), appMode === 'universe')}
          {tab('case', t('Cases'), appMode === 'case' || appMode === 'ai-case')}
          {tab('switchboard', 'Switchboard', appMode === 'switchboard')}
          {tab('guard', t('Vigie guard'), appMode === 'guard')}
          {tab('extension', t('Vigie extension'), appMode === 'extension')}
          {tab('about', t('About us'), appMode === 'about')}
        </nav>
        {/* the whole platform in English or French */}
        <button
          type="button"
          className="lang-switch ml-auto shrink-0"
          onClick={() => setLang(lang === 'en' ? 'fr' : 'en')}
          aria-label={lang === 'en' ? 'Passer en français' : 'Switch to English'}
          title={lang === 'en' ? 'Passer en français' : 'Switch to English'}
        >
          <Languages size={16} strokeWidth={2.2} aria-hidden="true" />
          {lang === 'en' ? (
            <>
              <b>EN</b>
              <span>FR</span>
            </>
          ) : (
            <>
              <span>EN</span>
              <b>FR</b>
            </>
          )}
        </button>
      </header>

      <main className="flex-1 flex min-h-0 overflow-hidden relative">
        {appMode === 'landing' ? (
          <Landing availableFiles={availableFiles} onExplore={explore} onPlay={() => setAppMode('switchboard')} />
        ) : appMode === 'observatory' ? (
          <>
            <ObservatoryView
              key={obsVisit}
              availableFiles={availableFiles}
              lens={mapLens}
              onLensChange={setMapLens}
              userSubmissions={aiSubmissions}
              onAddSubmission={addAiSubmission}
              onRemoveSubmission={removeAiSubmission}
              onOpenSwitchboard={() => setAppMode('switchboard')}
              onOpenSubmitter={(caseId) => setCaseSubmitter({ open: true, caseId })}
            />
            {caseSubmitter.open && aiAtlas && (
              <AiFeedSubmitter
                atlas={aiAtlas}
                defaultCaseId={caseSubmitter.caseId}
                onClose={() => setCaseSubmitter({ open: false })}
                onPublishSubmission={(sub) => {
                  addAiSubmission(sub);
                  setCaseSubmitter({ open: false });
                }}
              />
            )}
          </>
        ) : appMode === 'universe' ? (
          <UniverseView
            availableFiles={availableFiles}
            onSelectCase={openCase}
            lens={mapLens}
            onLensChange={setMapLens}
            userSubmissions={aiSubmissions}
            onAddSubmission={addAiSubmission}
            onRemoveSubmission={removeAiSubmission}
            onOpenAiCase={openAiCase}
            onOpenSwitchboard={() => setAppMode('switchboard')}
          />
        ) : appMode === 'ai-case' ? (
          <>
            <AiCaseView
              initialCaseId={aiCaseTarget.caseId}
              initialSignalId={aiCaseTarget.signalId}
              userSubmissions={aiSubmissions}
              onOpenField={() => {
                setMapLens('ai');
                setAppMode('universe');
              }}
              onOpenDeterministicCase={openCase}
              onOpenSwitchboard={() => setAppMode('switchboard')}
              onOpenSubmitter={(caseId) => setCaseSubmitter({ open: true, caseId })}
            />
            {caseSubmitter.open && aiAtlas && (
              <AiFeedSubmitter
                atlas={aiAtlas}
                defaultCaseId={caseSubmitter.caseId}
                onClose={() => setCaseSubmitter({ open: false })}
                onPublishSubmission={(sub) => {
                  addAiSubmission(sub);
                  setCaseSubmitter({ open: false });
                }}
              />
            )}
          </>
        ) : appMode === 'switchboard' ? (
          <SwitchboardView />
        ) : appMode === 'extension' ? (
          <ExtensionView onPlay={() => setAppMode('switchboard')} onExplore={() => setAppMode('universe')} />
        ) : appMode === 'about' ? (
          <AboutView onPlay={() => setAppMode('switchboard')} onExplore={() => setAppMode('universe')} />
        ) : appMode === 'guard' ? (
          <GuardView onPlay={() => setAppMode('switchboard')} onExplore={() => setAppMode('universe')} />
        ) : graph ? (
          <RouteMapView
            key={graph.case.id}
            graph={graph}
            stories={availableFiles.map((f) => ({ value: f, label: titles[f] ?? f.replace('.graph.json', '') }))}
            currentStory={selectedFile ?? undefined}
            onPickStory={setSelectedFile}
            onOpenAi={() => openAiCase(graph.case.id)}
          />
        ) : (
          <div className="m-auto flex flex-col items-center gap-2 text-[#5E5E5E]">
            <Vigie mood="following" size={64} />
            {t('Loading the case…')}
          </div>
        )}
      </main>
      {curtain && (
        <div className="ld-curtain" ref={curtainRef} aria-hidden="true">
          <div className="ld-curtain-in">
            <Vigie mood="following" tone="light" size={84} />
            <span>{t('Opening the map…')}</span>
          </div>
        </div>
      )}
    </div>
  );
}
