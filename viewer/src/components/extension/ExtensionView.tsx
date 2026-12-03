import { currentLang, translate, useT } from '../../i18n/i18n';

const tr = (en: string, vars?: Record<string, string | number>) => translate(currentLang(), en, vars);
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Vigie, type VigieMood } from '../mascot/Vigie';
import { loadExtData, type ExtData } from './data';
import { assetUrl } from '../../assetUrl';
import './extension.css';

/* Vigie in your browser: a concept story, told on one sticky browser window while you scroll.
   Real: story 006's posts, words, times and links. Invented: the extension, the Instagram post, the reminder. */

interface Props {
  onPlay: () => void;
  onExplore: () => void;
}

type Scene = 'feed' | 'insta' | 'article' | 'tab';
interface Step {
  scene: Scene;
  panel: 'none' | 'known' | 'words' | 'send' | 'source' | 'shift' | 'promise';
  mood: VigieMood;
  label: string;
  title: string;
  body: (d: ExtData) => string;
}

const STEPS: Step[] = [
  {
    scene: 'feed',
    panel: 'none',
    mood: 'curious',
    label: 'On X',
    title: 'A post you have seen before',
    body: () => 'You are scrolling X. This post is going viral. Vigie, in your toolbar, recognises it and lights up.',
  },
  {
    scene: 'feed',
    panel: 'known',
    mood: 'following',
    label: 'One click',
    title: 'Vigie already followed this story',
    body: (d) => tr('Click Vigie and it flies in with what it knows: the story came from {a}, travelled for {b}, and a Community Note arrived {c} after the post on X.', { a: d.route[0], b: d.journey, c: d.noteAfter }),
  },
  {
    scene: 'feed',
    panel: 'words',
    mood: 'twisted',
    label: 'On the post',
    title: 'The words that changed, marked in place',
    body: (d) => tr('Vigie underlines, right on the post, the phrases that are not in the {a} source it repeats. It never says true or false; it shows what changed.', { a: d.post.sourceAuthor }),
  },
  {
    scene: 'insta',
    panel: 'send',
    mood: 'curious',
    label: 'On Instagram',
    title: 'Something Vigie has not seen yet',
    body: () => 'Send it to Vigie. It looks for where the claim came from. When it is unsure, the link goes to people to check, never straight to a verdict.',
  },
  {
    scene: 'article',
    panel: 'source',
    mood: 'following',
    label: 'On a news site',
    title: 'Who repeated this article, and who twisted it',
    body: (d) => tr('On {a}, Vigie works backwards: {b} posts repeat this article, and {c} of them changed its wording.', { a: d.article.domain, b: d.article.repeats, c: d.article.changed }),
  },
  {
    scene: 'tab',
    panel: 'shift',
    mood: 'inviting',
    label: 'Once a day',
    title: 'Your daily shift, from the toolbar',
    body: () => 'A gentle reminder, then a pair to stamp right in the panel. Each stamp is one vote; finish the shift on the site.',
  },
  {
    scene: 'tab',
    panel: 'promise',
    mood: 'noted',
    label: 'Your browsing',
    title: 'Vigie only looks when you ask',
    body: () => 'It reads a page only when you click it, never asks your politics, and what you read stays in your browser.',
  },
];

const IDEAS: { name: string; line: string; who: string }[] = [
  { name: 'Note watch', line: 'Tells you when a post you saw gets a Community Note, days later.', who: 'Everyone' },
  { name: 'Source trail', line: 'Select any quote on a page, right-click, and see where it first appeared.', who: 'Journalists' },
  { name: 'Screenshot check', line: 'Drop a screenshot of a post; Vigie reads it and says if it knows the story.', who: 'Everyone' },
  { name: 'Language bridge', line: 'Shows the original Russian or English source next to the French post, translated.', who: 'Fact-checkers' },
  { name: 'Share the route', line: 'Send a friend the story’s route card instead of an argument.', who: 'Young people' },
  { name: 'Local watch', line: 'Follow rumours about your own city: transit, water, schools.', who: 'Town halls, local newsrooms' },
  { name: 'Newsroom export', line: 'One click turns a story’s route into an embed for an article.', who: 'Journalists' },
  { name: 'Shift streaks', line: 'A daily ritual on the metro: a few pairs, a streak, a rank stamp.', who: 'Players' },
  { name: 'Weekly digest', line: 'The stories that travelled most in your feeds this week, in one card.', who: 'Everyone' },
];

const STAMPS = ['Same story', 'Twisted', 'Calls it out', 'Unrelated'];

function marked(text: string, spans: string[], on: boolean) {
  const clean = spans.map((s) => s.trim()).filter((s) => s.length > 1);
  if (!clean.length) return text;
  const re = new RegExp(`(${clean.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return text.split(re).map((part, i) =>
    clean.some((s) => s.toLowerCase() === part.toLowerCase()) ? (
      <mark key={i} className={`xv-mark ${on ? 'on' : ''}`}>
        {part}
      </mark>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    )
  );
}

export function ExtensionView({ onPlay, onExplore }: Props) {
  const tx = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const toolRef = useRef<HTMLSpanElement>(null);
  const panelVigieRef = useRef<HTMLSpanElement>(null);
  const [data, setData] = useState<ExtData | null>(null);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState(0);
  const [stamp, setStamp] = useState<string | null>(null);
  const [sendPhase, setSendPhase] = useState(0);
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    let live = true;
    loadExtData()
      .then((d) => live && setData(d))
      .catch((e) => {
        console.error(e);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);

  // scroll drives the story: each step owns an equal slice of the track
  useEffect(() => {
    const root = rootRef.current;
    const track = trackRef.current;
    if (!root || !track || !data) return;
    const onScroll = () => {
      const span = track.offsetHeight - root.clientHeight;
      const p = Math.min(0.999, Math.max(0, (root.scrollTop - track.offsetTop) / Math.max(1, span)));
      setStep(Math.floor(p * STEPS.length));
    };
    onScroll();
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => root.removeEventListener('scroll', onScroll);
  }, [data]);

  const s = STEPS[step];
  const panelOpen = s.panel !== 'none';

  // the signature moment: Vigie hops out of the toolbar into the panel it opens
  const prevOpen = useRef(false);
  useLayoutEffect(() => {
    const from = toolRef.current;
    const to = panelVigieRef.current;
    if (panelOpen && !prevOpen.current && from && to && !reduce) {
      const a = from.getBoundingClientRect();
      const b = to.getBoundingClientRect();
      gsap.fromTo(
        to,
        { x: a.left - b.left, y: a.top - b.top, scale: 0.42, transformOrigin: '0 0' },
        { x: 0, y: 0, scale: 1, duration: 0.7, ease: 'power3.out' }
      );
    }
    prevOpen.current = panelOpen;
  }, [panelOpen, reduce]);

  // sending a post: reading, then a possible source, then people check
  useEffect(() => {
    if (s.panel !== 'send') {
      setSendPhase(0);
      return;
    }
    if (reduce) {
      setSendPhase(3);
      return;
    }
    const t = [600, 1500, 2600].map((ms, i) => window.setTimeout(() => setSendPhase(i + 1), ms));
    return () => t.forEach(window.clearTimeout);
  }, [s.panel, reduce]);

  useEffect(() => {
    if (s.panel !== 'shift') setStamp(null);
  }, [s.panel]);

  const jump = useCallback((i: number) => {
    const root = rootRef.current;
    const track = trackRef.current;
    if (!root || !track) return;
    const span = track.offsetHeight - root.clientHeight;
    root.scrollTo({ top: track.offsetTop + ((i + 0.5) / STEPS.length) * span, behavior: reduce ? 'auto' : 'smooth' });
  }, [reduce]);

  const url = { feed: 'x.com/home', insta: 'instagram.com/p/example', article: data ? `${data.article.domain}/news/…` : '', tab: 'New tab' }[s.scene];

  return (
    <div className="xv-root" ref={rootRef}>
      {/* hero: the idea in one sentence, Vigie sitting on a toolbar */}
      <section className="xv-hero">
        <h1>{tx('Vigie, wherever you read.')}</h1>
        <p>
          {tx('The same guide, as a browser extension for X, Instagram and news sites. It recognises stories it has already followed, marks the words that changed, and takes what it hasn’t seen to people. Scroll through one day with it.')}
        </p>
        <div className="xv-hero-bar" aria-hidden="true">
          <span className="xv-sign">{tx('Concept · not built yet')}</span>
          <span className="xv-dots"><i /><i /><i /></span>
          <span className="xv-url">{tx('x.com/home')}</span>
          <span className="xv-hero-vigie">
            <Vigie mood="inviting" size={120} idle />
          </span>
        </div>
        <span className="xv-scroll-cue" aria-hidden="true">{tx('Scroll ↓')}</span>
      </section>

      <div className="xv-track" ref={trackRef} style={{ height: `${STEPS.length * 85 + 15}vh` }}>
        <div className="xv-stage">
          {failed ? (
            <div className="xv-state">{tx('The case files could not be loaded, so the story cannot show its figures.')}</div>
          ) : !data ? (
            <div className="xv-state">
              <Vigie mood="following" size={64} />
              {tx('Loading the story…')}
            </div>
          ) : (
            <>
              {/* caption column: where we are, what happens */}
              <aside className="xv-cap" aria-live="polite">
                <ol className="xv-steps" aria-label={tx('Story steps')}>
                  {STEPS.map((st, i) => (
                    <li key={st.label}>
                      <button type="button" className={i === step ? 'on' : i < step ? 'done' : ''} onClick={() => jump(i)} aria-current={i === step ? 'step' : undefined}>
                        <i aria-hidden="true" />
                        <span>{tx(st.label)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
                <div key={step} className="xv-cap-text">
                  <h2>{tx(s.title)}</h2>
                  <p>{tx(s.body(data))}</p>
                </div>
              </aside>

              {/* the browser window */}
              <div className="xv-window" role="img" aria-label={`Browser showing ${url}${panelOpen ? ', with the Vigie panel open' : ''}`}>
                <div className="xv-chrome">
                  <span className="xv-dots"><i /><i /><i /></span>
                  <span className="xv-url">{url}</span>
                  <span ref={toolRef} className={`xv-tool ${step === 0 ? 'knows' : ''} ${panelOpen ? 'open' : ''}`}>
                    <Vigie mood={step === 0 ? 'curious' : s.mood} size={26} />
                    {step === 0 && <b className="xv-badge">1</b>}
                  </span>
                </div>

                <div className={`xv-page ${panelOpen ? 'with-panel' : ''}`}>
                  {/* X feed: the real post from story 006, under its alias */}
                  <div className={`xv-scene xv-feed ${s.scene === 'feed' ? 'on' : ''}`}>
                    <div className="xv-skel" />
                    <article className="xv-post">
                      <header>
                        <span className="xv-av">#{data.post.author.replace(/\D/g, '') || '1'}</span>
                        <div>
                          <strong>{data.post.author}</strong>
                          <small>{tx('alias · under 10k followers')}</small>
                        </div>
                      </header>
                      <p lang="fr">{marked(data.post.text.slice(0, 230), data.post.spans, s.panel === 'words')}</p>
                      {data.post.image && <img src={assetUrl(data.post.image)} alt="" />}
                      <footer>
                        {data.post.views > 0 && <span><b>{data.post.views.toLocaleString('en-US')}</b> {tx('views')}</span>}
                        {data.post.likes > 0 && <span><b>{data.post.likes.toLocaleString('en-US')}</b> {tx('likes')}</span>}
                      </footer>
                    </article>
                    <div className="xv-skel short" />
                  </div>

                  {/* Instagram: an invented post Vigie has not seen */}
                  <div className={`xv-scene xv-insta ${s.scene === 'insta' ? 'on' : ''}`}>
                    <article className="xv-ig">
                      <header>
                        <span className="xv-av round">{tx('ex')}</span>
                        <strong>{tx('example.account')}</strong>
                        <span className="xv-invented">{tx('Invented example')}</span>
                      </header>
                      <div className="xv-ig-img" lang={currentLang()}>
                        <span>{tx('Free metro all summer in Lyon,')}</span>
                        <span>{tx('it’s official!')}</span>
                      </div>
                      <p lang={currentLang()}>{tx('Share before it disappears 🚇')}</p>
                    </article>
                  </div>

                  {/* a news site: the real article the posts repeated */}
                  <div className={`xv-scene xv-article ${s.scene === 'article' ? 'on' : ''}`}>
                    <article className="xv-news">
                      <small>{data.article.domain}</small>
                      <h3>{data.article.title}</h3>
                      {data.article.image && <img src={assetUrl(data.article.image)} alt="" />}
                      <div className="xv-skel" />
                      <div className="xv-skel short" />
                    </article>
                  </div>

                  {/* a new tab, where the daily reminder lands */}
                  <div className={`xv-scene xv-tab ${s.scene === 'tab' ? 'on' : ''}`}>
                    <div className="xv-tab-mark" aria-hidden="true">
                      <Vigie mood={s.panel === 'promise' ? 'noted' : 'curious'} size={110} />
                      <span>{tx('New tab')}</span>
                    </div>
                    <div className={`xv-toast ${s.panel === 'shift' ? 'on' : ''}`}>
                      <Vigie mood="inviting" size={30} />
                      <div>
                        <b>{tx('Today’s shift is ready')}</b>
                        <span>{tx('A few pairs, about three minutes.')}</span>
                      </div>
                      <span className="xv-invented">{tx('Invented reminder')}</span>
                    </div>
                  </div>

                  {/* the panel: glass over the page, Vigie in its header */}
                  <div className={`xv-panel ${panelOpen ? 'open' : ''} mood-${s.mood}`} aria-hidden={!panelOpen}>
                    <div className="xv-panel-head">
                      <span ref={panelVigieRef} className="xv-panel-vigie">
                        <Vigie mood={s.mood} size={44} />
                      </span>
                      <div>
                        <b>{tx('Vigie')}</b>
                        <span>
                          {s.panel === 'known' || s.panel === 'words'
                            ? tx('Story {n} · already on the map', { n: data.caseNum })
                            : tx(s.panel === 'send'
                              ? 'Not on the map yet'
                              : s.panel === 'source'
                                ? 'Source mode'
                                : s.panel === 'shift'
                                  ? 'Daily shift'
                                  : 'How Vigie behaves')}
                        </span>
                      </div>
                    </div>

                    {s.panel === 'known' && (
                      <div className="xv-pane" key="known">
                        <p className="xv-lead" lang="fr">{data.title}</p>
                        <ol className="xv-route">
                          {data.route.map((r, i) => (
                            <li key={r} className={r === 'Community Note' ? 'note' : i === 0 ? 'first' : ''}>
                              <i />
                              <span>{r}</span>
                            </li>
                          ))}
                        </ol>
                        <div className="xv-figs">
                          <div><b>{data.journey}</b><span>{tx('on the move')}</span></div>
                          <div><b>{data.noteAfter}</b><span>{tx('from post to Note')}</span></div>
                          <div><b>{data.stories}</b><span>{tx('stories Vigie follows')}</span></div>
                        </div>
                        <span className="xv-cta">{tx('Follow the story on the map ›')}</span>
                      </div>
                    )}

                    {s.panel === 'words' && (
                      <div className="xv-pane" key="words">
                        <p className="xv-lead">{data.post.spans.length} {tx('phrases are not in the')} {data.post.sourceAuthor} {tx('source:')}</p>
                        <ul className="xv-spans" lang="fr">
                          {data.post.spans.map((sp) => (
                            <li key={sp}><mark className="xv-mark on">{sp}</mark></li>
                          ))}
                        </ul>
                        <p className="xv-note">{tx('Vigie never says true or false. It shows what changed on the way.')}</p>
                      </div>
                    )}

                    {s.panel === 'send' && (
                      <div className="xv-pane" key="send">
                        <span className={`xv-send ${sendPhase > 0 ? 'sent' : ''}`}>{sendPhase > 0 ? tx('Sent to Vigie ✓') : tx('Send it to Vigie')}</span>
                        <ol className="xv-progress">
                          <li className={sendPhase >= 1 ? 'on' : ''}>{tx('Reading the post')}</li>
                          <li className={sendPhase >= 2 ? 'on' : ''}>{tx('Possible source: a transit notice')} <em>{tx('(example)')}</em></li>
                          <li className={sendPhase >= 3 ? 'on' : ''}>{tx('Not sure enough: people will check it in Switchboard')}</li>
                        </ol>
                      </div>
                    )}

                    {s.panel === 'source' && (
                      <div className="xv-pane" key="source">
                        <div className="xv-bars">
                          <div>
                            <span>{tx('Posts that repeat it')}</span>
                            <i style={{ width: '100%' }} />
                            <b>{data.article.repeats}</b>
                          </div>
                          <div className="cut">
                            <span>{tx('Changed its wording')}</span>
                            <i style={{ width: `${(data.article.changed / Math.max(1, data.article.repeats)) * 100}%` }} />
                            <b>{data.article.changed}</b>
                          </div>
                        </div>
                        <ul className="xv-who">
                          {data.article.authors.map((a) => (
                            <li key={a}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {s.panel === 'shift' && (
                      <div className="xv-pane" key="shift">
                        <div className="xv-pair">
                          <p><small>{data.pair.sourceAuthor}</small>{data.pair.source}</p>
                          <p lang="fr"><small>{data.pair.postAuthor}</small>{data.pair.post}…</p>
                        </div>
                        <div className="xv-stamps" role="group" aria-label={tx('Stamp this pair')}>
                          {STAMPS.map((st) => (
                            <button key={st} type="button" className={stamp === st ? 'on' : ''} onClick={() => setStamp(st)} tabIndex={panelOpen ? 0 : -1}>
                              {tx(st)}
                            </button>
                          ))}
                        </div>
                        <p className="xv-note">
                          {stamp ? tx('Stamped “{s}”. That is one vote; a link counts once enough separate groups agree.', { s: tx(stamp) }) : tx('Is the post the same story as the article?')}
                        </p>
                        <button type="button" className="xv-cta link" onClick={onPlay} tabIndex={panelOpen ? 0 : -1}>
                          {tx('Play today’s full shift ›')}
                        </button>
                      </div>
                    )}

                    {s.panel === 'promise' && (
                      <div className="xv-pane" key="promise">
                        <ul className="xv-promise">
                          <li><b>{tx('Only on click.')}</b> {tx('Vigie reads a page when you ask, never in the background.')}</li>
                          <li><b>{tx('Nothing leaves your browser')}</b> {tx('except what you choose to send.')}</li>
                          <li><b>{tx('No politics, no verdicts.')}</b> {tx('It shows where a story came from and what changed.')}</li>
                          <li><b>{tx('Small accounts stay aliases,')}</b> {tx('as on the site.')}</li>
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ideas, as stations on one line */}
      <section className="xv-ideas">
        <h2>{tx('What else Vigie could do in your browser')}</h2>
        <p className="xv-ideas-sub">{tx('Ideas to grow the extension, and to bring people back to the map.')}</p>
        <ol className="xv-line">
          {IDEAS.map((idea) => (
            <li key={idea.name}>
              <i aria-hidden="true" />
              <div>
                <h3>{tx(idea.name)}</h3>
                <p>{tx(idea.line)}</p>
                <span>{tx('For')} {tx(idea.who).toLowerCase()}</span>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="xv-end">
        <Vigie mood="inviting" size={96} />
        <h2>{tx('The extension is next. The map is here today.')}</h2>
        <div className="xv-end-ctas">
          <button type="button" className="xv-btn primary" onClick={onExplore}>{tx('Open the map')}</button>
          <button type="button" className="xv-btn" onClick={onPlay}>{tx('Play today’s shift')}</button>
        </div>
        <p className="xv-foot">
          {tx('Real: story')} {data?.caseNum ?? '006'}’s posts, phrases, times and links, read from the case files. Invented: the
          extension and its panel, the Instagram post, the transit notice and the reminder. Nothing on this page is built yet.
        </p>
      </section>
    </div>
  );
}
