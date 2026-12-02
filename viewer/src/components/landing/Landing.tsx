import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { buildRoute, formatGap } from '../../routemap/buildRoute';
import { buildEcosystem, type EcoModel, type EcosystemFile } from '../../universe/ecosystem';
import type { CaseGraph } from '../../types';
import { MiniMap } from './MiniMap';
import { StampDesk } from './StampDesk';
import { Vigie, type VigieMood } from '../mascot/Vigie';
import { assetUrl } from '../../assetUrl';
import '../routemap/routemap.css';
import './landing.css';

gsap.registerPlugin(ScrollTrigger);

interface LandingProps {
  availableFiles: string[];
  /** Called with the point the hand-off should grow from (the button's centre). */
  onExplore: (from?: { x: number; y: number }) => void;
  onOpenHero: () => void;
  onPlay: () => void;
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const HERO = 'fr-006';

/* what Vigie says and how it feels, station by station */
const BEATS: { at: string; text: string; mood: VigieMood; tone: string }[] = [
  { at: 'hero', text: 'Hi! Follow me', mood: 'curious', tone: '' },
  { at: 'step-0', text: '18 drones · Novgorod', mood: 'curious', tone: '' },
  { at: 'step-1', text: '“Attack on Putin’s home”', mood: 'twisted', tone: 'cut' },
  { at: 'step-2', text: 'Note: 18 drones reported', mood: 'noted', tone: 'note' },
  { at: 'step-3', text: 'One story of many', mood: 'curious', tone: '' },
  { at: 'race', text: 'Waiting for a Note…', mood: 'following', tone: '' },
  { at: 'how', text: 'Three parts, one line', mood: 'curious', tone: '' },
  { at: 'go', text: 'Your turn!', mood: 'inviting', tone: 'ink' },
];

export function Landing({ availableFiles, onExplore, onOpenHero, onPlay }: LandingProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [graphs, setGraphs] = useState<{ file: string; graph: CaseGraph }[]>([]);
  const [eco, setEco] = useState<EcosystemFile | null>(null);
  const [model, setModel] = useState<EcoModel | null>(null);
  const [beat, setBeat] = useState(0);
  const [step, setStep] = useState(0);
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
  const race = useMemo(() => {
    const rows = graphs
      .map(({ graph: g }) => {
        const r = buildRoute(g);
        const seed = r.stops.find((s) => s.noted);
        const shown = r.stops.find((s) => s.kind === 'shown');
        return seed && shown ? { id: g.case.id, title: g.case.title, ms: shown.timeMs - seed.timeMs, views: seed.node?.metrics.views ?? 0 } : null;
      })
      .filter((x): x is { id: string; title: string; ms: number; views: number } => x !== null)
      .sort((a, b) => a.ms - b.ms);
    const seen = rows.filter((r) => r.views > 0).sort((a, b) => b.views - a.views)[0];
    return { rows, max: Math.max(1, ...rows.map((r) => r.ms)), seen };
  }, [graphs]);
  const realCount = eco ? eco.nodes.filter((n) => !n.synthetic).length : null;
  const stories = race.rows.length;

  /* hero entrance: copy rises, the token lands on its line */
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ delay: 0.15, defaults: { ease: 'power3.out' } })
        .from('.ld-hero-copy > *', { opacity: 0, y: 16, duration: 0.6, stagger: 0.08 })
        .from('.ld-hero-stub', { scaleY: 0, transformOrigin: '50% 0%', duration: 0.6, ease: 'power2.inOut' }, 0.3)
        .from('.ld-hero-token', { opacity: 0, y: -30, duration: 0.6, ease: 'back.out(1.6)' }, 0.35)
        .from('.ld-bubble', { opacity: 0, scale: 0.92, transformOrigin: '0% 100%', duration: 0.35 }, 0.8);
    }, root);
    return () => ctx.revert();
  }, []);

  /* scroll: steps drive the story art, sections reveal, the token rides its line */
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !graphs.length) return;
    const ctx = gsap.context(() => {
      [0, 1, 2, 3].forEach((i) => {
        ScrollTrigger.create({
          trigger: `[data-section="step-${i}"]`,
          scroller: root,
          start: 'top 62%',
          end: 'bottom 62%',
          onToggle: (self) => self.isActive && setStep(i),
        });
      });
      BEATS.forEach((b, i) => {
        ScrollTrigger.create({
          trigger: `[data-section="${b.at}"]`,
          scroller: root,
          start: 'top 55%',
          end: 'bottom 55%',
          onToggle: (self) => self.isActive && setBeat(i),
        });
      });
      if (reduceMotion()) return;
      gsap.utils.toArray<HTMLElement>('.ld-reveal').forEach((el) => {
        gsap.from(el, { opacity: 0, y: 20, duration: 0.6, ease: 'power3.out', scrollTrigger: { trigger: el, scroller: root, start: 'top 88%' } });
      });
      ScrollTrigger.batch('.ld-bar', {
        scroller: root,
        start: 'top 92%',
        once: true,
        onEnter: (els) => gsap.from(els, { scaleX: 0, transformOrigin: '0 50%', duration: 0.8, ease: 'power3.out', stagger: 0.05 }),
      });
    }, root);
    return () => ctx.revert();
  }, [graphs.length]);

  const b = BEATS[beat];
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
    {
      title: 'Now zoom out.',
      body:
        realCount != null
          ? `That was one crowd. Here are all ${stories || 11} stories we traced, and the ${realCount} accounts and sources behind them. Some accounts turn up in more than one story.`
          : `That was one crowd. Here are all ${stories || 11} stories we traced, and the accounts and sources behind them.`,
    },
  ];

  return (
    <div className="ld-root" ref={rootRef}>
      {/* the story token travels with you in a pill at the bottom edge, clear of the copy */}
      <div className="ld-pill" aria-hidden="true">
        <Vigie mood={react?.mood ?? b.mood} watch={react?.el} size={34} />
        <span key={beat} className={`ld-chip ${b.tone}`}>
          {b.text}
        </span>
      </div>

      <div className="ld-page">
        <i className="ld-line" aria-hidden="true" />

        {/* ── hero ── */}
        <section className="ld-hero" data-section="hero">
          <div className="ld-hero-copy">
            <h1>Rumours change as they travel. We follow them.</h1>
            <p className="ld-lead">
              We map how a story changes as it moves from Telegram to X to the press, and show exactly where it was twisted. We never ask anyone, human or AI, to judge what is true.
            </p>
            <div className="ld-ctas">
              <button className="ld-btn primary" onClick={explore} {...notice('inviting')}>
                Open the map <span aria-hidden="true">›</span>
              </button>
              <button className="ld-btn" onClick={onOpenHero} {...notice('curious')}>
                Follow one story
              </button>
            </div>
          </div>
          <div className="ld-hero-side">
            <div className="ld-bubble">
              Hi! I’m a story.
              <br />
              Watch what happens to me.
            </div>
            <div className="ld-hero-token">
              <Vigie mood={react?.mood ?? 'curious'} watch={react?.el} size={190} idle />
            </div>
            <span className="ld-hero-stub" aria-hidden="true">
              <span className="ld-hero-sign">TELEGRAM</span>
            </span>
          </div>
        </section>

        {/* ── one story, told in four steps; the art builds, then zooms out to the whole map ── */}
        <section className="ld-story" aria-label="One story, step by step">
          <span className="ld-stn">ONE STORY</span>
          <div className="ld-steps">
            {STEPS.map((s, i) => (
              <div key={i} className={`ld-step ${step === i ? 'on' : ''}`} data-section={`step-${i}`}>
                <span className="ld-step-n">{i + 1}</span>
                <h2>{s.title}</h2>
                <p>{s.body}</p>
                {i === 3 && (
                  <div className="ld-step-ctas">
                    <button className="ld-btn primary" onClick={explore} {...notice('inviting')}>
                      Open the map <span aria-hidden="true">›</span>
                    </button>
                    <button className="ld-btn" onClick={onOpenHero} {...notice('curious')}>
                      Follow story 06
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <figure className={`ld-art s${step}`} aria-label="Case 06: a ministry report on Telegram returns on X as an assassination claim, then a Community Note adds the context">
            <div className="ld-cards">
              <svg className="ld-lines" viewBox="0 0 460 520" aria-hidden="true">
                <path className="ld-draw cut" pathLength={1} d="M 120 128 L 120 236 Q 120 262 146 262 L 210 262" />
                <path className="ld-draw note" pathLength={1} d="M 330 372 L 330 430 Q 330 452 308 452 L 270 452" />
              </svg>
              <div className="ld-card tg">
                <div className="ld-who">
                  <span className="rm-av dark">MO</span>mod_russia <small>Telegram · 29 Dec 04:44</small>
                </div>
                <p lang="ru">
                  …перехвачены 89 украинских БПЛА: <b>18 – над Новгородской областью</b>…
                </p>
                <p className="ld-trans">89 drones intercepted, 18 over the Novgorod region.</p>
              </div>
              <div className="ld-cutsign" {...notice('twisted')}>CONTEXT CUT · 10.6 h</div>
              <div className="ld-card x">
                <div className="ld-thumb">
                  <img src={assetUrl('/media/x_2005660173562716404.jpg')} alt="" />
                </div>
                <div className="ld-cb">
                  <div className="ld-who">
                    <span className="rm-av">#1</span>Compte X #1 <small>X · 15:20</small>
                  </div>
                  <p lang="fr">
                    L’Ukraine aurait tenté d’<span className="ld-added" {...notice('twisted')}>ASSASSINER</span> Vladimir Poutine…
                  </p>
                </div>
                <span className="ld-alias-note">“Compte X #1”: an account under 10,000 followers, never named</span>
              </div>
              <div className="ld-card note" {...notice('noted')}>
                <div className="ld-nh">COMMUNITY NOTE</div>
                <p lang="fr">« Le ministère n’a communiqué que sur 18 drones dans la région. »</p>
              </div>
            </div>
            <div className="ld-mapview">{model && <MiniMap model={model} focus={HERO} />}</div>
            <figcaption>
              <span className="ld-key">
                <i className="solid" />
                quoted or cited
              </span>
              <span className="ld-key">
                <i className="dashed" />
                uncertain, marked as such
              </span>
              <span className="ld-key-src">Case 06, 29–31 Dec 2025</span>
            </figcaption>
          </figure>
        </section>

        {/* ── the race ── */}
        {stories > 0 && (
          <section className="ld-section" data-section="race">
            <span className="ld-stn">THE RACE</span>
            <div className="ld-head ld-reveal">
              <h2>The correction arrives hours after the post.</h2>
              <p>
                For each of our {stories} stories: how long until a Community Note appeared under the post that spread the claim
                {race.seen ? `, and how often that post had been seen when we collected it. The most-seen one: ${race.seen.views.toLocaleString('en-US')} views.` : '.'}
              </p>
            </div>
            <div className="ld-race ld-reveal" role="list">
              {race.rows.map((r) => (
                <div className="ld-race-row" role="listitem" key={r.id}>
                  <span className="rm-sign">{r.id.replace('fr-', '')}</span>
                  <span className="ld-race-title" lang="fr">
                    {r.title}
                    {r.views > 0 && <small> · {Math.round(r.views / 1000)}k views</small>}
                  </span>
                  <span className="ld-track">
                    <i className="ld-bar" style={{ width: `${Math.max(4, (r.ms / race.max) * 100)}%` }} />
                  </span>
                  <b>{formatGap(r.ms)}</b>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── how it works ── */}
        <section className="ld-section" data-section="how">
          <span className="ld-stn">HOW IT WORKS</span>
          <div className="ld-head ld-reveal">
            <h2>Three parts, one line.</h2>
            <p>Machines draft the map, people check the links machines are unsure about, and a guard keeps the people honest.</p>
          </div>
          <ol className="ld-stations">
            <li className="ld-station ld-reveal">
              <span className="ld-stop" aria-hidden="true" />
              <div>
                <h3>
                  <svg className="ld-ico" viewBox="0 0 40 40" aria-hidden="true">
                    <path d="M 8 30 L 18 14 L 30 22 L 34 8" fill="none" stroke="#1C1C1C" strokeWidth="2.5" />
                    <circle cx="8" cy="30" r="4" fill="#fff" stroke="#1C1C1C" strokeWidth="2.5" />
                    <circle cx="18" cy="14" r="4" fill="#fff" stroke="#1C1C1C" strokeWidth="2.5" />
                    <circle cx="30" cy="22" r="4.5" fill="#1C1C1C" />
                    <rect x="30.5" y="4.5" width="7" height="7" fill="#12925F" />
                  </svg>
                  The Observatory
                </h3>
                <p>
                  Traces each rumour from its first post to the Community Note: who quoted whom, which article or channel it came from, and where the context was cut.
                  {realCount != null ? ` Today: ${stories} French stories and ${realCount} accounts and sources.` : ''}
                </p>
              </div>
            </li>
            <li className="ld-station ld-reveal">
              <span className="ld-stop" aria-hidden="true" />
              <div>
                <h3>
                  <svg className="ld-ico" viewBox="0 0 40 40" aria-hidden="true">
                    <rect x="15" y="4" width="10" height="14" rx="2" fill="#1C1C1C" />
                    <rect x="7" y="18" width="26" height="8" rx="2" fill="#1C1C1C" />
                    <rect x="5" y="30" width="30" height="6" fill="none" stroke="#1C1C1C" strokeWidth="2.5" strokeDasharray="4 2" />
                  </svg>
                  Vigie Switchboard
                </h3>
                <p>A 90-second daily game. Compare two posts and stamp what happened between them. You pick everyday topics; nobody asks for your politics. Try one:</p>
                <StampDesk />
              </div>
            </li>
            <li className="ld-station ld-reveal">
              <span className="ld-stop" aria-hidden="true" />
              <div>
                <h3>
                  <svg className="ld-ico" viewBox="0 0 40 40" aria-hidden="true">
                    <circle cx="12" cy="14" r="7" fill="none" stroke="#1C1C1C" strokeWidth="2.5" />
                    <circle cx="28" cy="14" r="7" fill="none" stroke="#1C1C1C" strokeWidth="2.5" />
                    <circle cx="20" cy="27" r="7" fill="none" stroke="#1C1C1C" strokeWidth="2.5" />
                    <path d="M 16 27 l 3 3 l 6 -6" fill="none" stroke="#1C1C1C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  The Vigie engine
                </h3>
                <p>
                  A link only counts once enough separate groups confirm it. Accounts that move in lockstep count as one voice, and decoy stories expose bots that click blindly. In our simulation, 200 coordinated fake accounts could not push a hoax through.
                </p>
                <p className="ld-label">Simulation with synthetic accounts.</p>
              </div>
            </li>
          </ol>
          <div className="ld-ledger ld-reveal">
            <span className="ld-ledger-h">Running today</span>
            <span className="ld-yes">{stories || 11} traced stories</span>
            <span className="ld-yes">the ecosystem map</span>
            <span className="ld-yes">the Switchboard game</span>
            <span className="ld-yes">the Vigie replay (simulated)</span>
            <span className="ld-ledger-h next">Next</span>
            <span className="ld-soon">Météo Narrative</span>
            <span className="ld-soon">live feeds</span>
            <span className="ld-soon">a town-hall pilot</span>
          </div>
        </section>

        {/* ── go: the map itself, with a station board beside it ── */}
        <section className="ld-go" data-section="go">
          <span className="ld-stn">THE MAP</span>
          <div className="ld-board ld-reveal">
            <Vigie mood={react?.mood ?? 'inviting'} watch={react?.el} size={70} tone="light" />
            <h2>This is the map.</h2>
            <dl className="ld-counts">
              <div>
                <dt>stories</dt>
                <dd>{stories || '—'}</dd>
              </div>
              <div>
                <dt>accounts and sources</dt>
                <dd>{realCount ?? '—'}</dd>
              </div>
              <div>
                <dt>links between them</dt>
                <dd>{eco ? eco.links.filter((l) => !l.synthetic).length : '—'}</dd>
              </div>
            </dl>
            <p>Pick any story and follow it from its first post to the Community Note.</p>
            <div className="ld-board-ctas">
              <button className="ld-btn primary big" onClick={explore} {...notice('inviting')}>
                Open the map <span aria-hidden="true">›</span>
              </button>
              <button className="ld-btn big" onClick={onPlay} {...notice('curious')}>
                Play today’s shift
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
