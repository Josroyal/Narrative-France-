import { useT } from '../../i18n/i18n';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { buildRoute } from '../../routemap/buildRoute';
import { buildEcosystem, type EcoModel, type EcosystemFile } from '../../universe/ecosystem';
import type { CaseGraph } from '../../types';
import { MiniMap } from './MiniMap';
import { StampDesk } from './StampDesk';
import { Translated } from './Translated';
import { EngineDiagram } from './EngineDiagram';
import { Vigie, type VigieMood } from '../mascot/Vigie';
import { assetUrl } from '../../assetUrl';
import '../routemap/routemap.css';
import './landing.css';

gsap.registerPlugin(ScrollTrigger);

interface LandingProps {
  availableFiles: string[];
  /** Called with the point the hand-off should grow from (the button's centre). */
  onExplore: (from?: { x: number; y: number }) => void;
  onPlay: () => void;
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const HERO = 'fr-006';

/* the guide is drawn once at hero size and scaled down to whatever spot it stands on */
const BIG = 190;
const TALL = BIG * 0.9;

/**
 * Where Vigie stands, what it looks at and says, section by section. Every stop is a spot the
 * layout keeps empty for it (beside a heading, under a step's text, next to the stamp desk, on the
 * closing board), so the guide moves left and right with the page and never covers anything.
 */
const STOPS: { id: string; line: string; mood: VigieMood; tone: string; spot: string; look?: string }[] = [
  { id: 'hero', line: 'Hi! I’m Vigie.\nScroll, I’ll show you around.', mood: 'curious', tone: 'big', spot: '.ld-hero-spot' },
  { id: 'how', line: 'Come explore with me!', mood: 'curious', tone: '', spot: '[data-spot="how"]', look: '.ld-how-head h2' },
  { id: 'step-0', line: '', mood: 'curious', tone: '', spot: '[data-spot="step-0"]', look: '.ld-card.tg' },
  { id: 'step-1', line: '', mood: 'twisted', tone: 'cut', spot: '[data-spot="step-1"]', look: '.ld-card.x' },
  { id: 'step-2', line: '', mood: 'noted', tone: 'note', spot: '[data-spot="step-2"]', look: '.ld-card.note' },
  { id: 'switch', line: 'Join the game!', mood: 'inviting', tone: '', spot: '[data-spot="switch"]', look: '.sd' },
  { id: 'engine', line: '', mood: 'inviting', tone: '', spot: '[data-spot="engine"]' },
  { id: 'go', line: 'Your turn!', mood: 'inviting', tone: 'ink', spot: '.ld-board-spot' },
];

type Place = { x: number; y: number; s: number };

export function Landing({ availableFiles, onExplore, onPlay }: LandingProps) {
  const tx = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const sayRef = useRef<HTMLDivElement>(null);
  const [graphs, setGraphs] = useState<{ file: string; graph: CaseGraph }[]>([]);
  const [eco, setEco] = useState<EcosystemFile | null>(null);
  const [model, setModel] = useState<EcoModel | null>(null);
  const [stop, setStop] = useState(0);
  const [arrived, setArrived] = useState(0);
  const [look, setLook] = useState<Element | null>(null);
  const [step, setStep] = useState(-1);
  /** the last story step the reader has scrolled far enough into to read its posts in English */
  const [read, setRead] = useState(-1);
  /* Vigie reacts to what the pointer is on: the twisted claim, the Note, the buttons */
  const [react, setReact] = useState<{ mood: VigieMood; el: HTMLElement } | null>(null);
  const notice = (mood: VigieMood) => ({
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => setReact({ mood, el: e.currentTarget }),
    onPointerLeave: () => setReact(null),
  });

  useEffect(() => {
    if (!availableFiles.length) return;
    let live = true;
    Promise.all(
      availableFiles.map((f) =>
        fetch(assetUrl(`/exports/${f}`))
          .then((r) => r.json())
          .then((graph: CaseGraph) => ({ file: f, graph }))
          .catch(() => null)
      )
    ).then((list) => live && setGraphs(list.filter((g): g is { file: string; graph: CaseGraph } => g !== null)));
    return () => {
      live = false;
    };
  }, [availableFiles]);
  useEffect(() => {
    fetch(assetUrl('/exports/ecosystem.json'))
      .then((r) => r.json())
      .then(setEco)
      .catch(() => setEco(null));
  }, []);
  // the ecosystem layout is computed once the page is idle, from real accounts only
  useEffect(() => {
    if (!eco || !graphs.length) return;
    const id = window.setTimeout(() => {
      const real = { ...eco, nodes: eco.nodes.filter((n) => !n.synthetic), links: eco.links.filter((l) => !l.synthetic), meta: { ...eco.meta, synthetic: 0 } };
      setModel(buildEcosystem(real, graphs));
    }, 600);
    return () => window.clearTimeout(id);
  }, [eco, graphs]);

  /* the race: for each real story, how long until its Note was shown, and how often it had been seen */
  const race = useMemo(
    () =>
      graphs
        .map(({ graph: g }) => {
          const r = buildRoute(g);
          const seed = r.stops.find((s) => s.noted);
          const shown = r.stops.find((s) => s.kind === 'shown');
          return seed && shown ? { id: g.case.id, title: g.case.title, ms: shown.timeMs - seed.timeMs, views: seed.node?.metrics.views ?? 0 } : null;
        })
        .filter((x): x is { id: string; title: string; ms: number; views: number } => x !== null),
    [graphs]
  );
  const realCount = eco ? eco.nodes.filter((n) => !n.synthetic).length : null;
  const stories = race.length;
  const techStories = race.filter((r) => r.id.startsWith('tech-')).length;

  /* hero entrance: the copy rises, Vigie pops up beside it and says hello */
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ delay: 0.15, defaults: { ease: 'power3.out' } })
        .from('.ld-hero-copy > *', { opacity: 0, y: 16, duration: 0.6, stagger: 0.08 })
        .from('.ld-guide-in', { opacity: 0, scale: 0.6, y: 16, transformOrigin: '50% 100%', duration: 0.7, ease: 'back.out(1.8)' }, 0.3)
        .from('.ld-say-t', { opacity: 0, scale: 0.92, transformOrigin: '30% 100%', duration: 0.35 }, 0.8)
        .from('.ld-scroll-cue', { opacity: 0, y: -6, duration: 0.5 }, 1.1);
    }, root);
    return () => ctx.revert();
  }, []);

  /* scroll: the story steps drive the art and its translations, the guide's stops change, sections reveal */
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !graphs.length) return;
    const ctx = gsap.context(() => {
      [0, 1, 2].forEach((i) => {
        ScrollTrigger.create({
          trigger: `[data-section="step-${i}"]`,
          scroller: root,
          start: 'top 62%',
          end: 'bottom 62%',
          onToggle: (self) => self.isActive && setStep(i),
        });
        // the post is read in its own language first; scrolling on into the step translates it
        ScrollTrigger.create({
          trigger: `[data-section="step-${i}"]`,
          scroller: root,
          start: 'top 30%',
          onEnter: () => setRead((r) => Math.max(r, i)),
          onLeaveBack: () => setRead(i - 1),
        });
      });
      // each stop holds until the next one reaches the same line, so the guide is never between stops
      STOPS.forEach((s, i) => {
        const next = STOPS[i + 1];
        ScrollTrigger.create({
          trigger: `[data-guide="${s.id}"]`,
          scroller: root,
          start: i === 0 ? 'top top' : 'top 55%',
          ...(next ? { endTrigger: `[data-guide="${next.id}"]`, end: 'top 55%' } : { end: 'max' }),
          onToggle: (self) => self.isActive && setStop(i),
        });
      });
      if (reduceMotion()) return;
      gsap.utils.toArray<HTMLElement>('.ld-reveal').forEach((el) => {
        gsap.from(el, { opacity: 0, y: 20, duration: 0.6, ease: 'power3.out', scrollTrigger: { trigger: el, scroller: root, start: 'top 88%' } });
      });
    }, root);
    return () => ctx.revert();
  }, [graphs.length]);

  /* ── the guide: one Vigie that walks the reader through the page, spot to spot ── */
  const stopRef = useRef(stop);
  const cur = useRef<Place>({ x: 0, y: 0, s: 1 });
  const flight = useRef<gsap.core.Tween | null>(null);

  const target = (i: number): Place | null => {
    const r = rootRef.current?.querySelector(STOPS[i].spot)?.getBoundingClientRect();
    if (!r || !r.width) return null;
    return { x: r.left + r.width / 2, y: r.bottom, s: r.width / BIG };
  };

  const place = (p: Place, tilt = 0) => {
    const guide = guideRef.current;
    const body = bodyRef.current;
    const say = sayRef.current;
    if (!guide || !body || !say) return;
    cur.current = p;
    gsap.set(guide, { x: p.x, y: p.y });
    gsap.set(body, { scale: p.s, rotation: tilt });
    const w = say.offsetWidth;
    const h = TALL * p.s;
    // a big Vigie talks from above its head; a small one talks beside itself, into its empty spot
    const sx = p.s > 0.6 ? -w / 2 + 30 * p.s : (BIG / 2) * p.s + 10;
    const edge = 8;
    const fit = Math.min(Math.max(sx, edge - p.x), window.innerWidth - edge - w - p.x);
    gsap.set(say, { x: fit, y: p.s > 0.6 ? -h - 10 : -h * 0.62 });
  };

  // a stop changed: glide there on a low arc, leaning into the move, retargeting every frame
  useEffect(() => {
    stopRef.current = stop;
    const root = rootRef.current;
    const st = STOPS[stop];
    setLook(st.look ? root?.querySelector(st.look) ?? null : null);
    flight.current?.kill();
    const to0 = target(stop);
    if (!to0) return;
    if (reduceMotion()) {
      place(to0);
      setArrived(stop);
      return;
    }
    const from = { ...cur.current };
    const dist = Math.hypot(to0.x - from.x, to0.y - from.y);
    const dir = Math.sign(to0.x - from.x);
    const lift = Math.min(70, 20 + dist * 0.08);
    const p = { t: 0 };
    flight.current = gsap.to(p, {
      t: 1,
      duration: Math.min(1.15, 0.7 + dist / 1800),
      ease: 'power3.inOut',
      onUpdate: () => {
        const to = target(stop) ?? to0;
        const arc = Math.sin(Math.PI * p.t);
        place({ x: from.x + (to.x - from.x) * p.t, y: from.y + (to.y - from.y) * p.t - arc * lift, s: from.s + (to.s - from.s) * p.t }, arc * dir * 9);
      },
      onComplete: () => {
        flight.current = null;
        setArrived(stop);
      },
    });
    return () => {
      flight.current?.kill();
      flight.current = null;
    };
  }, [stop]); // eslint-disable-line react-hooks/exhaustive-deps

  // between moves, stand on the spot, every frame: spots scroll with the page, and the Meet Vigie spot is animated
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const follow = () => {
      if (flight.current) return;
      const t = target(stopRef.current);
      if (t) place(t);
    };
    follow();
    gsap.ticker.add(follow);
    return () => gsap.ticker.remove(follow);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // a new line changes the bubble's width: re-seat it
  useLayoutEffect(() => {
    if (flight.current) return;
    const t = target(stopRef.current);
    if (t) place(t);
  }, [stop]); // eslint-disable-line react-hooks/exhaustive-deps

  const st = STOPS[stop];
  const atHero = stop === 0;
  const mood = st.mood;
  const explore = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onExplore({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  };
  const STEPS = [
    {
      title: 'It starts as a report.',
      body: 'At 04:44 on 29 December, Russia’s defence ministry posts its overnight tally on Telegram: 89 drones intercepted, 18 of them over the Novgorod region. Plain numbers.',
    },
    {
      title: 'It loses its context.',
      body: 'Ten and a half hours later, the night turns up on X as an attempt to assassinate Vladimir Putin at his residence, credited to Russia’s foreign minister. The ministry’s report said nothing of the kind. We call that jump a context cut.',
    },
    {
      title: 'Someone puts the context back.',
      body: 'X users can attach a Community Note to a post: context written and rated by other users. One was added under a post that quoted the claim, citing the ministry’s own report: only 18 drones in the region.',
    },
  ];

  return (
    <div className="ld-root" ref={rootRef} data-landed={arrived === stop ? st.id : undefined}>
      {/* the guide: rides above the page, standing on the spot each section keeps for it */}
      <div className="ld-guide" ref={guideRef} aria-hidden="true">
        <div className="ld-guide-body" ref={bodyRef}>
          <div className="ld-guide-in">
            <Vigie
              mood={react?.mood ?? mood}
              watch={react?.el ?? look}
              size={BIG}
              idle={atHero}
              tone={st.id === 'go' && arrived === stop ? 'light' : 'bleu'}
            />
          </div>
        </div>
        <div className={`ld-guide-say ${st.line ? '' : 'hush'}`} ref={sayRef}>
          <span key={stop} className={`ld-say-t ${st.tone}`}>
            {tx(st.line)}
          </span>
        </div>
      </div>

      <div className="ld-page">
        <i className="ld-line" aria-hidden="true" />

        {/* ── hero: fills the first screen; Vigie says hello; the rest starts when you scroll ── */}
        <section className="ld-hero" data-guide="hero">
          <div className="ld-hero-copy">
            <h1>{tx('Rumours change as they travel. We follow them.')}</h1>
            <p className="ld-lead">
              {tx('We map how a story changes as it moves from Telegram to X to the press, and show exactly where it was twisted. We never ask anyone, human or AI, to judge what is true.')}
            </p>
          </div>
          <div className="ld-hero-side">
            <span className="ld-hero-spot" aria-hidden="true" />
          </div>
          <span className="ld-scroll-cue" aria-hidden="true">
            {tx('Scroll to see how it works')}
            <svg viewBox="0 0 16 16" width="16" height="16">
              <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </section>

        {/* ── 1. how it works: three parts, the Observatory told through one story ── */}
        <section className="ld-section ld-how" data-section="how">
          <span className="ld-stn">{tx('HOW IT WORKS')}</span>
          <div className="ld-row ld-reveal" data-guide="how">
            <div className="ld-head ld-how-head">
              <h2>{tx('Three parts, one line.')}</h2>
              <p>{tx('Machines draft the map, people check the links machines are unsure about, and a guard keeps the people honest.')}</p>
            </div>
            <div className="ld-spot-zone">
              <span className="ld-spot" data-spot="how" />
            </div>
          </div>
          <ol className="ld-stations">
            <li className="ld-station">
              <span className="ld-stop" aria-hidden="true" />
              <div className="ld-station-body">
                <div className="ld-reveal">
                  <h3>
                    <svg className="ld-ico" viewBox="0 0 40 40" aria-hidden="true">
                      <path d="M 8 30 L 18 14 L 30 22 L 34 8" fill="none" stroke="#1C1C1C" strokeWidth="2.5" />
                      <circle cx="8" cy="30" r="4" fill="#fff" stroke="#1C1C1C" strokeWidth="2.5" />
                      <circle cx="18" cy="14" r="4" fill="#fff" stroke="#1C1C1C" strokeWidth="2.5" />
                      <circle cx="30" cy="22" r="4.5" fill="#1C1C1C" />
                      <rect x="30.5" y="4.5" width="7" height="7" fill="#12925F" />
                    </svg>
                    {tx('The Observatory')}
                  </h3>
                  <p>
                    {tx('Traces each rumour from its first post to the Community Note: who quoted whom, which article or channel it came from, and where the context was cut.')}
                    {realCount != null ? ` ${tx('Today we have {n} stories ({f} on French politics, {t} on global tech) and {a} accounts and sources.', { n: stories, f: stories - techStories, t: techStories, a: realCount })}` : ''} {tx('Here is one of them.')}
                  </p>
                </div>

                {/* one story, told in three steps; the art stays pinned beside them and builds */}
                <div className="ld-story" aria-label={tx('One story, step by step')}>
                  <div className="ld-steps">
                    {STEPS.map((s, i) => (
                      <div key={i} className={`ld-step ${step === i ? 'on' : ''}`} data-section={`step-${i}`} data-guide={`step-${i}`}>
                        <span className="ld-step-n">{i + 1}</span>
                        <h4>{tx(s.title)}</h4>
                        <p>{tx(s.body)}</p>
                        <span className="ld-spot" data-spot={`step-${i}`} />
                      </div>
                    ))}
                  </div>

                  <figure className={`ld-art s${step}`} aria-label={tx('Case 06: a ministry report on Telegram returns on X as an assassination claim, then a Community Note adds the context')}>
                    <div className="ld-cards">
                      <svg className="ld-lines" viewBox="0 0 460 560" aria-hidden="true">
                        <path className="ld-draw cut" pathLength={1} d="M 120 128 L 120 236 Q 120 262 146 262 L 210 262" />
                        <path className="ld-draw note" pathLength={1} d="M 330 402 L 330 496 Q 330 518 308 518 L 270 518" />
                      </svg>
                      <div className="ld-card tg">
                        <div className="ld-who">
                          <span className="rm-av dark">MO</span>mod_russia <small>Telegram · {tx('29 Dec')} 04:44</small>
                        </div>
                        <p className="ld-msg">
                          <Translated
                            from="ru"
                            badge="tag"
                            on={read >= 0}
                            english={
                              <>
                                …89 Ukrainian drones intercepted: <b>18 over the Novgorod region</b>…
                              </>
                            }
                            french={
                              <>
                                …89 drones ukrainiens interceptés : <b>18 au-dessus de la région de Novgorod</b>…
                              </>
                            }
                          >
                            …перехвачены 89 украинских БПЛА: <b>18 – над Новгородской областью</b>…
                          </Translated>
                        </p>
                      </div>
                      <div className="ld-cutsign" {...notice('twisted')}>
                        {tx('CONTEXT CUT')}
                      </div>
                      <div className="ld-card x">
                        <div className="ld-thumb">
                          <img src={assetUrl('/media/x_2005660173562716404.jpg')} alt="" />
                        </div>
                        <div className="ld-cb">
                          <div className="ld-who">
                            <span className="rm-av">#1</span>Compte X #1 <small>X · 15:20</small>
                          </div>
                          <p>
                            <Translated
                              from="fr"
                              badge="tag"
                              on={read >= 1}
                              english={
                                <>
                                  Ukraine allegedly tried to <span className="ld-added" {...notice('twisted')}>ASSASSINATE</span> Vladimir Putin…
                                </>
                              }
                            >
                              L’Ukraine aurait tenté d’<span className="ld-added" {...notice('twisted')}>ASSASSINER</span> Vladimir Poutine…
                            </Translated>
                          </p>
                          <span className="ld-alias-note">{tx('“Compte X #1”: an account under 10,000 followers, never named')}</span>
                        </div>
                      </div>
                      <div className="ld-card note" {...notice('noted')}>
                        <div className="ld-nh">{tx('COMMUNITY NOTE')}</div>
                        <p>
                          <Translated from="fr" badge="tag" on={read >= 2} english="“The ministry only reported 18 drones in the region.”">
                            « Le ministère n’a communiqué que sur 18 drones dans la région. »
                          </Translated>
                        </p>
                      </div>
                    </div>
                  </figure>
                </div>
              </div>
            </li>
            <li className="ld-station ld-reveal" data-guide="switch">
              <span className="ld-stop" aria-hidden="true" />
              <div className="ld-station-body">
                <h3>
                  <svg className="ld-ico" viewBox="0 0 40 40" aria-hidden="true">
                    <rect x="15" y="4" width="10" height="14" rx="2" fill="#1C1C1C" />
                    <rect x="7" y="18" width="26" height="8" rx="2" fill="#1C1C1C" />
                    <rect x="5" y="30" width="30" height="6" fill="none" stroke="#1C1C1C" strokeWidth="2.5" strokeDasharray="4 2" />
                  </svg>
                  Vigie Switchboard
                </h3>
                <p>{tx('A 90-second daily game. Compare two posts and stamp what happened between them. You pick everyday topics; nobody asks for your politics. Try one:')}</p>
                <div className="ld-row">
                  <StampDesk />
                  <div className="ld-spot-zone">
                    <span className="ld-spot" data-spot="switch" />
                  </div>
                </div>
              </div>
            </li>
            <li className="ld-station" data-guide="engine">
              <span className="ld-stop" aria-hidden="true" />
              <div className="ld-station-body">
                <div className="ld-row ld-reveal">
                  <div>
                    <h3>
                      <svg className="ld-ico" viewBox="0 0 40 40" aria-hidden="true">
                        <circle cx="12" cy="14" r="7" fill="none" stroke="#1C1C1C" strokeWidth="2.5" />
                        <circle cx="28" cy="14" r="7" fill="none" stroke="#1C1C1C" strokeWidth="2.5" />
                        <circle cx="20" cy="27" r="7" fill="none" stroke="#1C1C1C" strokeWidth="2.5" />
                        <path d="M 16 27 l 3 3 l 6 -6" fill="none" stroke="#1C1C1C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      {tx('The Vigie engine')}
                    </h3>
                    <p>
                      {tx('Vigie extension spots stories where people read and sends the pairs it is unsure about to the Switchboard. Vigie guard then checks the people who stamp them, so that only links that separate groups agree on reach the map.')}
                    </p>
                  </div>
                </div>
                <EngineDiagram />
              </div>
            </li>
          </ol>
        </section>

        {/* ── 3. the map itself, with a station board beside it ── */}
        <section className="ld-go" data-section="go" data-guide="go">
          <span className="ld-stn">{tx('THE MAP')}</span>
          <div className="ld-board ld-reveal">
            <span className="ld-board-spot" aria-hidden="true" />
            <h2>{tx('It is your turn.')}</h2>
            <dl className="ld-counts">
              <div>
                <dt>{tx('stories')}</dt>
                <dd>{stories || '—'}</dd>
              </div>
              <div>
                <dt>{tx('accounts and sources')}</dt>
                <dd>{realCount ?? '—'}</dd>
              </div>
              <div>
                <dt>{tx('links between them')}</dt>
                <dd>{eco ? eco.links.filter((l) => !l.synthetic).length : '—'}</dd>
              </div>
            </dl>
            <p>{tx('Pick any story and follow it from its first post to the Community Note.')}</p>
            <div className="ld-board-ctas">
              <button className="ld-btn primary big" onClick={explore} {...notice('inviting')}>
                {tx('Open the Observatory')} <span aria-hidden="true">›</span>
              </button>
              <button className="ld-btn big" onClick={onPlay} {...notice('curious')}>
                {tx('Play today’s shift')}
              </button>
            </div>
          </div>
          <div className="ld-go-map ld-reveal" aria-hidden="true">
            {model && <MiniMap model={model} focus={HERO} />}
          </div>
        </section>
      </div>
    </div>
  );
}
