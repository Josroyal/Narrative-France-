import { useState } from 'react';
import { useLang, useT } from '../../i18n/i18n';
import { Vigie } from '../mascot/Vigie';
import { assetUrl } from '../../assetUrl';
import { Flag, type Country } from './Flag';
import './about.css';

/* About us: the team, the hackathon and challenge behind the project, then questions people ask. */

interface Props {
  onPlay: () => void;
  onExplore: () => void;
}

/** in the photo's order */
const NAMES = ['Delphine', 'Lucie', 'Emilie', 'Leslie', 'Josue', 'Anissa', 'Oïhana'];

const PROGRAMS: { name: string; school: string; logo: string; logoAlt: string }[] = [
  { name: 'Trustworthy and Responsible AI', school: 'École Polytechnique', logo: 'logo-polytechnique.png', logoAlt: 'École Polytechnique' },
  { name: 'Data and Economics for Public Policy', school: 'X-ENSAE', logo: 'logo-ensae.png', logoAlt: 'ENSAE' },
  { name: 'Data Science and AI for Business', school: 'X-HEC', logo: 'logo-hec.png', logoAlt: 'HEC Paris' },
];

const COUNTRIES: Country[] = ['UK', 'Peru', 'Canada', 'China', 'Netherlands', 'France'];

const QA: { q: string; a: string }[] = [
  {
    q: 'What is Narrative Observatory France?',
    a: 'It follows how a rumour travels: from its first post, often on Telegram, to X and the press, up to the Community Note. It shows where the wording was twisted or the context cut along the way.',
  },
  {
    q: 'Does Vigie decide what is true?',
    a: 'No. Vigie never says true or false. It suggests links between posts, with how sure it is, and people check them. A link is only confirmed when enough separate groups of volunteers agree.',
  },
  {
    q: 'Who checks the links?',
    a: 'Citizens, in Switchboard: a short daily game where you stamp pairs of posts as Same story, Twisted, Calls it out or Unrelated. Each stamp is one vote.',
  },
  {
    q: 'How do you stop fake accounts from gaming the votes?',
    a: 'With Vigie guard: votes that arrive through one invite chain count once, so a coordinated group cannot outvote independent volunteers. In this demo the volunteers are simulated.',
  },
  {
    q: 'Which AI does it use?',
    a: 'Open-weight models served by Albert, the French State’s AI platform: bge-m3 embeddings compare what two posts mean, and language models label each link.',
  },
  {
    q: 'Where does the data come from?',
    a: 'From 15 real stories, each ending in a Community Note: 12 on French politics and 3 on global tech, in English. Public posts on X and Telegram and articles from news sites. Small accounts are shown as aliases.',
  },
  {
    q: 'What makes the network durable?',
    a: 'It asks little of each person: a few pairs a day in Switchboard, or one click in the browser extension we imagine next. Trust comes from independent groups agreeing, not from a single moderator.',
  },
];

export function AboutView({ onPlay, onExplore }: Props) {
  const tx = useT();
  const { lang } = useLang();
  const [open, setOpen] = useState<Set<number>>(() => new Set([0]));
  const toggle = (i: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <div className="ab-root">
      {/* who we are, with the photo */}
      <section className="ab-hero">
        <div className="ab-hero-text">
          <span className="ab-eyebrow">{tx('About us')}</span>
          <h1>{tx('Seven students, one network of vigilant citizens.')}</h1>
          <p>
            {tx(
              'We are master’s students from École Polytechnique and HEC Paris. Narrative Observatory France is our project for the Disinformation & Democratic Sovereignty Hackathon, held at the initiative of the French Presidency.'
            )}
          </p>
        </div>
        <figure className="ab-photo">
          <img src={assetUrl('/team/team-hackathon.jpg')} alt={tx('The seven members of the team in front of the hackathon banner.')} />
          <figcaption>{NAMES.join(' · ')}</figcaption>
        </figure>
      </section>

      {/* the team's range: programmes as stations on one line, then where we studied and what we bring */}
      <section className="ab-team">
        <h2>{tx('Three programmes, one team')}</h2>
        <div className="ab-programs">
          <ol className="ab-line">
            {PROGRAMS.map((p) => (
              <li key={p.name}>
                <i aria-hidden="true" />
                <div>
                  <h3>{tx(p.name)}</h3>
                  <span>{p.school}</span>
                </div>
              </li>
            ))}
          </ol>
          {/* the three schools as three overlapping circles, like an additive colour chart, drifting gently */}
          <div className="ab-venn" role="img" aria-label={PROGRAMS.map((p) => p.logoAlt).join(', ')}>
            {PROGRAMS.map((p, i) => (
              <div key={p.logo} className={`ab-orb o${i}`}>
                <img src={assetUrl(`/team/${p.logo}`)} alt="" loading="lazy" />
              </div>
            ))}
          </div>
        </div>
        <div className="ab-facts">
          <div>
            <h3>{tx('Studied on three continents')}</h3>
            <ul className="ab-chips">
              {COUNTRIES.map((c) => (
                <li key={c} className="ab-country">
                  <Flag country={c} />
                  {tx(c)}
                </li>
              ))}
            </ul>
            <p>{tx('Mostly French, but international: we look at disinformation beyond the French context alone.')}</p>
          </div>
          <div>
            <h3>{tx('What we bring')}</h3>
            <ul className="ab-chips">
              {['AI', 'Data science', 'Business', 'Economics', 'Software engineering', 'Statistics', 'Public policy'].map((s) => (
                <li key={s}>{tx(s)}</li>
              ))}
            </ul>
            <p>{tx('Backed by experience in research, hackathons and international companies.')}</p>
          </div>
        </div>
      </section>

      {/* the challenge */}
      <section className="ab-challenge">
        <div className="ab-ticket">
          <span className="ab-ticket-num">
            <small>{tx('Challenge')}</small>4
          </span>
          <div>
            <h2>{tx('Building a durable citizen vigilance network')}</h2>
            {/* the challenge's own French title, under the English one (in French the title already is it) */}
            {lang === 'en' && (
              <p lang="fr" className="ab-ticket-fr">
                Bâtir un réseau de vigilance citoyen durable
              </p>
            )}
            <p>
              {tx(
                'We chose it because we believe a responsibly built AI can help citizens detect information manipulation together. It brings together our interests in AI ethics and public policy.'
              )}
            </p>
            <p className="ab-ticket-meta">{tx('Adopt AI Artefact Hackathon · Disinformation & Democratic Sovereignty · next stop, the Grand Palais')}</p>
          </div>
        </div>
      </section>

      {/* questions people ask */}
      <section className="ab-qa" aria-labelledby="ab-qa-h">
        <div className="ab-qa-head">
          <Vigie mood={open.size ? 'noted' : 'curious'} size={56} />
          <h2 id="ab-qa-h">{tx('Questions & answers')}</h2>
        </div>
        <ul className="ab-qa-list">
          {QA.map((item, i) => {
            const isOpen = open.has(i);
            return (
              <li key={item.q} className={isOpen ? 'open' : ''}>
                <button type="button" id={`ab-q-${i}`} aria-expanded={isOpen} aria-controls={`ab-a-${i}`} onClick={() => toggle(i)}>
                  <span>{tx(item.q)}</span>
                  <i aria-hidden="true" />
                </button>
                <div id={`ab-a-${i}`} role="region" aria-labelledby={`ab-q-${i}`} className="ab-a" aria-hidden={!isOpen}>
                  <div>
                    <p>{tx(item.a)}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="ab-end">
        <Vigie mood="inviting" size={88} />
        <h2>{tx('See it working.')}</h2>
        <div className="ab-end-ctas">
          <button type="button" className="ab-btn primary" onClick={onExplore}>
            {tx('Open the map')}
          </button>
          <button type="button" className="ab-btn" onClick={onPlay}>
            {tx('Play today’s shift')}
          </button>
        </div>
      </section>
    </div>
  );
}
