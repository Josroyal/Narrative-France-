import { useT } from '../../i18n/i18n';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { buildRoute } from '../../routemap/buildRoute';
import type { EcosystemFile } from '../../universe/ecosystem';
import type { CaseGraph } from '../../types';
import { EngineDiagram } from './EngineDiagram';
import { Translated } from './Translated';
import { AddSourceBar, LinkVote } from '../aifield/LinkVote';
import { Vigie, type VigieMood } from '../mascot/Vigie';
import { assetUrl } from '../../assetUrl';
import '../routemap/routemap.css';
import './landing.css';

gsap.registerPlugin(ScrollTrigger);

interface LandingProps {
  availableFiles: string[];
  /** Called with the point the hand-off should grow from (the button's centre). */
  onExplore: (from?: { x: number; y: number }) => void;
  onAbout: () => void;
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/* the story the page tells, and the link the reader can vote on */
const STORY = { id: 'tech-001', title: 'Jensen Huang: fake Trump tweet on the affair' };

/* the guide is drawn once at hero size and scaled down to whatever spot it stands on */
const BIG = 190;
const TALL = BIG * 0.9;

/**
 * Where Vigie stands, what it looks at and says, section by section. Every stop is a spot the
 * layout keeps empty for it (beside a heading, under a step's text, next to the stamp desk, on the
 * closing board), so the guide moves left and right with the page and never covers anything.
 */
const STOPS: { id: string; line: string; mood: VigieMood; tone: string; spot: string; look?: string }[] = [
  { id: 'hero', line: 'Hi! I’m Narro.\nScroll, I’ll show you around.', mood: 'curious', tone: 'big', spot: '.ld-hero-spot' },
  { id: 'how', line: 'Come explore with me!', mood: 'curious', tone: '', spot: '[data-spot="how"]', look: '.ld-how-head h2' },
  { id: 'step-0', line: '', mood: 'curious', tone: '', spot: '[data-spot="step-0"]', look: '.ld-card.tg' },
  { id: 'step-1', line: '', mood: 'twisted', tone: 'cut', spot: '[data-spot="step-1"]', look: '.ld-card.x' },
  { id: 'step-2', line: '', mood: 'noted', tone: 'note', spot: '[data-spot="step-2"]', look: '.ld-card.note' },
  { id: 'vote', line: 'What do you think?', mood: 'inviting', tone: '', spot: '[data-spot="vote"]', look: '.ld-vote' },
  { id: 'engine', line: '', mood: 'inviting', tone: '', spot: '[data-spot="engine"]' },
  { id: 'go', line: 'Let’s go!', mood: 'inviting', tone: 'ink', spot: '.ld-board-spot' },
];

type Place = { x: number; y: number; s: number };

export function Landing({ availableFiles, onExplore, onAbout }: LandingProps) {
  const tx = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const sayRef = useRef<HTMLDivElement>(null);
  const [graphs, setGraphs] = useState<{ file: string; graph: CaseGraph }[]>([]);
  const [eco, setEco] = useState<EcosystemFile | null>(null);
  const [stop, setStop] = useState(0);
  const [arrived, setArrived] = useState(0);
  const [look, setLook] = useState<Element | null>(null);
  const [step, setStep] = useState(-1);
  /** after a vote, the box to suggest a source opens under it */
  const [askSource, setAskSource] = useState(false);
  /** the reader first sees the question; scrolling on a little presses No and opens the rest */
  const [voteOpen, setVoteOpen] = useState(false);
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

  /* the vote presses No once its question has risen past 40% of the screen (measured live: images above it load late) */
  useEffect(() => {
    const root = rootRef.current;
    if (!root || voteOpen) return;
    const check = () => {
      const q = root.querySelector('.ld-vote .lv');
      if (q && q.getBoundingClientRect().top < window.innerHeight * 0.4) setVoteOpen(true);
    };
    root.addEventListener('scroll', check, { passive: true });
    return () => root.removeEventListener('scroll', check);
  }, [voteOpen]);

  // the vote grew (No opened, a vote was saved, the source box came): the stops below it moved down
  useEffect(() => {
    const id = window.setTimeout(() => ScrollTrigger.refresh(), 50);
    return () => window.clearTimeout(id);
  }, [voteOpen, askSource]);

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
      body: 'On 9 November, Business Insider reports that Donald Trump stood by Nvidia’s CEO Jensen Huang after Huang admitted an affair. Trump’s words: “I think he’s an honorable guy.”',
    },
    {
      title: 'It gets twisted.',
      body: 'Three days later, under a post by Elon Musk, a screenshot of a Trump tweet appears on X: “WTF is going on with Jensen! And we thought Elon was the horny one.” The affair is real. The tweet is not: Trump never wrote it.',
    },
    {
      title: 'Someone puts the context back.',
      body: 'X users can attach a Community Note to a post: context written and rated by other users. Almost nine hours later, one appears under the screenshot: it is a parody meme, not a real tweet.',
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
              {tx('Our AI maps how narratives evolve, citizens check where they were twisted. We never seek to judge what is true.')}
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

                  <figure className={`ld-art s${step}`} aria-label={tx('A press report on Trump and Jensen Huang returns on X as a fake Trump tweet, then a Community Note adds the context')}>
                    <div className="ld-cards">
                      <svg className="ld-lines" viewBox="0 0 460 560" aria-hidden="true">
                        <path className="ld-draw cut" pathLength={1} d="M 120 128 L 120 236 Q 120 262 146 262 L 210 262" />
                        <path className="ld-draw note" pathLength={1} d="M 330 364 L 330 424 Q 330 446 308 446 L 270 446" />
                      </svg>
                      <article className="ld-card tg news">
                        <div className="ld-news-mast">
                          <span>Business Insider</span>
                          <small>{tx('Press')} · {tx('9 Nov')}</small>
                        </div>
                        <div className="ld-news-body">
                          <img src={assetUrl('/media/web_59b283a5aab908ef.jpg')} alt="" />
                          <h5>
                            <Translated from="en" badge="tag" on={step >= 0} english={null} french="Trump soutient Jensen Huang après que le PDG de Nvidia a reconnu sa liaison">
                              Trump backs Jensen Huang after Nvidia CEO confirmed his affair
                            </Translated>
                          </h5>
                        </div>
                      </article>
                      <div className="ld-cutsign" {...notice('twisted')}>
                        {tx('FAKE TWEET')}
                      </div>
                      <div className="ld-card x">
                        <div className="ld-thumb shot" {...notice('twisted')}>
                          <img src={assetUrl('/media/x_2120689016198897691.jpg')} alt={tx('Screenshot of a fake Donald Trump tweet')} />
                        </div>
                        <div className="ld-cb">
                          <div className="ld-who">
                            <span className="rm-av">DE</span>@deba215 <small>X · {tx('12 Nov')} 01:23</small>
                          </div>
                          <p>
                            <Translated from="en" badge="tag" on={step >= 1} delay={900} english={null} french="@elonmusk @zerohedge En effet 😉">
                              @elonmusk @zerohedge Indeed 😉
                            </Translated>
                          </p>
                        </div>
                      </div>
                      <div className="ld-card note" {...notice('noted')}>
                        <div className="ld-nh">{tx('COMMUNITY NOTE')}</div>
                        <p>
                          <Translated from="en" badge="tag" on={step >= 2} delay={900} english={null} french="« L’image est un mème parodique, pas un vrai tweet de Donald Trump. »">
                            “The image is a parody meme, not a real tweet from Donald Trump.”
                          </Translated>
                        </p>
                      </div>
                    </div>
                  </figure>
                </div>
              </div>
            </li>
            <li className="ld-station ld-reveal" data-guide="vote">
              <span className="ld-stop" aria-hidden="true" />
              <div className="ld-station-body">
                <h3>
                  <svg className="ld-ico" viewBox="0 0 40 40" aria-hidden="true">
                    <circle cx="9" cy="20" r="5" fill="#fff" stroke="#1C1C1C" strokeWidth="2.5" />
                    <circle cx="31" cy="20" r="5" fill="#1C1C1C" />
                    <path d="M 14 20 L 26 20" stroke="#1C1C1C" strokeWidth="2.5" strokeDasharray="2 3" />
                    <path d="M 15 33 l 4 4 l 8 -8" fill="none" stroke="#1C1C1C" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {tx('The link vote')}
                </h3>
                <p>{tx('When Narro is not sure about a link, readers check it. Look at two posts, say if Narro read the change right, and add a source if you know one. It takes a few seconds. Try it on this story:')}</p>
                <div className="ld-row">
                  <div className="ld-vote">
                    <div className="ld-pair">
                      <figure className="ld-post">
                        <span className="ld-post-n">{tx('Post 1')}</span>
                        <img src={assetUrl('/media/web_59b283a5aab908ef.jpg')} alt="" />
                        <figcaption>
                          <small>businessinsider.com · {tx('9 Nov')}</small>
                          <Translated from="en" english={null} french="Trump soutient Jensen Huang après que le PDG de Nvidia a reconnu sa liaison">
                            Trump backs Jensen Huang after Nvidia CEO confirmed his affair
                          </Translated>
                        </figcaption>
                      </figure>
                      <span className="ld-pair-arrow" aria-hidden="true" />
                      <figure className="ld-post">
                        <span className="ld-post-n">{tx('Post 2')}</span>
                        <img src={assetUrl('/media/x_2120689016198897691.jpg')} alt={tx('Screenshot of a fake Donald Trump tweet')} />
                        <figcaption>
                          <small>@deba215 · X · {tx('12 Nov')}</small>
                          <Translated from="en" english={null} french="@elonmusk @zerohedge En effet 😉">
                            @elonmusk @zerohedge Indeed 😉
                          </Translated>
                        </figcaption>
                      </figure>
                    </div>
                    <LinkVote
                      linkId={`landing:${STORY.id}`}
                      relation="TWISTED_IT"
                      disputed={false}
                      fresh
                      openWhy={voteOpen}
                      confidencePct={75}
                      hasNext={false}
                      onNext={() => {}}
                      onVoted={() => setAskSource(true)}
                    />
                    {askSource && <AddSourceBar caseId={STORY.id} storyTitle={STORY.title} onDismiss={() => setAskSource(false)} />}
                  </div>
                  <div className="ld-spot-zone">
                    <span className="ld-spot" data-spot="vote" />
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
                        <rect x="4" y="7" width="32" height="26" rx="4" fill="none" stroke="#1C1C1C" strokeWidth="2.5" />
                        <path d="M 4 14 H 36" stroke="#1C1C1C" strokeWidth="2.5" />
                        <circle cx="30.5" cy="10.5" r="2" fill="#000091" />
                      </svg>
                      {tx('Narro extension')}
                    </h3>
                    <p>
                      {tx('Narro comes with you outside our site. On X, Instagram and news sites, it recognises the stories we follow, marks the words that changed, and sends the links it is unsure about to the link vote.')}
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
          <span className="ld-stn">{tx('JOIN US')}</span>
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
              <button className="ld-btn big" onClick={onAbout} {...notice('curious')}>
                {tx('Learn more about us')}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
