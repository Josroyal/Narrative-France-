import { useT } from '../../i18n/i18n';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Puzzle } from 'lucide-react';
import { Vigie } from '../mascot/Vigie';

gsap.registerPlugin(ScrollTrigger);

/**
 * Narro extension, as one card with three rules, each rule a small drawing and one sentence. The
 * card is drawn as a browser window with Narro in its toolbar, so it reads as an extension.
 * The rows rise in once when the card comes into view.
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
    text: 'Sends new posts to the link vote.',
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
      <Card browser title={tx('Narro extension')} note="concept" sub="A browser extension: Narro sits in your toolbar on X, Instagram and news sites." rules={EXTENSION} />
    </div>
  );
}
