import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Languages } from 'lucide-react';
import { LANG_NAMES, useLang, useT } from '../../i18n/i18n';

/**
 * A post or title in its own language that turns into the reader's language as they reach it
 * (English, or French when `french` is given; a post already in the reader's language stays put).
 * The original and the English share one grid cell (no layout jump); once translated, a small
 * tag with the source language's flag says so. `on` lets the page decide when (a story step);
 * without it, the text translates itself shortly after scrolling into view.
 */
type Lang = 'ru' | 'fr' | 'en';

function Flag({ lang }: { lang: Lang }) {
  return (
    <svg className="tr-flag" viewBox="0 0 18 12" aria-hidden="true">
      {lang === 'en' ? (
        <>
          <rect width="18" height="12" fill="#fff" />
          {[0, 2, 4, 6, 8, 10, 12].map((i) => (
            <rect key={i} y={(i * 12) / 13} width="18" height={12 / 13} fill="#B22234" />
          ))}
          <rect width="8" height="6.5" fill="#3C3B6E" />
        </>
      ) : lang === 'ru' ? (
        <>
          <rect width="18" height="4" fill="#fff" />
          <rect y="4" width="18" height="4" fill="#0039A6" />
          <rect y="8" width="18" height="4" fill="#D52B1E" />
        </>
      ) : (
        <>
          <rect width="6" height="12" fill="#002395" />
          <rect x="6" width="6" height="12" fill="#fff" />
          <rect x="12" width="6" height="12" fill="#ED2939" />
        </>
      )}
    </svg>
  );
}

interface TranslatedProps {
  from: Lang;
  english: ReactNode;
  /** the French rendering, for French readers of a non-French post */
  french?: ReactNode;
  children: ReactNode;
  /** controlled by the page; omit to translate on scroll into view */
  on?: boolean;
  /** wait this long after `on` (e.g. until the card has finished appearing) */
  delay?: number;
  /** 'tag' hangs the badge on the card's top edge; 'inline' puts it under the text */
  badge?: 'tag' | 'inline';
}

export function Translated({ from, english, french, children, on, delay = 250, badge = 'inline' }: TranslatedProps) {
  const { lang } = useLang();
  const t = useT();
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  const [shown, setShown] = useState(false);
  const want = on ?? seen;

  // uncontrolled: the reader meets the original lower down; it translates once scrolled up past the middle
  useEffect(() => {
    if (on !== undefined || seen || !ref.current) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setSeen(true);
        io.disconnect();
      },
      { rootMargin: '0px 0px -50% 0px' }
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [on, seen]);

  useEffect(() => {
    if (!want) return setShown(false);
    const id = window.setTimeout(() => setShown(true), delay);
    return () => window.clearTimeout(id);
  }, [want, delay]);

  if (lang === from) {
    return (
      <span ref={ref} className={`tr ${badge}`}>
        <span lang={from}>{children}</span>
      </span>
    );
  }
  const target = lang === 'fr' && french ? french : english;

  return (
    <span ref={ref} className={`tr ${badge} ${shown ? 'on' : ''}`}>
      <span className="tr-stack">
        <span className="tr-orig" lang={from} aria-hidden={shown}>
          {children}
        </span>
        <span className="tr-en" lang={lang} aria-hidden={!shown}>
          {target}
        </span>
      </span>
      <span className="tr-badge" aria-hidden={!shown}>
        <Languages size={13} strokeWidth={2.25} aria-hidden="true" />
        {t('Translated from {lang}', { lang: LANG_NAMES[from][lang] })}
        <Flag lang={from} />
      </span>
    </span>
  );
}
