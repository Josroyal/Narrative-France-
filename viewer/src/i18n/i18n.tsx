import { createContext, useCallback, useContext, useEffect, useMemo, useState, type Context, type ReactNode } from 'react';
import { assetUrl } from '../assetUrl';
import { FR } from './fr';

/**
 * Language for the whole platform: English or French.
 *
 * Interface text is written in English in the components and looked up in `fr.ts` with `t()`;
 * a string missing from the dictionary simply stays in English. `{name}` placeholders are filled
 * from `vars`.
 *
 * Posts and story titles are translated ahead of time by `scripts/translate_posts.py` (DeepL) into
 * `public/i18n/posts.json`, keyed by the original text. `usePostText()` returns the text in the
 * reader's language, with the language it came from, and the original for "See original". If the
 * file is missing (no key yet), posts show as written.
 */
export type Lang = 'en' | 'fr';

type Ctx = { lang: Lang; setLang: (l: Lang) => void };

/**
 * One language state for the whole page. During development a hot reload can load this module
 * twice (two `?t=` versions); both copies must share the context and the current language, or the
 * switch talks to a provider nobody listens to.
 */
const shared: { lang: Lang; ctx: Context<Ctx> } = ((globalThis as { __lang?: { lang: Lang; ctx: Context<Ctx> } }).__lang ??= {
  lang: localStorage.getItem('lang') === 'fr' ? 'fr' : 'en',
  ctx: createContext<Ctx>({ lang: 'en', setLang: () => {} }),
});
const LangCtx = shared.ctx;

/** The current language for plain formatters (dates, durations) outside React; set by LangProvider. */
export const currentLang = () => shared.lang;

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem('lang') === 'fr' ? 'fr' : 'en'));
  const setLang = useCallback((l: Lang) => {
    shared.lang = l;
    localStorage.setItem('lang', l);
    setLangState(l);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);

export type T = (en: string, vars?: Record<string, string | number>) => string;

export function translate(lang: Lang, en: string, vars?: Record<string, string | number>): string {
  const s = lang === 'fr' ? FR[en] ?? en : en;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`)) : s;
}

/** `t('Open the map')` → "Ouvrir la carte" in French. */
export function useT(): T {
  const { lang } = useLang();
  return useCallback((en: string, vars?: Record<string, string | number>) => translate(lang, en, vars), [lang]);
}

/* ── posts and titles ─────────────────────────────────────────── */

type PostEntry = { src: string; en: string; fr: string };
type PostDict = Record<string, PostEntry>;

let postsLoad: Promise<PostDict> | null = null;
let postsReady: PostDict | null = null;
function loadPosts(): Promise<PostDict> {
  if (!postsLoad) {
    postsLoad = fetch(assetUrl('/i18n/posts.json'))
      .then((r) => (r.ok ? (r.json() as Promise<PostDict>) : {}))
      .catch(() => ({}))
      .then((d) => (postsReady = d));
  }
  return postsLoad;
}

/** The key the translation script uses: the text with its whitespace collapsed. */
export const postKey = (text: string) => text.replace(/\s+/g, ' ').trim();

export type PostText = {
  /** what to show in the reader's language */
  shown: string;
  original: string;
  /** source language code (fr, ru, en…) when `shown` is a translation, else null */
  from: string | null;
};

export function usePostText(text: string | null | undefined): PostText {
  const { lang } = useLang();
  const [dict, setDict] = useState<PostDict | null>(postsReady);
  useEffect(() => {
    if (!dict) loadPosts().then(setDict);
  }, [dict]);
  const original = text ?? '';
  const e = dict?.[postKey(original)];
  if (!e || !original || !e.src || e.src === lang) return { shown: original, original, from: null };
  const shown = lang === 'fr' ? e.fr : e.en;
  return shown ? { shown, original, from: e.src } : { shown: original, original, from: null };
}

/** Translate many posts at once (lists, map cards): same result as usePostText, per text. */
export function usePostTranslator(): (text: string) => PostText {
  const { lang } = useLang();
  const [dict, setDict] = useState<PostDict | null>(postsReady);
  useEffect(() => {
    if (!dict) loadPosts().then(setDict);
  }, [dict]);
  return useCallback(
    (original: string) => {
      const e = dict?.[postKey(original)];
      const shown = e && e.src && e.src !== lang ? (lang === 'fr' ? e.fr : e.en) : '';
      return shown ? { shown, original, from: e!.src } : { shown: original, original, from: null };
    },
    [dict, lang]
  );
}

/** For lists of titles outside React render paths (e.g. <option> text). */
export function useTitleTranslator(): (title: string) => string {
  const tr = usePostTranslator();
  return useCallback((title: string) => tr(title).shown, [tr]);
}

/** language names as they read after "Translated from" (French carries its article: du / de l’) */
export const LANG_NAMES: Record<string, { en: string; fr: string }> = {
  fr: { en: 'French', fr: 'du français' },
  en: { en: 'English', fr: 'de l’anglais' },
  ru: { en: 'Russian', fr: 'du russe' },
  uk: { en: 'Ukrainian', fr: 'de l’ukrainien' },
  de: { en: 'German', fr: 'de l’allemand' },
  es: { en: 'Spanish', fr: 'de l’espagnol' },
  it: { en: 'Italian', fr: 'de l’italien' },
  ar: { en: 'Arabic', fr: 'de l’arabe' },
  pt: { en: 'Portuguese', fr: 'du portugais' },
  sv: { en: 'Swedish', fr: 'du suédois' },
  ro: { en: 'Romanian', fr: 'du roumain' },
  pl: { en: 'Polish', fr: 'du polonais' },
  zh: { en: 'Chinese', fr: 'du chinois' },
};
