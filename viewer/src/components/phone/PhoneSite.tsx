import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Languages } from 'lucide-react';
import { useLang, useT } from '../../i18n/i18n';
import { Vigie, type VigieMood } from '../mascot/Vigie';
import { Flag, type Country } from '../about/Flag';
import { assetUrl } from '../../assetUrl';
import './phone.css';

/**
 * The phone site: a hidden page (?view=phone) reached from the QR code on the deck's last slide.
 * Two tabs only, Home and About us, built for a phone screen first: one column, no pinned art,
 * no guide flying over the page, just sections that rise in as they scroll into view.
 */

type Tab = 'home' | 'about';

/* sections fade up once, when they first come into view */
function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setOn(true);
          io.disconnect();
        }
      },
      { threshold: 0.18 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`ph-reveal ${on ? 'on' : ''} ${className}`}>
      {children}
    </div>
  );
}

/* Narro reacts once its section is on screen */
function NonoAt({ mood, size = 64 }: { mood: VigieMood; size?: number }) {
  return (
    <span className="ph-narro" aria-hidden="true">
      <Vigie mood={mood} size={size} />
    </span>
  );
}

export function PhoneSite() {
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(location.search).get('tab') === 'about' ? 'about' : 'home'));
  const scroller = useRef<HTMLDivElement>(null);
  const { lang, setLang } = useLang();
  const t = useT();

  const go = (next: Tab) => {
    setTab(next);
    scroller.current?.scrollTo({ top: 0 });
    const u = new URL(location.href);
    if (next === 'about') u.searchParams.set('tab', 'about');
    else u.searchParams.delete('tab');
    history.replaceState(null, '', u);
  };

  return (
    <div className="ph-app">
      <header className="ph-bar">
        <button type="button" className="ph-brand" onClick={() => go('home')} aria-label="Narro">
          <span className="ph-ring" aria-hidden="true" />
          Narro
        </button>
        <button type="button" className="ph-lang" onClick={() => setLang(lang === 'en' ? 'fr' : 'en')} aria-label={lang === 'en' ? 'Passer en français' : 'Switch to English'}>
          <Languages size={15} strokeWidth={2.2} aria-hidden="true" />
          <b className={lang === 'en' ? 'on' : ''}>EN</b>
          <b className={lang === 'fr' ? 'on' : ''}>FR</b>
        </button>
      </header>

      <div className="ph-scroll" ref={scroller}>
        {tab === 'home' ? <Home t={t} onAbout={() => go('about')} /> : <About t={t} />}
      </div>

      <nav className="ph-tabs" aria-label={t('Sections')}>
        <button type="button" aria-current={tab === 'home' ? 'page' : undefined} onClick={() => go('home')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" />
          </svg>
          {t('Home')}
        </button>
        <button type="button" aria-current={tab === 'about' ? 'page' : undefined} onClick={() => go('about')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="9" cy="8" r="3.2" />
            <path d="M3 19c0-3.6 2.7-5.6 6-5.6s6 2 6 5.6" />
            <circle cx="17" cy="9" r="2.6" />
            <path d="M16 13.6c2.9 0 5 1.7 5 5.4" />
          </svg>
          {t('About us')}
        </button>
      </nav>
    </div>
  );
}

/* ───────────────────────── Home ───────────────────────── */

const ANSWERS = [
  { en: 'Faithful', c: 'var(--faithful)' },
  { en: 'Omission', c: 'var(--omission)' },
  { en: 'Exaggeration', c: 'var(--exag)' },
  { en: 'Addition', c: 'var(--addition)' },
];

function Home({ t, onAbout }: { t: ReturnType<typeof useT>; onAbout: () => void }) {
  return (
    <div className="ph-page">
      <i className="ph-line" aria-hidden="true" />

      {/* hero */}
      <section className="ph-hero">
        <div className="ph-hello">
          <Vigie mood="curious" size={92} />
          <span className="ph-say">{t('Hi! I’m Narro.')}</span>
        </div>
        <h1>
          {t('Rumours aren’t made up.')} <em>{t('They’re twisted.')}</em>
        </h1>
        <p className="ph-lead">{t('Narro maps how a story changes as it moves across platforms, and lets anyone check it in 90 seconds. We never say what is true or false: we show what changed.')}</p>
        <div className="ph-race">
          <div>
            <b>{t('80 min')}</b>
            <span>{t('for a post to get half of all its views')}</span>
          </div>
          <div className="late">
            <b>{t('hours, days')}</b>
            <span>{t('for a fact-check to arrive')}</span>
          </div>
        </div>
        <span className="ph-cue">{t('Scroll to see how it works')} ↓</span>
      </section>

      {/* one story, told in three stops */}
      <section className="ph-sec">
        <span className="ph-stn">{t('ONE STORY')}</span>
        <Reveal>
          <h2>{t('How a true story became a fake tweet.')}</h2>
        </Reveal>

        <Reveal className="ph-step">
          <span className="ph-stop" aria-hidden="true" />
          <span className="ph-n">1</span>
          <h3>{t('It starts as a real article.')}</h3>
          <p>{t('On 9 November, Business Insider reports that Donald Trump backed Nvidia’s CEO after he confirmed an affair.')}</p>
          <div className="ph-card">
            <div className="ph-who">
              <span className="ph-av">BI</span>businessinsider.com <small>{t('9 Nov')}</small>
            </div>
            <div className="ph-art">
              <img src={assetUrl('/deck/assets/idea-article.jpg')} alt="" loading="lazy" />
              <p>
                <mark>Trump</mark> {t('backs')} <mark>Jensen Huang</mark> {t('after the Nvidia CEO confirmed his')} <mark>{t('affair')}</mark>.
              </p>
            </div>
          </div>
        </Reveal>

        <Reveal className="ph-step">
          <span className="ph-stop cut" aria-hidden="true" />
          <span className="ph-n cut">2</span>
          <h3>{t('Days later, it is twisted.')}</h3>
          <p>{t('A screenshot of a “Trump tweet” goes viral. Same people, same affair, but a sentence Trump never posted. No source.')}</p>
          <div className="ph-card">
            <div className="ph-who">
              <span className="ph-av dark">VD</span>Viral Daily <small>X · {t('12 Nov')}</small>
            </div>
            <img className="ph-shot" src={assetUrl('/deck/assets/idea-fake-tweet.jpg')} alt={t('A fake screenshot of a Trump tweet')} loading="lazy" />
            <div className="ph-meta">
              <span>
                <b>{t('24.9M')}</b> {t('views')}
              </span>
              <span className="ph-chip cut">{t('ADDED ON THE WAY')}</span>
            </div>
          </div>
          <NonoAt mood="twisted" size={56} />
        </Reveal>

        <Reveal className="ph-step">
          <span className="ph-stop note" aria-hidden="true" />
          <span className="ph-n note">3</span>
          <h3>{t('On Narro, you see the whole journey.')}</h3>
          <p>{t('Narro links each post to where it came from. Citizens check each link. The verified route shows the real article where it started, and the moment the fake screenshot was added.')}</p>
          <div className="ph-route">
            <span>
              <i className="k" />
              {t('Kept: Trump, Jensen, the affair')}
            </span>
            <span>
              <i className="a" />
              {t('Added: a tweet Trump never posted')}
            </span>
            <b>✓ {t('Verified route')}</b>
          </div>
          <NonoAt mood="noted" size={56} />
        </Reveal>
      </section>

      {/* the three parts */}
      <section className="ph-sec">
        <span className="ph-stn">{t('HOW IT WORKS')}</span>
        <Reveal>
          <h2>{t('AI and people, together.')}</h2>
          <p className="ph-sub">{t('The AI does the heavy lifting. People step in where it is unsure.')}</p>
        </Reveal>

        <Reveal className="ph-part">
          <div className="ph-pi bleu">
            <Vigie mood="noted" size={40} tone="light" />
          </div>
          <div>
            <h3>{t('Narro, the AI')}</h3>
            <p>{t('Reads the posts and the sources, and suggests the first links, with how sure it is.')}</p>
          </div>
        </Reveal>

        <Reveal className="ph-part">
          <div className="ph-pi">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3.5 2.5" />
            </svg>
          </div>
          <div>
            <h3>{t('You, 90 seconds')}</h3>
            <p>{t('One link the AI is unsure about. Four answers, no true / false button:')}</p>
            <div className="ph-answers">
              {ANSWERS.map((a) => (
                <span key={a.en} style={{ background: a.c }}>
                  {t(a.en)}
                </span>
              ))}
            </div>
          </div>
        </Reveal>

        <Reveal className="ph-part">
          <div className="ph-pi">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3l8 3v6c0 5-3.5 8.4-8 9.5C7.5 20.4 4 17 4 12V6z" />
              <path d="M8.5 12l2.5 2.5 4.5-5" />
            </svg>
          </div>
          <div>
            <h3>{t('Narro guard')}</h3>
            <p>{t('A fake crowd counts as one voice. A link needs separate groups to agree.')}</p>
          </div>
        </Reveal>

        <Reveal className="ph-part next">
          <div className="ph-pi">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2.5" />
              <path d="M3 9h18" />
            </svg>
          </div>
          <div>
            <h3>
              {t('Narro extension')} <span className="ph-chip">{t('NEXT')}</span>
            </h3>
            <p>{t('Right where you scroll: Narro tells you where a post started and what changed.')}</p>
          </div>
        </Reveal>
      </section>

      {/* the board */}
      <section className="ph-sec ph-go">
        <span className="ph-stn">{t('SO FAR')}</span>
        <Reveal className="ph-board">
          <Vigie mood="inviting" size={64} tone="light" />
          <h2>{t('Built in two days.')}</h2>
          <dl>
            <div>
              <dd>15</dd>
              <dt>{t('real stories')}</dt>
            </div>
            <div>
              <dd>{t('1,080')}</dd>
              <dt>{t('posts')}</dt>
            </div>
            <div>
              <dd>300</dd>
              <dt>{t('links drawn by the AI')}</dt>
            </div>
          </dl>
          <p>{t('France picks its next president in April 2027. We want millions of people to see the twist in time.')}</p>
          <button type="button" className="ph-btn primary" onClick={onAbout}>
            {t('Meet the team')} <span aria-hidden="true">›</span>
          </button>
          <a className="ph-btn" href={assetUrl('/')}>
            {t('Open the observatory')}
          </a>
          <small>{t('Not made for phones yet: open it on a computer for the full map.')}</small>
        </Reveal>
      </section>
    </div>
  );
}

/* ───────────────────────── About us ───────────────────────── */

const NAMES = ['Delphine', 'Lucie', 'Emilie', 'Leslie', 'Josue', 'Anissa', 'Oïhana'];
const PROGRAMS = [
  { name: 'Trustworthy and Responsible AI', school: 'École Polytechnique', logo: 'logo-polytechnique.png' },
  { name: 'Data and Economics for Public Policy', school: 'X-ENSAE', logo: 'logo-ensae.png' },
  { name: 'Data Science and AI for Business', school: 'X-HEC', logo: 'logo-hec.png' },
];
const COUNTRIES: Country[] = ['UK', 'Peru', 'Canada', 'China', 'Netherlands', 'France'];
const SKILLS = ['AI', 'Data science', 'Business', 'Economics', 'Software engineering', 'Statistics', 'Public policy'];
const QA: { q: string; a: string }[] = [
  {
    q: 'What is Narro?',
    a: 'Narrative Observatory France, Narro for short, maps how a story changes as it moves across platforms, and lets anyone check it in 90 seconds. We are not another fact-checker: we never say what is true or false. We show what changed.',
  },
  {
    q: 'Does Narro decide what is true?',
    a: 'No. Narro, our AI, reads the posts and the sources and suggests the links between them, with how sure it is. Anything it puts on the map is marked as not checked by people yet, and anyone can challenge it.',
  },
  {
    q: 'Who checks the links?',
    a: 'Citizens, in 90 seconds. When the AI is unsure about a link, you see the source and the post side by side and pick one of four answers: faithful, omission, exaggeration or addition. There is no true or false button.',
  },
  {
    q: 'How do you stop fake accounts from gaming the votes?',
    a: 'With Narro guard. Accounts that team up to cheat count as one voice, and a link only reaches the map when separate groups of people agree. In this demo the voters are simulated.',
  },
  {
    q: 'What makes the network durable?',
    a: 'It asks little of each person. The AI does the heavy work on every story, and people only step in where it is unsure. Going from a few stories to thousands doesn’t mean hiring thousands of fact-checkers: it means more citizens, 90 seconds each.',
  },
  {
    q: 'Why now?',
    a: 'France elects its president in April 2027, and Romania showed in 2024 that an election can be won, and lost, on social media. We want millions of people to see the twist in time.',
  },
  {
    q: 'Where does the data come from?',
    a: 'From 15 real stories: 12 on French politics and 3 on global tech. Public posts on X and Telegram, and news articles. Small accounts are never named.',
  },
  {
    q: 'What comes next?',
    a: 'Narro as a browser extension, right where you scroll. Then more sources, like newspapers and official websites, and more kinds of content: video, audio, images.',
  },
];

function About({ t }: { t: ReturnType<typeof useT> }) {
  const { lang } = useLang();
  const [open, setOpen] = useState(0);
  return (
    <div className="ph-page ab">
      <section className="ph-ab-hero">
        <span className="ph-eyebrow">{t('About us')}</span>
        <h1>{t('Seven students, one network of vigilant citizens.')}</h1>
        <figure className="ph-photo">
          <img src={assetUrl('/team/team-hackathon.jpg')} alt={t('The seven members of the team in front of the hackathon banner.')} />
          <figcaption>{NAMES.join(' · ')}</figcaption>
        </figure>
        <p>
          {t(
            'We are master’s students from École Polytechnique, ENSAE, and HEC Paris. Narrative Observatory France is our project for the Disinformation & Democratic Sovereignty Hackathon, held at the initiative of the French Presidency.'
          )}
        </p>
      </section>

      <Reveal className="ph-ab-sec">
        <h2>{t('Three programmes, one team')}</h2>
        <ul className="ph-progs">
          {PROGRAMS.map((p) => (
            <li key={p.name}>
              <img src={assetUrl(`/team/${p.logo}`)} alt="" loading="lazy" />
              <div>
                <b>{t(p.name)}</b>
                <span>{p.school}</span>
              </div>
            </li>
          ))}
        </ul>
      </Reveal>

      <Reveal className="ph-ab-sec">
        <h2>{t('Studied on three continents')}</h2>
        <ul className="ph-chips">
          {COUNTRIES.map((c) => (
            <li key={c}>
              <Flag country={c} />
              {t(c)}
            </li>
          ))}
        </ul>
        <h2 className="mt">{t('What we bring')}</h2>
        <ul className="ph-chips">
          {SKILLS.map((s) => (
            <li key={s}>{t(s)}</li>
          ))}
        </ul>
      </Reveal>

      <Reveal className="ph-ab-sec">
        <div className="ph-ticket">
          <span className="ph-tnum">
            <small>{t('Challenge')}</small>4
          </span>
          <h2>{t('Building a durable citizen vigilance network')}</h2>
          {lang === 'en' && (
            <p lang="fr" className="ph-tfr">
              Bâtir un réseau de vigilance citoyen durable
            </p>
          )}
          <p>{t('We chose it because we believe a responsibly built AI can help citizens detect information manipulation together. It brings together our interests in AI ethics and public policy.')}</p>
          <small className="ph-tmeta">{t('Adopt AI Artefact Hackathon · Disinformation & Democratic Sovereignty · Grand Palais, Paris')}</small>
        </div>
      </Reveal>

      <Reveal className="ph-ab-sec">
        <div className="ph-qa-head">
          <Vigie mood={open >= 0 ? 'noted' : 'curious'} size={44} />
          <h2>{t('Questions & answers')}</h2>
        </div>
        <ul className="ph-qa">
          {QA.map((item, i) => (
            <li key={item.q} className={open === i ? 'open' : ''}>
              <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                <span>{t(item.q)}</span>
                <i aria-hidden="true" />
              </button>
              <div className="ph-a">
                <div>
                  <p>{t(item.a)}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Reveal>

      <section className="ph-ab-end">
        <Vigie mood="inviting" size={72} />
        <h2>{t('Merci.')}</h2>
        <p>Team MX7 · Narrative Observatory France</p>
      </section>
    </div>
  );
}
