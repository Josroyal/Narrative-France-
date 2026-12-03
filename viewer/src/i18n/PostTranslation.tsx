import { useState } from 'react';
import { Languages } from 'lucide-react';
import { LANG_NAMES, useLang, usePostText, useT } from './i18n';
import './i18n.css';

/** Small drawn flags for the languages the stories come in. */
export function Flag({ lang }: { lang: string }) {
  const s = { className: 'tl-flag', viewBox: '0 0 18 12', 'aria-hidden': true } as const;
  switch (lang) {
    case 'fr':
      return (
        <svg {...s}>
          <rect width="6" height="12" fill="#002395" />
          <rect x="6" width="6" height="12" fill="#fff" />
          <rect x="12" width="6" height="12" fill="#ED2939" />
        </svg>
      );
    case 'ru':
      return (
        <svg {...s}>
          <rect width="18" height="4" fill="#fff" />
          <rect y="4" width="18" height="4" fill="#0039A6" />
          <rect y="8" width="18" height="4" fill="#D52B1E" />
        </svg>
      );
    case 'uk':
      return (
        <svg {...s}>
          <rect width="18" height="6" fill="#0057B7" />
          <rect y="6" width="18" height="6" fill="#FFD700" />
        </svg>
      );
    case 'de':
      return (
        <svg {...s}>
          <rect width="18" height="4" fill="#000" />
          <rect y="4" width="18" height="4" fill="#DD0000" />
          <rect y="8" width="18" height="4" fill="#FFCE00" />
        </svg>
      );
    case 'it':
      return (
        <svg {...s}>
          <rect width="6" height="12" fill="#009246" />
          <rect x="6" width="6" height="12" fill="#fff" />
          <rect x="12" width="6" height="12" fill="#CE2B37" />
        </svg>
      );
    case 'es':
      return (
        <svg {...s}>
          <rect width="18" height="12" fill="#AA151B" />
          <rect y="3" width="18" height="6" fill="#F1BF00" />
        </svg>
      );
    case 'pt':
      return (
        <svg {...s}>
          <rect width="18" height="12" fill="#DA291C" />
          <rect width="7" height="12" fill="#046A38" />
          <circle cx="7" cy="6" r="2.4" fill="#FFE900" />
        </svg>
      );
    case 'sv':
      return (
        <svg {...s}>
          <rect width="18" height="12" fill="#006AA7" />
          <path d="M5 0h2.5v12H5zM0 4.75h18v2.5H0z" fill="#FECC02" />
        </svg>
      );
    case 'ro':
      return (
        <svg {...s}>
          <rect width="6" height="12" fill="#002B7F" />
          <rect x="6" width="6" height="12" fill="#FCD116" />
          <rect x="12" width="6" height="12" fill="#CE1126" />
        </svg>
      );
    case 'pl':
      return (
        <svg {...s}>
          <rect width="18" height="6" fill="#fff" />
          <rect y="6" width="18" height="6" fill="#DC143C" />
        </svg>
      );
    case 'en':
      return (
        <svg {...s}>
          <rect width="18" height="12" fill="#012169" />
          <path d="M0 0 18 12M18 0 0 12" stroke="#fff" strokeWidth="2.4" />
          <path d="M0 0 18 12M18 0 0 12" stroke="#C8102E" strokeWidth="1" />
          <path d="M9 0v12M0 6h18" stroke="#fff" strokeWidth="3.6" />
          <path d="M9 0v12M0 6h18" stroke="#C8102E" strokeWidth="2" />
        </svg>
      );
    default:
      return null;
  }
}

/** "Translated from French 🇫🇷": shown wherever a post appears in the reader's language. */
export function TranslatedTag({ from, compact = false }: { from: string; compact?: boolean }) {
  const t = useT();
  const { lang } = useLang();
  const name = LANG_NAMES[from]?.[lang] ?? from.toUpperCase();
  return (
    <span className={`tl-tag ${compact ? 'compact' : ''}`} title={t('Translated from {lang}', { lang: name })}>
      <Languages size={compact ? 11 : 12} strokeWidth={2.4} aria-hidden="true" />
      {!compact && t('Translated from {lang}', { lang: name })}
      <Flag lang={from} />
    </span>
  );
}

/**
 * A post's text in the reader's language. On cards it carries the small translated tag; in an
 * opened post (`toggle`) it also offers the original, and back.
 */
export function PostBody({ text, className, toggle = false, compactTag = false, max }: { text: string; className?: string; toggle?: boolean; compactTag?: boolean; max?: number }) {
  const t = useT();
  const p = usePostText(text);
  const [orig, setOrig] = useState(false);
  const showOriginal = toggle && orig;
  return (
    <>
      <span className={className} lang={p.from && !showOriginal ? undefined : p.from ?? undefined}>
        {cut(showOriginal ? p.original : p.shown, max)}
      </span>
      {p.from && (
        <span className="tl-row">
          <TranslatedTag from={p.from} compact={compactTag} />
          {toggle && (
            <button
              type="button"
              className="tl-orig"
              onClick={(e) => {
                e.stopPropagation();
                setOrig((v) => !v);
              }}
            >
              {showOriginal ? t('See translation') : t('See original')}
            </button>
          )}
        </span>
      )}
    </>
  );
}

const cut = (s: string, max?: number) => (max && s.length > max ? `${s.slice(0, max)}…` : s);

/** A story title in the reader's language (no tag: titles are labels, not quotes). */
export function Title({ text }: { text: string }) {
  const p = usePostText(text);
  return <>{p.shown}</>;
}
