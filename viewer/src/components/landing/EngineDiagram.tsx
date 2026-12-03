import { useT } from '../../i18n/i18n';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Puzzle } from 'lucide-react';
import { Vigie } from '../mascot/Vigie';

gsap.registerPlugin(ScrollTrigger);

/**
 * The Vigie engine, as its two machines: Vigie extension finds posts where people read, people
 * stamp them in the Switchboard, and Vigie guard checks those people before a link reaches the map.
 * Each machine is one card with three rules, each rule a small drawing and one sentence. The
 * extension's card is drawn as a browser window with Vigie in its toolbar, so it reads as an extension.
 * The rows rise in once when the cards come into view.
 */
type Rule = { icon: ReactNode; title: string; text: string };

const EXTENSION: Rule[] = [
  {
    title: 'Recognises',
    text: 'Spots stories it already follows.',
    icon: (
      <svg viewBox="0 0 56 40">
        <rect x="4" y="6" width="48" height="30" rx="5" className="i-line" />
        <path d="M 4 14 H 52" className="i-line" />
        <circle cx="45" cy="10" r="2.6" className="i-bleu" />
        <path d="M 11 22 H 38 M 11 28 H 30" className="i-soft" />
      </svg>
    ),
  },
  {
    title: 'Marks what changed',
    text: 'Highlights words that are not in the source.',
    icon: (
      <svg viewBox="0 0 56 40">
        <rect x="6" y="13" width="44" height="14" rx="2" className="i-mark" />
        <path d="M 6 30 H 50" className="i-cut" />
        <path d="M 12 20 H 44" className="i-ink" />
      </svg>
    ),
  },
  {
    title: 'Asks people',
    text: 'Sends new posts to the Switchboard.',
    icon: (
      <svg viewBox="0 0 56 40">
        <rect x="4" y="10" width="20" height="20" rx="3" className="i-line" />
        <path d="M 28 20 H 44 M 39 15 L 45 20 L 39 25" className="i-line" />
        <circle cx="50" cy="20" r="3.5" className="i-dot" />
      </svg>
    ),
  },
];

function Card({ title, sub, note, rules, browser = false }: { title: string; sub: string; note?: string; rules: Rule[]; browser?: boolean }) {
  const tx = useT();
  return (
    <section className={`eg-card ${browser ? 'browser' : ''}`}>
      {browser && (
        <div className="eg-chrome" aria-hidden="true">
          <i />
          <i />
          <i />
          <span className="eg-addr">x.com · instagram.com · lemonde.fr</span>
          <span className="eg-tools">
            <Puzzle size={15} strokeWidth={2} />
            {/* the page's guide lands on this spot; until it does, the toolbar shows its own Vigie */}
            <span className="eg-vigie">
              <Vigie mood="curious" size={22} />
              <span className="eg-spot" data-spot="engine" />
            </span>
          </span>
        </div>
      )}
      <header>
        <h4>
          {title}
          {note && <small>{tx(note)}</small>}
        </h4>
        <p>{tx(sub)}</p>
      </header>
      <ul>
        {rules.map((r) => (
          <li key={r.title} className="eg-rule">
            <span className="eg-ico" aria-hidden="true">
              {r.icon}
            </span>
            <span>
              <b>{tx(r.title)}</b>
              {tx(r.text)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* the guard scene, in a 420 × 172 box: fakes march in lockstep and count once; people pass; the link locks */
const FAKES = [
  [0, -18], [14, -18], [28, -18], [-7, -6], [7, -6], [21, -6], [35, -6], [0, 6], [14, 6], [28, 6], [7, 18], [21, 18],
];
const PEOPLE = [
  { from: [20, 22], to: [232, 62] },
  { from: [120, 160], to: [232, 86] },
  { from: [10, 120], to: [232, 110] },
];
const BUBBLE = 'M 32 8 A 22 22 0 1 1 19.8 48.3 L 9 56 L 13.4 43.5 A 22 22 0 0 1 32 8 Z';

function GuardCard() {
  const tx = useT();
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const scroller = el?.closest('.ld-root');
    if (!el || !scroller || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: { trigger: el, scroller, start: 'top 70%', toggleActions: 'restart none none none' } })
        // a fake crowd marches on the gate in lockstep…
        .fromTo('.gd-crowd', { x: -70, opacity: 0 }, { x: 0, opacity: 1, duration: 1.1, ease: 'power1.inOut' })
        .fromTo('.gd-gate', { scaleY: 1 }, { scaleY: 1.08, svgOrigin: '170 86', duration: 0.12, yoyo: true, repeat: 1, ease: 'power1.out' })
        // …and is squeezed into a single vote
        .fromTo('.gd-fake', { x: 0, y: 0, opacity: 1 }, { x: (i: number) => 28 - FAKES[i][0], y: (i: number) => -FAKES[i][1], duration: 0.55, stagger: 0.02, ease: 'power3.in' }, '+=0.1')
        .to('.gd-fake', { opacity: 0, duration: 0.1 }, '>-0.05')
        .fromTo('.gd-one', { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, svgOrigin: '150 86', duration: 0.4, ease: 'back.out(2.6)' }, '<')
        .fromTo('.gd-one-t', { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, '<0.1')
        // three people come from different places and pass the gate
        .fromTo(
          '.gd-person',
          { x: (i: number) => PEOPLE[i].from[0] - PEOPLE[i].to[0], y: (i: number) => PEOPLE[i].from[1] - PEOPLE[i].to[1], opacity: 0 },
          { x: 0, y: 0, opacity: 1, duration: 1, stagger: 0.28 },
          '+=0.2'
        )
        .fromTo('.gd-people-t', { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, '>-0.2')
        .fromTo('.gd-gate', { stroke: '#000091' }, { stroke: '#4B4BD6', duration: 0.15, yoyo: true, repeat: 5 }, '<0.3')
        // the link locks in
        .fromTo('.gd-link', { strokeDasharray: '5 6' }, { strokeDasharray: '1 0', duration: 0.01 }, '>-0.05')
        .fromTo('.gd-link', { stroke: '#BDBDB8' }, { stroke: '#1C1C1C', duration: 0.3 }, '<')
        .fromTo('.gd-ok', { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, svgOrigin: '338 86', duration: 0.45, ease: 'back.out(2.8)' }, '<')
        .fromTo('.gd-ok-t', { opacity: 0, x: -6 }, { opacity: 1, x: 0, duration: 0.3, ease: 'power3.out' }, '<0.15');
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section className="eg-card browser" ref={ref}>
      <div className="eg-chrome" aria-hidden="true">
        <i />
        <i />
        <i />
        <span className="eg-addr">{tx('Vigie guard · checking who votes, not what is true')}</span>
      </div>
      <header>
        <h4>{tx('Vigie guard')}</h4>
        <p>{tx('Keeps fake crowds from voting a rumour onto the map.')}</p>
      </header>
      <svg className="gd" viewBox="0 0 420 172" role="img" aria-label={tx('Fake accounts moving together count as one vote; a link is confirmed only when separate people agree')}>
        {/* the two posts and the link between them */}
        <rect x="270" y="22" width="120" height="34" rx="8" className="gd-post" />
        <path d="M 284 39 H 352" className="gd-soft" />
        <rect x="270" y="116" width="120" height="34" rx="8" className="gd-post" />
        <path d="M 284 133 H 340" className="gd-soft" />
        <path d="M 330 56 V 116" className="gd-link" />
        <g className="gd-ok">
          <circle cx="338" cy="86" r="13" />
          <path d="M 332 86 l 4 4 l 8 -9" />
        </g>
        <text x="356" y="91" className="gd-ok-t">
          {tx('Confirmed')}
        </text>

        {/* the gate, kept by Vigie */}
        <path d="M 170 30 V 150" className="gd-gate" />
        <g transform="translate(154 -4) scale(0.5)">
          <path d={BUBBLE} fill="#000091" />
          <rect x="24" y="24.5" width="5" height="11" rx="2.5" fill="#fff" />
          <rect x="35" y="24.5" width="5" height="11" rx="2.5" fill="#fff" />
        </g>

        {/* the fake crowd, in lockstep */}
        <g className="gd-crowd" transform="translate(110 86)">
          {FAKES.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="5" className="gd-fake" />
          ))}
        </g>
        <circle cx="150" cy="86" r="8" className="gd-one" />
        <text x="150" y="166" textAnchor="middle" className="gd-one-t">
          {tx('200 bots in lockstep = 1 vote')}
        </text>

        {/* real people, from different places */}
        {PEOPLE.map((p, i) => (
          <circle key={i} cx={p.to[0]} cy={p.to[1]} r="6" className="gd-person" />
        ))}
        <text x="300" y="166" textAnchor="middle" className="gd-one-t gd-people-t">
          {tx('3 separate people agree')}
        </text>
      </svg>
      <p className="gd-foot">{tx('And bots that fall for a decoy story lose their voice.')}</p>
    </section>
  );
}

export function EngineDiagram() {
  const tx = useT();
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const scroller = el?.closest('.ld-root');
    if (!el || !scroller || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.from('.eg-rule', {
        opacity: 0,
        y: 14,
        duration: 0.5,
        ease: 'power3.out',
        stagger: 0.07,
        scrollTrigger: { trigger: el, scroller, start: 'top 75%', once: true },
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <div className="eg" ref={ref}>
      <Card browser title={tx('Vigie extension')} note="concept" sub="A browser extension: Vigie sits in your toolbar on X, Instagram and news sites." rules={EXTENSION} />
      <GuardCard />
    </div>
  );
}
