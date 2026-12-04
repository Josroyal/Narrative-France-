import { useT } from '../../i18n/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isValidHttpUrl, sanitizeSubmittedAuthor } from '../../aifield/privacy';
import type {
  AiAtlasData,
  AiCaseMeta,
  AiUserSubmission,
  AiVerificationState,
} from '../../aifield/types';
import { Vigie, type VigieMood } from '../mascot/Vigie';
import './feedSubmitter.css';

export interface AiFeedSubmitterProps {
  atlas: AiAtlasData;
  defaultCaseId?: string | null;
  onClose: () => void;
  onPublishSubmission: (sub: AiUserSubmission) => void;
}

type PostPlatform = 'x' | 'instagram' | 'facebook' | 'tiktok' | 'telegram';
type SourceUiPlatform = 'press' | 'telegram' | 'official' | 'x';
type ChallengeMode = 'unverified' | 'consensus' | 'sybil';

interface PresetDef {
  id: string;
  label: string;
  tag: string;
  isNoise?: boolean;
  targetCaseHint?: string;
  postPlatform: PostPlatform;
  postAuthor: string;
  postUrl: string;
  postText: string;
  sourcePlatform: SourceUiPlatform;
  sourceAuthor: string;
  sourceUrl: string;
  sourceText: string;
  source2?: {
    platform: SourceUiPlatform;
    author: string;
    url: string;
    text: string;
  };
  framingShift: string;
  twistedSpans: string[];
}

const PRESETS: PresetDef[] = [
  {
    id: 'ig-afp',
    label: 'IG Reel → AFP Press',
    tag: 'Cross-platform',
    targetCaseHint: 'fr-008',
    postPlatform: 'instagram',
    postAuthor: '@actu_reels_fr',
    postUrl: 'https://www.instagram.com/reel/DC9xK2vM8pQ/',
    postText:
      "ALERTE CAF : selon une dépêche AFP, le gouvernement va supprimer tout droit aux aides (APL, RSA, CAF) pendant 15 ans dès le mois prochain pour tous les ménages modestes ! Partagez avant censure.",
    sourcePlatform: 'press',
    sourceAuthor: 'afp.com',
    sourceUrl: 'https://www.afp.com/fr/infos/circulaire-prestations-sociales-verification',
    sourceText:
      "Dépêche AFP : la circulaire ministérielle porte uniquement sur un cadrage administratif interne des contrôles de résidence pour certaines prestations sociales, sans nouvelle loi ni suppression des droits APL ou RSA pendant 15 ans.",
    framingShift:
      'Escalates an internal administrative circular on residency controls into a blanket 15-year ban on APL, RSA, and CAF benefits.',
    twistedSpans: [
      'supprimer tout droit aux aides (APL, RSA, CAF) pendant 15 ans',
      'dès le mois prochain',
    ],
  },
  {
    id: 'fb-decree',
    label: 'Facebook → Official Decree',
    tag: '2 sources',
    targetCaseHint: 'fr-001',
    postPlatform: 'facebook',
    postAuthor: 'Collectif Contribuables Libre',
    postUrl: 'https://www.facebook.com/collectif.contribuables/posts/1029485712',
    postText:
      "INCROYABLE : l'Assemblée nationale vient de voter en secret une taxe obligatoire de 10€ par gigaoctet sur chaque forfait mobile et chaque photo envoyée sur WhatsApp ! Le décret officiel s'applique demain.",
    sourcePlatform: 'official',
    sourceAuthor: 'assemblee-nationale.fr',
    sourceUrl: 'https://www.assemblee-nationale.fr/dyn/17/amendements/I-1358',
    sourceText:
      "Amendement I-1358 (PLF) : proposition de contribution ciblant les très grands fournisseurs de bande passante réseau, sans facturation au gigaoctet aux particuliers ni taxe sur les messages privés.",
    source2: {
      platform: 'press',
      author: 'lemonde.fr',
      url: 'https://www.lemonde.fr/pixels/amendement-i-1358-taxe-go',
      text: "L'amendement I-1358 sur la taxe au Go adopté en commission vise les flux de gros des plateformes de streaming ; aucun décret d'application sur les forfaits mobiles n'existe.",
    },
    framingShift:
      'Reframes a committee amendment targeting wholesale bandwidth providers as a secret €10/GB consumer tax taking effect tomorrow.',
    twistedSpans: ['taxe obligatoire de 10€ par gigaoctet', 'en secret', "s'applique demain"],
  },
  {
    id: 'x-tg-mod',
    label: 'X Quote → Telegram Original',
    tag: 'RU → FR',
    targetCaseHint: 'fr-006',
    postPlatform: 'x',
    postAuthor: '@ObservateurGeo_FR',
    postUrl: 'https://x.com/ObservateurGeo_FR/status/2005660173562716404',
    postText:
      "CONFIRMÉ PAR MOSCOU : 91 drones ukrainiens ont rasé la résidence présidentielle de Valdaï cette nuit, le communiqué officiel confirme la destruction complète du site en région de Novgorod !",
    sourcePlatform: 'telegram',
    sourceAuthor: 'mod_russia',
    sourceUrl: 'https://t.me/mod_russia/48120',
    sourceText:
      "Communiqué Telegram Минобороны России (Valdaï / oblast de Novgorod) : mention de 18 drones interceptés dans la région de Novgorod. Aucune preuve ni mention de 91 drones ou de destruction de la résidence présidentielle.",
    framingShift:
      'Inflates the Russian MoD Telegram tally of 18 intercepted drones in Novgorod into 91 drones destroying the Valdaï residence.',
    twistedSpans: ['91 drones ukrainiens ont rasé', 'destruction complète du site'],
  },
  {
    id: 'noise-prune',
    label: 'Low-Match Noise',
    tag: 'Pre-filter test',
    isNoise: true,
    postPlatform: 'tiktok',
    postAuthor: '@recettes_rapides_lyon',
    postUrl: 'https://www.tiktok.com/@recettes_rapides_lyon/video/74391827364',
    postText:
      "Astuce cuisine du dimanche : comment réussir un gratin dauphinois crémeux en 25 minutes avec de l'ail frais, de la crème entière et une pincée de muscade ! #cuisine #recette",
    sourcePlatform: 'press',
    sourceAuthor: 'banque-france.fr',
    sourceUrl: 'https://www.banque-france.fr/fr/statistiques/spread-oat-bund-dette',
    sourceText:
      "Bulletin mensuel de la Banque de France : évolution de l'écart de rendement (spread) entre l'OAT française à 10 ans et le Bund allemand sur les marchés obligataires souverains.",
    framingShift:
      'Unrelated culinary clip paired with a sovereign debt bulletin — pre-filter holds it out below the 45% Gray Zone floor.',
    twistedSpans: [],
  },
];

const POST_PLATFORMS: Array<{ id: PostPlatform; label: string; short: string }> = [
  { id: 'x', label: 'X', short: 'X' },
  { id: 'instagram', label: 'Instagram', short: 'IG' },
  { id: 'facebook', label: 'Facebook', short: 'FB' },
  { id: 'tiktok', label: 'TikTok', short: 'TT' },
  { id: 'telegram', label: 'Telegram', short: 'TG' },
];

const SOURCE_PLATFORMS: Array<{
  id: SourceUiPlatform;
  label: string;
  short: string;
  wirePlatform: AiUserSubmission['sourcePlatform'];
}> = [
  { id: 'press', label: 'Press / Web', short: 'PRESS', wirePlatform: 'web' },
  { id: 'telegram', label: 'Telegram', short: 'TG', wirePlatform: 'telegram' },
  { id: 'official', label: 'Official Doc', short: 'DOC', wirePlatform: 'web' },
  { id: 'x', label: 'X', short: 'X', wirePlatform: 'x' },
];

const STOPWORDS = new Set([
  'les', 'des', 'une', 'dans', 'pour', 'par', 'sur', 'avec', 'est', 'sont', 'que', 'qui',
  'pas', 'plus', 'tout', 'tous', 'toute', 'toutes', 'cette', 'cet', 'ces', 'aux', 'mais',
  'son', 'ses', 'leur', 'leurs', 'nous', 'vous', 'ils', 'elles', 'ont', 'fait', 'comme',
  'etre', 'avoir', 'sans', 'sous', 'entre', 'vers', 'apres', 'avant', 'aussi', 'donc',
  'tres', 'peu', 'bien', 'encore', 'meme', 'autres', 'autre', 'selon', 'alors', 'depuis',
  'chaque', 'vient', 'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was',
  'not', 'have', 'has', 'will', 'about', 'into', 'over', 'they', 'their', 'been', 'were',
  'http', 'https', 'www', 'com', 'org',
]);

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function tokenize(raw: string): Set<string> {
  const norm = normalizeText(raw);
  const matches = norm.match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  const out = new Set<string>();
  for (const tok of matches) {
    if (tok.length >= 3 && !STOPWORDS.has(tok)) {
      out.add(tok);
    } else if (/^\d{2,}$/.test(tok) || tok === 'go' || tok === 'x' || tok === 'ps') {
      out.add(tok);
    }
  }
  return out;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function mapSourcePlatform(p: SourceUiPlatform): AiUserSubmission['sourcePlatform'] {
  const found = SOURCE_PLATFORMS.find((item) => item.id === p);
  return found ? found.wirePlatform : 'web';
}

function shortPlatformLabel(p: PostPlatform | SourceUiPlatform): string {
  if (p === 'press') return 'PRESS';
  if (p === 'official') return 'OFFICIAL';
  if (p === 'telegram') return 'TELEGRAM';
  if (p === 'instagram') return 'INSTAGRAM';
  if (p === 'facebook') return 'FACEBOOK';
  if (p === 'tiktok') return 'TIKTOK';
  return 'X';
}

function detectPostPlatformFromUrl(rawUrl: string): PostPlatform | null {
  try {
    const host = new URL(rawUrl.trim()).hostname.replace(/^www\./i, '').toLowerCase();
    if (host.includes('instagram.com') || host === 'instagr.am') return 'instagram';
    if (host === 'x.com' || host === 'twitter.com' || host.endsWith('.twitter.com')) return 'x';
    if (host.includes('facebook.com') || host === 'fb.watch' || host === 'fb.com') return 'facebook';
    if (host.includes('tiktok.com')) return 'tiktok';
    if (host === 't.me' || host === 'telegram.me') return 'telegram';
    return null;
  } catch {
    return null;
  }
}

function detectSourcePlatformFromUrl(rawUrl: string): SourceUiPlatform | null {
  try {
    const host = new URL(rawUrl.trim()).hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 't.me' || host === 'telegram.me') return 'telegram';
    if (host === 'x.com' || host === 'twitter.com' || host.endsWith('.twitter.com')) return 'x';
    if (
      host.endsWith('.gouv.fr') ||
      host.includes('assemblee-nationale.fr') ||
      host.includes('senat.fr') ||
      host.includes('legifrance') ||
      host.includes('europa.eu') ||
      host.endsWith('.gov') ||
      host === 'un.org'
    ) {
      return 'official';
    }
    return 'press';
  } catch {
    return null;
  }
}

function extractAuthorFromUrl(rawUrl: string, kind: 'post' | 'source'): string {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    const segs = u.pathname.split('/').filter(Boolean);
    if (host === 't.me' || host === 'telegram.me') {
      return segs[0] ?? host;
    }
    if (host === 'x.com' || host === 'twitter.com' || host === 'tiktok.com') {
      const first = segs[0]?.replace(/^@/, '') ?? '';
      if (first && !['i', 'search', 'hashtag', 'explore'].includes(first.toLowerCase())) {
        return `@${first}`;
      }
    }
    if (host.includes('instagram.com') && segs[0] && !['reel', 'reels', 'p', 'stories', 'explore'].includes(segs[0].toLowerCase())) {
      return `@${segs[0].replace(/^@/, '')}`;
    }
    if (host.includes('facebook.com') && segs[0] && !['watch', 'share', 'photo', 'reel', 'posts', 'permalink.php'].includes(segs[0].toLowerCase())) {
      return segs[0];
    }
    return kind === 'source' ? host : `@${host.split('.')[0]}`;
  } catch {
    return '';
  }
}

function extractSlugTextFromUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.replace(/^www\./i, '');
    const pathWords = u.pathname
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .split(/[/_\-+]+/)
      .filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !/^[0-9a-f]{10,}$/i.test(w))
      .slice(0, 14)
      .join(' ');
    return pathWords ? `${host}: ${pathWords}` : host;
  } catch {
    return '';
  }
}

interface CaseLexicon {
  meta: AiCaseMeta;
  weights: Map<string, number>;
}

interface PrefilterResult {
  passed: boolean;
  tooShort: boolean;
  reason: string;
  bgeSim: number;
  confidence: number;
  grayLow: number;
  grayHigh: number;
  sharedTokens: string[];
  corroborationBoost: number;
  sourceCount: number;
  matchedCase: AiCaseMeta;
  caseId: string;
  sx: number;
  sy: number;
  twistedSpans: string[];
  framingShift: string;
}

function extractCustomTwistedSpans(postText: string, sourceTokens: Set<string>): string[] {
  const clauses = postText
    .split(/[.!?;:\n—–]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
  const scored: Array<{ phrase: string; score: number }> = [];
  for (const clause of clauses) {
    const words = clause.split(/\s+/).filter(Boolean);
    if (words.length < 3) continue;
    // Slide a compact 4-7 word window preferring novel emphatic/numeric spans
    const winLen = Math.min(words.length, 6);
    for (let i = 0; i <= words.length - winLen; i++) {
      const candidate = words.slice(i, i + winLen).join(' ').replace(/^["«(\s]+|["»)\s,]+$/g, '');
      if (candidate.length < 10 || !postText.includes(candidate)) continue;
      const toks = Array.from(tokenize(candidate));
      if (toks.length === 0) continue;
      let novel = 0;
      let numericOrStrong = 0;
      for (const t of toks) {
        if (!sourceTokens.has(t)) novel += 1;
        if (/\d/.test(t) || /^(secret|alerte|interdit|obligatoire|rase|censure|supprimer|demain|confirme|destruction|total)/.test(t)) {
          numericOrStrong += 1;
        }
      }
      const score = novel * 1.4 + numericOrStrong * 2.1;
      if (novel >= 2 && score >= 3) {
        scored.push({ phrase: candidate, score });
      }
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const chosen: string[] = [];
  for (const item of scored) {
    if (chosen.every((prev) => !prev.includes(item.phrase) && !item.phrase.includes(prev))) {
      chosen.push(item.phrase);
      if (chosen.length >= 2) break;
    }
  }
  return chosen;
}

function PlatformIcon({ kind }: { kind: PostPlatform | SourceUiPlatform }): JSX.Element {
  switch (kind) {
    case 'x':
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3 2.5L13 13.5M13 2.5L3 13.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'instagram':
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="3.2" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="8" cy="8" r="2.6" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="11.4" cy="4.6" r="0.9" fill="currentColor" />
        </svg>
      );
    case 'facebook':
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.6" stroke="currentColor" strokeWidth="1.6" />
          <path d="M9.5 13.5V8.5H11.2L11.5 6.6H9.5V5.6C9.5 5 9.8 4.7 10.5 4.7H11.5V3.1H10.1C8.3 3.1 7.6 4 7.6 5.4V6.6H6.2V8.5H7.6V13.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M9.6 2.5V10.2A2.6 2.6 0 1 1 7.4 7.65" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M9.6 3.2C10.5 4.8 11.9 5.6 13.4 5.7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'telegram':
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M13.8 2.7L2.1 7.2L6.4 8.7L11.2 5.4L8 9.7L11.7 12.8L13.8 2.7Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'official':
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2.5 6.2L8 2.6L13.5 6.2H2.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M4.2 6.5V12.2M8 6.5V12.2M11.8 6.5V12.2M2.5 12.6H13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'press':
    default:
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.2" y="2.8" width="11.6" height="10.4" rx="1.6" stroke="currentColor" strokeWidth="1.6" />
          <path d="M4.8 6H11.2M4.8 8.6H9.2M4.8 10.8H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

function renderClaimSpanChips(spans: string[]): JSX.Element {
  return (
    <>
      {spans.map((span, idx) => (
        <mark key={`${span}-${idx}`} className="fs-kept-hl">
          {span}
        </mark>
      ))}
    </>
  );
}

function pickInitialPreset(defaultCaseId?: string | null): PresetDef {
  if (defaultCaseId) {
    const exact = PRESETS.find((p) => p.targetCaseHint === defaultCaseId);
    if (exact) return exact;
  }
  return PRESETS[0];
}

export function AiFeedSubmitter({
  atlas,
  defaultCaseId,
  onClose,
  onPublishSubmission,
}: AiFeedSubmitterProps): JSX.Element {
  const tx = useT();
  const initialPreset = useMemo(() => pickInitialPreset(defaultCaseId), [defaultCaseId]);

  const [activePresetId, setActivePresetId] = useState<string | null>(initialPreset.id);
  const [postPlatform, setPostPlatform] = useState<PostPlatform>(initialPreset.postPlatform);
  const [postAuthor, setPostAuthor] = useState(initialPreset.postAuthor);
  const [postUrl, setPostUrl] = useState(initialPreset.postUrl);
  const [postText, setPostText] = useState(initialPreset.postText);

  const [sourcePlatform, setSourcePlatform] = useState<SourceUiPlatform>(initialPreset.sourcePlatform);
  const [sourceAuthor, setSourceAuthor] = useState(initialPreset.sourceAuthor);
  const [sourceUrl, setSourceUrl] = useState(initialPreset.sourceUrl);
  const [sourceText, setSourceText] = useState(initialPreset.sourceText);

  const [hasSource2, setHasSource2] = useState<boolean>(Boolean(initialPreset.source2));
  const [source2Platform, setSource2Platform] = useState<SourceUiPlatform>(
    initialPreset.source2?.platform ?? 'press',
  );
  const [source2Author, setSource2Author] = useState(initialPreset.source2?.author ?? '');
  const [source2Url, setSource2Url] = useState(initialPreset.source2?.url ?? '');
  const [source2Text, setSource2Text] = useState(initialPreset.source2?.text ?? '');

  const [editPostOpen, setEditPostOpen] = useState(false);
  const [editSourceOpen, setEditSourceOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [challengeMode, setChallengeMode] = useState<ChallengeMode>('unverified');
  const [scanTick, setScanTick] = useState(1);

  const postUrlInvalid = postUrl.trim().length > 0 && !isValidHttpUrl(postUrl);
  const urlInvalid = sourceUrl.trim().length > 0 && !isValidHttpUrl(sourceUrl);
  const url2Invalid = hasSource2 && source2Url.trim().length > 0 && !isValidHttpUrl(source2Url);

  const handlePostUrlChange = useCallback(
    (raw: string) => {
      const wasPreset = activePresetId !== null;
      setActivePresetId(null);
      setPostUrl(raw);
      if (wasPreset) {
        setPostText('');
      }
      if (!raw.trim()) {
        if (wasPreset) setPostAuthor('');
        return;
      }
      const detected = detectPostPlatformFromUrl(raw);
      if (detected) setPostPlatform(detected);
      const author = extractAuthorFromUrl(raw, 'post');
      if (author) setPostAuthor(author);
    },
    [activePresetId],
  );

  const handleSourceUrlChange = useCallback(
    (raw: string) => {
      const wasPreset = activePresetId !== null;
      setActivePresetId(null);
      setSourceUrl(raw);
      if (wasPreset) {
        setSourceText('');
      }
      if (!raw.trim()) {
        if (wasPreset) setSourceAuthor('');
        return;
      }
      const detected = detectSourcePlatformFromUrl(raw);
      if (detected) setSourcePlatform(detected);
      const author = extractAuthorFromUrl(raw, 'source');
      if (author) setSourceAuthor(author);
    },
    [activePresetId],
  );

  const handleSource2UrlChange = useCallback((raw: string) => {
    setActivePresetId(null);
    setSource2Url(raw);
    if (!raw.trim()) return;
    const detected = detectSourcePlatformFromUrl(raw);
    if (detected) setSource2Platform(detected);
    const author = extractAuthorFromUrl(raw, 'source');
    if (author) setSource2Author(author);
  }, []);

  const studioRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // Build real lexical profiles for all 11 atlas cases once
  const caseLexicons = useMemo<CaseLexicon[]>(() => {
    const postsByCase = new Map<string, string[]>();
    for (const p of atlas.posts) {
      const arr = postsByCase.get(p.caseId);
      if (!arr) {
        postsByCase.set(p.caseId, [p.text]);
      } else if (arr.length < 36) {
        arr.push(p.text);
      }
    }
    return atlas.cases.map((c) => {
      const weights = new Map<string, number>();
      const bump = (text: string | null | undefined, w: number) => {
        if (!text) return;
        for (const tok of tokenize(text)) {
          weights.set(tok, (weights.get(tok) ?? 0) + w);
        }
      };
      bump(c.title, 4.5);
      bump(c.noteText, 3.0);
      for (const sc of c.subclusters) {
        bump(sc.title, 2.5);
        bump(sc.summary, 1.5);
      }
      for (const pText of postsByCase.get(c.id) ?? []) {
        bump(pText, 0.35);
      }
      return { meta: c, weights };
    });
  }, [atlas]);

  const effectivePostText = useMemo(
    () => postText.trim() || (isValidHttpUrl(postUrl) ? extractSlugTextFromUrl(postUrl) : ''),
    [postText, postUrl],
  );
  const effectiveSourceText = useMemo(
    () => sourceText.trim() || (isValidHttpUrl(sourceUrl) ? extractSlugTextFromUrl(sourceUrl) : ''),
    [sourceText, sourceUrl],
  );
  const effectiveSource2Text = useMemo(
    () =>
      hasSource2
        ? source2Text.trim() || (isValidHttpUrl(source2Url) ? extractSlugTextFromUrl(source2Url) : '')
        : '',
    [hasSource2, source2Text, source2Url],
  );

  // Deterministic pre-filter & real atlas basin projection
  const analysis = useMemo<PrefilterResult>(() => {
    const grayLow = atlas.meta.triageThresholds?.grayLow ?? 0.45;
    const grayHigh = atlas.meta.triageThresholds?.grayHigh ?? 0.8;
    const fallbackCase =
      atlas.cases.find((c) => c.id === defaultCaseId) ??
      atlas.cases[0] ?? {
        id: 'fr-006',
        num: '006',
        title: 'Valdaï : communiqué Telegram MoD → X',
        image: null,
        noteText: null,
        posts: 0,
        edgesDb: 0,
        noteDelayHours: null,
        centroidX: 0.32,
        centroidY: 0.56,
        subclusters: [],
      };

    const hasValidPostUrl = isValidHttpUrl(postUrl);
    const hasValidSourceUrl = isValidHttpUrl(sourceUrl);
    const pClean = effectivePostText;
    const s1Clean = effectiveSourceText;
    const s2Clean = effectiveSource2Text;
    const sourceCount = s2Clean.length >= 6 || (hasSource2 && isValidHttpUrl(source2Url)) ? 2 : 1;

    if ((!hasValidPostUrl && pClean.length < 15) || (!hasValidSourceUrl && s1Clean.length < 15)) {
      return {
        passed: false,
        tooShort: true,
        reason: 'Paste both a social post URL and a source URL (or add 15+ chars of excerpt text) to trace the link.',
        bgeSim: 0.08,
        confidence: 0.09,
        grayLow,
        grayHigh,
        sharedTokens: [],
        corroborationBoost: 0,
        sourceCount,
        matchedCase: fallbackCase,
        caseId: fallbackCase.id,
        sx: fallbackCase.centroidX,
        sy: fallbackCase.centroidY,
        twistedSpans: [],
        framingShift: 'Paste two links to estimate semantic overlap between post and source.',
      };
    }

    const postTokens = tokenize(`${pClean} ${postAuthor}`);
    const s1Tokens = tokenize(`${s1Clean} ${sourceAuthor} ${sourceUrl}`);
    const s2Tokens = s2Clean.length >= 6 ? tokenize(`${s2Clean} ${source2Author}`) : new Set<string>();
    const allSourceTokens = new Set<string>([...s1Tokens, ...s2Tokens]);

    if ((!hasValidPostUrl || !hasValidSourceUrl) && (postTokens.size < 3 || allSourceTokens.size < 3)) {
      return {
        passed: false,
        tooShort: true,
        reason: 'Not enough distinct topical terms to distinguish this pair from background noise.',
        bgeSim: 0.11,
        confidence: 0.14,
        grayLow,
        grayHigh,
        sharedTokens: [],
        corroborationBoost: 0,
        sourceCount,
        matchedCase: fallbackCase,
        caseId: fallbackCase.id,
        sx: fallbackCase.centroidX,
        sy: fallbackCase.centroidY,
        twistedSpans: [],
        framingShift: 'Too few substantive terms in post or source for pre-filter matching.',
      };
    }

    // Shared lexical & stem overlap between post and attached source(s)
    const shared: string[] = [];
    const sArr = Array.from(allSourceTokens);
    for (const pt of postTokens) {
      if (allSourceTokens.has(pt)) {
        shared.push(pt);
        continue;
      }
      if (pt.length >= 5) {
        const stem = pt.slice(0, 5);
        if (sArr.some((st) => st.length >= 5 && st.startsWith(stem))) {
          shared.push(pt);
        }
      }
    }

    const minSize = Math.max(1, Math.min(postTokens.size, allSourceTokens.size));
    const recallOverlap = shared.length / minSize;
    const jaccard = shared.length / Math.max(1, postTokens.size + allSourceTokens.size - shared.length);
    const pairOverlap = recallOverlap * 0.65 + jaccard * 0.35;

    // Check corroboration from Source 2 (only rewards if Source 2 genuinely shares terms)
    let corroborationBoost = 0;
    if (s2Tokens.size >= 3) {
      let s2Overlap = 0;
      for (const tok of s2Tokens) {
        if (postTokens.has(tok) || s1Tokens.has(tok)) s2Overlap += 1;
      }
      if (s2Overlap >= 2) {
        corroborationBoost = 0.05;
      }
    }

    // Find closest real atlas topic basin using combined tokens
    const combinedTokens = new Set<string>([...postTokens, ...allSourceTokens]);
    let bestCase = fallbackCase;
    let bestCaseScore = 0;
    let postCaseId: string | null = null;
    let postCaseScore = 0;
    let srcCaseId: string | null = null;
    let srcCaseScore = 0;

    for (const lex of caseLexicons) {
      let cScore = 0;
      let pScore = 0;
      let sScore = 0;
      for (const tok of combinedTokens) {
        const w = lex.weights.get(tok);
        if (w) cScore += Math.min(w, 6);
      }
      for (const tok of postTokens) {
        const w = lex.weights.get(tok);
        if (w) pScore += Math.min(w, 6);
      }
      for (const tok of allSourceTokens) {
        const w = lex.weights.get(tok);
        if (w) sScore += Math.min(w, 6);
      }
      if (cScore > bestCaseScore) {
        bestCaseScore = cScore;
        bestCase = lex.meta;
      }
      if (pScore > postCaseScore) {
        postCaseScore = pScore;
        postCaseId = lex.meta.id;
      }
      if (sScore > srcCaseScore) {
        srcCaseScore = sScore;
        srcCaseId = lex.meta.id;
      }
    }

    // Both post & source landing independently in the same real topic basin adds cross-lingual coherence
    const sameBasinBonus =
      postCaseId && srcCaseId && postCaseId === srcCaseId && postCaseScore >= 4 && srcCaseScore >= 4
        ? 0.14
        : 0;

    // Calibrate realistic bge-m3 cosine & Albert hybrid probability
    let rawSim: number;
    let rawConf: number;
    if (shared.length === 0 && sameBasinBonus === 0) {
      rawSim = 0.14 + (hashString(pClean + s1Clean) % 9) * 0.01;
      rawConf = 0.16 + (hashString(s1Clean + pClean) % 8) * 0.01;
    } else if (shared.length <= 1 && pairOverlap < 0.08 && sameBasinBonus === 0) {
      rawSim = 0.28 + pairOverlap * 1.1;
      rawConf = 0.31 + pairOverlap * 1.1;
    } else {
      rawSim = clamp(0.47 + pairOverlap * 0.48 + sameBasinBonus * 0.45 + corroborationBoost * 0.6, 0.46, 0.85);
      rawConf = clamp(0.47 + pairOverlap * 0.44 + sameBasinBonus * 0.42 + corroborationBoost, 0.46, 0.84);
    }

    const bgeSim = Math.round(rawSim * 100) / 100;
    const confidence = Math.round(rawConf * 100) / 100;
    const passed = confidence >= grayLow;

    // Deterministic (sx, sy) anchored cleanly near the matched case's real bge-m3 centroid
    const h = hashString(`${pClean}|${s1Clean}|${postPlatform}`);
    const jx = (((h & 0xff) / 255) - 0.5) * 0.052;
    const jy = ((((h >> 8) & 0xff) / 255) - 0.5) * 0.052;
    const sx = Math.round(clamp(bestCase.centroidX + jx, 0.09, 0.91) * 10000) / 10000;
    const sy = Math.round(clamp(bestCase.centroidY + jy, 0.09, 0.91) * 10000) / 10000;

    // Match preset editorial description & verbatim spans if still grounded in current postText
    const matchedPreset = activePresetId ? PRESETS.find((pr) => pr.id === activePresetId) : undefined;
    const presetSpansGrounded =
      matchedPreset?.twistedSpans.filter((sp) => pClean.includes(sp)) ?? [];

    const twistedSpans = passed
      ? presetSpansGrounded.length > 0
        ? presetSpansGrounded
        : extractCustomTwistedSpans(pClean, allSourceTokens)
      : [];

    const framingShift = !passed
      ? `The post and the source share only ${shared.length} words, so Narro does not link them.`
      : matchedPreset && pClean === matchedPreset.postText.trim()
        ? matchedPreset.framingShift
        : `The ${shortPlatformLabel(postPlatform)} post and ${sourceAuthor.trim() || shortPlatformLabel(sourcePlatform)} share ${shared.length} words. A person should check whether the post changes what the source says.`;

    const reason = passed
      ? confidence >= grayHigh
        ? `Narro is ${Math.round(confidence * 100)}% sure these are linked. A person still needs to check.`
        : `Narro is ${Math.round(confidence * 100)}% sure: likely linked, a person needs to check.`
      : `Narro is only ${Math.round(confidence * 100)}% sure, under the ${Math.round(grayLow * 100)}% minimum, so it is not added.`;

    return {
      passed,
      tooShort: false,
      reason,
      bgeSim,
      confidence,
      grayLow,
      grayHigh,
      sharedTokens: shared.slice(0, 6),
      corroborationBoost,
      sourceCount,
      matchedCase: bestCase,
      caseId: bestCase.id,
      sx,
      sy,
      twistedSpans,
      framingShift,
    };
  }, [
    atlas.cases,
    atlas.meta.triageThresholds,
    caseLexicons,
    defaultCaseId,
    effectivePostText,
    effectiveSourceText,
    effectiveSource2Text,
    postUrl,
    postAuthor,
    postPlatform,
    sourceAuthor,
    sourceUrl,
    sourcePlatform,
    hasSource2,
    source2Author,
    source2Url,
    activePresetId,
  ]);

  // Live Vigie mood synced strictly to pipeline state
  const vigieMood: VigieMood = useMemo(() => {
    if (analysis.tooShort) return 'curious';
    if (!analysis.passed) return 'twisted';
    if (challengeMode === 'consensus') return 'noted';
    if (challengeMode === 'sybil') return 'twisted';
    return 'following';
  }, [analysis.tooShort, analysis.passed, challengeMode]);

  // Derived verification state & metrics for the preview and published payload
  const previewState: AiVerificationState = useMemo(() => {
    if (!analysis.passed) return 'uncertain';
    if (challengeMode === 'consensus') return 'consensus';
    if (challengeMode === 'sybil') return 'contested';
    return 'unverified_ai';
  }, [analysis.passed, challengeMode]);

  const applyPreset = useCallback((preset: PresetDef) => {
    setActivePresetId(preset.id);
    setPostPlatform(preset.postPlatform);
    setPostAuthor(preset.postAuthor);
    setPostUrl(preset.postUrl);
    setPostText(preset.postText);
    setSourcePlatform(preset.sourcePlatform);
    setSourceAuthor(preset.sourceAuthor);
    setSourceUrl(preset.sourceUrl);
    setSourceText(preset.sourceText);
    setEditPostOpen(false);
    setEditSourceOpen(false);
    if (preset.source2) {
      setHasSource2(true);
      setSource2Platform(preset.source2.platform);
      setSource2Author(preset.source2.author);
      setSource2Url(preset.source2.url);
      setSource2Text(preset.source2.text);
    } else {
      setHasSource2(false);
      setSource2Platform('press');
      setSource2Author('');
      setSource2Url('');
      setSource2Text('');
    }
    setChallengeMode('unverified');
    setScanTick((n) => n + 1);
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, []);

  // Keyboard Escape + full Tab focus trap + restore focus on unmount
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
    closeBtnRef.current?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !studioRef.current) return;
      const focusables = Array.from(
        studioRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !studioRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !studioRef.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  const publish = useCallback(
    (forceRejectedUncertain = false) => {
      if (analysis.tooShort) return;
      if (!analysis.passed && !forceRejectedUncertain) return;

      const s1Author =
        sourceAuthor.trim() ||
        (isValidHttpUrl(sourceUrl) ? extractAuthorFromUrl(sourceUrl, 'source') : '') ||
        shortPlatformLabel(sourcePlatform);
      const s2Author =
        hasSource2 && (effectiveSource2Text.length >= 6 || isValidHttpUrl(source2Url))
          ? source2Author.trim() || extractAuthorFromUrl(source2Url, 'source')
          : '';
      const combinedAuthor = s2Author ? `${s1Author} + ${s2Author}` : s1Author;
      const combinedSourceText =
        hasSource2 && effectiveSource2Text.length >= 6
          ? `${effectiveSourceText}\n\n[Corroborating source · ${s2Author || shortPlatformLabel(source2Platform)}]: ${effectiveSource2Text}`
          : effectiveSourceText;

      const finalPostAuthor =
        postAuthor.trim() ||
        (isValidHttpUrl(postUrl) ? extractAuthorFromUrl(postUrl, 'post') : '');

      let stage: AiUserSubmission['stage'] = 'accepted';
      let verificationState: AiVerificationState = 'unverified_ai';
      let clustersReached = 0;
      let rawVotes = 0;
      let effWeight = 0;

      if (forceRejectedUncertain || !analysis.passed) {
        stage = 'rejected';
        verificationState = 'uncertain';
      } else if (challengeMode === 'consensus') {
        stage = 'validated';
        verificationState = 'consensus';
        clustersReached = 3;
        rawVotes = 12;
        effWeight = 12.0;
      } else if (challengeMode === 'sybil') {
        stage = 'challenged';
        verificationState = 'contested';
        clustersReached = 1;
        rawVotes = 200;
        effWeight = 1.0;
      }

      const idSuffix = hashString(`${effectivePostText}|${effectiveSourceText}|${Date.now()}`).toString(36).slice(0, 6);
      const submission: AiUserSubmission = {
        id: `USER:${Date.now().toString(36)}-${idSuffix}`,
        caseId: analysis.caseId,
        sourcePlatform: mapSourcePlatform(sourcePlatform),
        targetPlatform: postPlatform,
        sourceAuthor: combinedAuthor,
        sourceText: combinedSourceText,
        sourceUrl: isValidHttpUrl(sourceUrl) ? sourceUrl.trim() : undefined,
        targetAuthor: sanitizeSubmittedAuthor(finalPostAuthor, postPlatform),
        targetText: effectivePostText,
        confidence: analysis.confidence,
        bgeSim: analysis.bgeSim,
        stage,
        verificationState,
        clustersReached,
        rawVotes,
        effWeight,
        framingShift: analysis.framingShift,
        twistedSpans: analysis.twistedSpans,
        sx: analysis.sx,
        sy: analysis.sy,
      };

      onPublishSubmission(submission);
      onClose();
    },
    [
      analysis,
      challengeMode,
      effectivePostText,
      effectiveSourceText,
      effectiveSource2Text,
      hasSource2,
      onClose,
      onPublishSubmission,
      postAuthor,
      postPlatform,
      postUrl,
      source2Author,
      source2Platform,
      source2Url,
      sourceAuthor,
      sourcePlatform,
      sourceUrl,
    ],
  );

  const primaryBtnTone = !analysis.passed
    ? ''
    : challengeMode === 'consensus'
      ? 'consensus'
      : challengeMode === 'sybil'
        ? 'contested'
        : '';

  const primaryBtnLabel = !analysis.passed
    ? analysis.tooShort
      ? 'Paste 2 Links'
      : 'Too weak to add'
    : 'Add to the map';

  const destSummary = !analysis.passed
    ? analysis.tooShort
      ? 'Paste a post link & source link (or add 15+ chars) to trace.'
      : `Too weak to add (${Math.round(analysis.confidence * 100)}%).`
    : `Joins “${analysis.matchedCase.title}”`;

  const presetShortLabel = (p: PresetDef) => {
    if (p.id === 'ig-afp') return 'IG → AFP';
    if (p.id === 'fb-decree') return 'FB → Decree';
    if (p.id === 'x-tg-mod') return 'X → Telegram';
    return 'Unrelated pair';
  };

  const canAdvance = !analysis.tooShort && !postUrlInvalid && !urlInvalid && !url2Invalid;
  const confPct = Math.round(analysis.confidence * 100);
  const ringCirc = 2 * Math.PI * 27;
  const ringOffset = Number((ringCirc * (1 - Math.max(0, Math.min(100, confPct)) / 100)).toFixed(2));
  const ringColor = !analysis.passed
    ? '#D7261E'
    : analysis.confidence >= analysis.grayHigh
      ? '#12925F'
      : '#1C1C1C';

  const quorumCount = !analysis.passed ? 0 : challengeMode === 'consensus' ? 3 : challengeMode === 'sybil' ? 1 : 0;
  const quorumCaption = !analysis.passed
    ? 'Too weak to add'
    : challengeMode === 'consensus'
      ? 'Separate groups agree (simulated)'
      : challengeMode === 'sybil'
        ? 'Fake-account votes blocked (simulated)'
        : 'Not checked by people yet';

  const detectedPostAuthor =
    postAuthor.trim() || (isValidHttpUrl(postUrl) ? extractAuthorFromUrl(postUrl, 'post') : '');
  const detectedSourceAuthor =
    sourceAuthor.trim() || (isValidHttpUrl(sourceUrl) ? extractAuthorFromUrl(sourceUrl, 'source') : '');

  return (
    <div
      className="fs-scrim"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={studioRef}
        className="fs-studio"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fs-studio-title"
      >
        {/* Single Unified Header */}
        <header className="fs-head">
          <div className="fs-head-left">
            <Vigie mood={vigieMood} size={28} />
            <h2 id="fs-studio-title">{tx('Try your own post')}</h2>
          </div>

          <div className="fs-step-seg" role="tablist" aria-label={tx('Submission steps')}>
            <button
              type="button"
              role="tab"
              aria-selected={step === 1}
              className={`fs-step-tab ${step === 1 ? 'on' : ''}`}
              onClick={() => setStep(1)}
            >
              {tx('1 Paste Links')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={step === 2}
              disabled={!canAdvance}
              className={`fs-step-tab ${step === 2 ? 'on' : ''}`}
              onClick={() => {
                if (!canAdvance) return;
                setScanTick((n) => n + 1);
                setStep(2);
              }}
            >
              {tx('2 Trace')}
            </button>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            className="fs-close"
            onClick={onClose}
            aria-label={tx('Close')}
            title={tx('Close (Esc)')}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M2.5 2.5L11.5 11.5M11.5 2.5L2.5 11.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        {/* Scrollable Studio Body */}
        <div ref={bodyRef} className="fs-body">
          {step === 1 && (
            <>
              {/* Quick Link Pair Demos */}
              <div className="fs-presets" role="group" aria-label={tx('Demo link pairs')}>
                <span className="fs-presets-lbl">{tx('Try a link pair:')}</span>
                {PRESETS.map((preset) => {
                  const on = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`fs-preset-btn ${preset.isNoise ? 'noise' : ''} ${on ? 'on' : ''}`}
                      aria-pressed={on}
                      onClick={() => applyPreset(preset)}
                    >
                      {presetShortLabel(preset)}
                    </button>
                  );
                })}
              </div>

              {/* Focused Vertical Link-Drop Stack */}
              <div className="fs-link-stack">
                {/* Card 1: Spotted Post Link */}
                <section className="fs-link-card" aria-label={tx('Spotted social post link')}>
                  <div className="fs-col-top">
                    <span className="fs-eyebrow">{tx('SPOTTED POST LINK')}</span>
                    <span className="fs-plat-badge">
                      <PlatformIcon kind={postPlatform} />
                      <span>{shortPlatformLabel(postPlatform)}</span>
                    </span>
                  </div>

                  <div className={`fs-url-box ${postUrlInvalid ? 'invalid' : ''}`}>
                    <span className="fs-url-icon" aria-hidden="true">
                      <PlatformIcon kind={postPlatform} />
                    </span>
                    <input
                      id="fs-post-url"
                      className="fs-url-input"
                      type="url"
                      aria-label={tx('Spotted post URL')}
                      aria-invalid={postUrlInvalid}
                      value={postUrl}
                      onChange={(e) => handlePostUrlChange(e.target.value)}
                      placeholder={tx('Paste an X, Instagram, Facebook, TikTok, or Telegram URL...')}
                    />
                    {(postUrl || postText) && (
                      <button
                        type="button"
                        className="fs-url-clear"
                        aria-label={tx('Clear post link')}
                        onClick={() => {
                          setActivePresetId(null);
                          setPostUrl('');
                          setPostAuthor('');
                          setPostText('');
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                  {postUrlInvalid && (
                    <span className="fs-url-err" role="alert">
                      {tx('Enter a valid http:// or https:// URL')}
                    </span>
                  )}

                  {(postUrl.trim() || postText.trim()) && (
                    <div className="fs-link-preview">
                      <div className="fs-link-preview-copy">
                        {detectedPostAuthor && <b className="fs-preview-author">{detectedPostAuthor}</b>}
                        <p className="fs-preview-text">
                          {effectivePostText || 'Link detected — click Edit text to add quote snippet if needed.'}
                        </p>
                        {analysis.passed && analysis.twistedSpans.length > 0 && (
                          <div className="fs-claim-line">
                            <span className="fs-span-lbl">{tx('Claim:')}</span>
                            {renderClaimSpanChips(analysis.twistedSpans)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        className="fs-edit-toggle"
                        onClick={() => setEditPostOpen((v) => !v)}
                      >
                        {editPostOpen ? 'Done' : 'Edit text'}
                      </button>
                    </div>
                  )}

                  {!postUrl.trim() && !postText.trim() && !editPostOpen && (
                    <div className="fs-empty-edit-row">
                      <button
                        type="button"
                        className="fs-edit-toggle"
                        onClick={() => setEditPostOpen(true)}
                      >
                        {tx('Or paste raw post text manually ›')}
                      </button>
                    </div>
                  )}

                  {editPostOpen && (
                    <div className="fs-edit-drawer">
                      <div className="fs-plat-seg" role="radiogroup" aria-label={tx('Spotted post platform')}>
                        {POST_PLATFORMS.map((pl) => {
                          const on = postPlatform === pl.id;
                          return (
                            <button
                              key={pl.id}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              className={`fs-plat ${on ? 'on' : ''}`}
                              onClick={() => setPostPlatform(pl.id)}
                            >
                              <PlatformIcon kind={pl.id} />
                              <span>{pl.id === 'tiktok' ? 'TikTok' : pl.short}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="fs-field">
                        <label htmlFor="fs-post-author">{tx('Account or alias')}</label>
                        <input
                          id="fs-post-author"
                          className="fs-input"
                          type="text"
                          value={postAuthor}
                          onChange={(e) => {
                            setPostAuthor(e.target.value);
                            setActivePresetId(null);
                          }}
                          placeholder={tx('Account or alias (@handles auto-masked)')}
                        />
                      </div>

                      <div className="fs-field">
                        <label htmlFor="fs-post-text">{tx('Post text')}</label>
                        <textarea
                          id="fs-post-text"
                          className="fs-textarea compact"
                          rows={3}
                          value={postText}
                          onChange={(e) => {
                            setPostText(e.target.value);
                            setActivePresetId(null);
                          }}
                          placeholder={tx('Optional excerpt if URL slug lacks context...')}
                        />
                      </div>
                    </div>
                  )}
                </section>

                {/* Minimal Connector Divider */}
                <div className="fs-link-bridge" aria-hidden="true">
                  <span>{tx('linked to')}</span>
                </div>

                {/* Card 2: Connected Source Link */}
                <section className="fs-link-card" aria-label={tx('Connected source link')}>
                  <div className="fs-col-top">
                    <span className="fs-eyebrow">{tx('SOURCE LINK')}</span>
                    {!hasSource2 ? (
                      <button
                        type="button"
                        className="fs-add-src-btn"
                        onClick={() => setHasSource2(true)}
                      >
                        {tx('+ Add 2nd link')}
                      </button>
                    ) : (
                      <span className="fs-col-meta">{tx('2 sources')}</span>
                    )}
                  </div>

                  <div className={`fs-url-box ${urlInvalid ? 'invalid' : ''}`}>
                    <span className="fs-url-icon" aria-hidden="true">
                      <PlatformIcon kind={sourcePlatform} />
                    </span>
                    <input
                      id="fs-src-url"
                      className="fs-url-input"
                      type="url"
                      aria-label={tx('Primary source URL')}
                      aria-invalid={urlInvalid}
                      value={sourceUrl}
                      onChange={(e) => handleSourceUrlChange(e.target.value)}
                      placeholder={tx('Paste a press article, official document, or Telegram URL...')}
                    />
                    {(sourceUrl || sourceText) && (
                      <button
                        type="button"
                        className="fs-url-clear"
                        aria-label={tx('Clear source link')}
                        onClick={() => {
                          setActivePresetId(null);
                          setSourceUrl('');
                          setSourceAuthor('');
                          setSourceText('');
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                  {urlInvalid && (
                    <span className="fs-url-err" role="alert">
                      {tx('Enter a valid http:// or https:// URL')}
                    </span>
                  )}

                  {(sourceUrl.trim() || sourceText.trim()) && (
                    <div className="fs-link-preview">
                      <div className="fs-link-preview-copy">
                        {detectedSourceAuthor && <b className="fs-preview-author">{detectedSourceAuthor}</b>}
                        <p className="fs-preview-text">
                          {effectiveSourceText || 'Source detected — click Edit text to add quote excerpt if needed.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="fs-edit-toggle"
                        onClick={() => setEditSourceOpen((v) => !v)}
                      >
                        {editSourceOpen ? 'Done' : 'Edit text'}
                      </button>
                    </div>
                  )}

                  {!sourceUrl.trim() && !sourceText.trim() && !editSourceOpen && (
                    <div className="fs-empty-edit-row">
                      <button
                        type="button"
                        className="fs-edit-toggle"
                        onClick={() => setEditSourceOpen(true)}
                      >
                        {tx('Or paste raw source excerpt manually ›')}
                      </button>
                    </div>
                  )}

                  {editSourceOpen && (
                    <div className="fs-edit-drawer">
                      <div className="fs-plat-seg" role="radiogroup" aria-label={tx('Primary source platform')}>
                        {SOURCE_PLATFORMS.map((sp) => {
                          const on = sourcePlatform === sp.id;
                          const label = sp.id === 'press' ? 'Press' : sp.id === 'official' ? 'Official' : sp.label;
                          return (
                            <button
                              key={sp.id}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              className={`fs-plat ${on ? 'on' : ''}`}
                              onClick={() => setSourcePlatform(sp.id)}
                            >
                              <PlatformIcon kind={sp.id} />
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="fs-field">
                        <label htmlFor="fs-src-author">{tx('Domain / channel')}</label>
                        <input
                          id="fs-src-author"
                          className="fs-input"
                          type="text"
                          value={sourceAuthor}
                          onChange={(e) => {
                            setSourceAuthor(e.target.value);
                            setActivePresetId(null);
                          }}
                          placeholder={tx('afp.com, mod_russia...')}
                        />
                      </div>

                      <div className="fs-field">
                        <label htmlFor="fs-src-text">{tx('Source excerpt')}</label>
                        <textarea
                          id="fs-src-text"
                          className="fs-textarea compact"
                          rows={3}
                          value={sourceText}
                          onChange={(e) => {
                            setSourceText(e.target.value);
                            setActivePresetId(null);
                          }}
                          placeholder={tx('Optional excerpt from press dispatch, official text, or Telegram post...')}
                        />
                      </div>
                    </div>
                  )}

                  {hasSource2 && (
                    <div className="fs-source2">
                      <div className="fs-source2-head">
                        <span className="fs-eyebrow">{tx('2ND CORROBORATING LINK')}</span>
                        <button
                          type="button"
                          className="fs-remove-src"
                          onClick={() => {
                            setHasSource2(false);
                            setSource2Author('');
                            setSource2Url('');
                            setSource2Text('');
                          }}
                        >
                          {tx('Remove')}
                        </button>
                      </div>

                      <div className={`fs-url-box compact ${url2Invalid ? 'invalid' : ''}`}>
                        <span className="fs-url-icon" aria-hidden="true">
                          <PlatformIcon kind={source2Platform} />
                        </span>
                        <input
                          id="fs-src2-url"
                          className="fs-url-input"
                          type="url"
                          aria-label={tx('Second source URL')}
                          aria-invalid={url2Invalid}
                          value={source2Url}
                          onChange={(e) => handleSource2UrlChange(e.target.value)}
                          placeholder={tx('Paste 2nd corroborating URL (https://...)')}
                        />
                      </div>
                      {url2Invalid && (
                        <span className="fs-url-err" role="alert">
                          {tx('Enter a valid http:// or https:// URL')}
                        </span>
                      )}

                      <div className="fs-field">
                        <input
                          id="fs-src2-text"
                          className="fs-input"
                          type="text"
                          value={source2Text}
                          onChange={(e) => setSource2Text(e.target.value)}
                          placeholder={tx('Optional short excerpt for 2nd source...')}
                        />
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {/* STEP 2: Visual Signal Telemetry & Switchboard Simulator */}
          {step === 2 && (
            <div className="fs-step2" key={`hero-${scanTick}`}>
              <div className="fs-step2-hero">
                {/* Left Card: Radial Match Gauge */}
                <div className="fs-hero-card fs-gauge-card">
                  <svg className="fs-gauge-svg" width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
                    <circle cx="34" cy="34" r="27" fill="none" stroke="#ECECE8" strokeWidth="5.5" />
                    <circle
                      cx="34"
                      cy="34"
                      r="27"
                      fill="none"
                      stroke={ringColor}
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc.toFixed(2)}
                      strokeDashoffset={ringOffset}
                      transform="rotate(-90 34 34)"
                      className="fs-gauge-arc"
                    />
                    <text x="34" y="35" textAnchor="middle" dominantBaseline="central" className="fs-gauge-val">
                      {confPct}%
                    </text>
                  </svg>

                  <div className="fs-gauge-meta">
                    <span
                      className={`fs-status-pill ${
                        !analysis.passed ? 'pruned' : analysis.confidence >= analysis.grayHigh ? 'high' : 'gray'
                      }`}
                    >
                      {!analysis.passed
                        ? 'Too weak to send'
                        : analysis.confidence >= analysis.grayHigh
                          ? 'Strong match'
                          : 'Needs a person'}
                    </span>
                    <div className="fs-basin-line" title={analysis.matchedCase.title}>
                      {analysis.matchedCase.title}
                    </div>
                    <div className="fs-gm-meta">
                      {analysis.sourceCount} {analysis.sourceCount === 1 ? 'source' : 'sources'}
                      {analysis.corroborationBoost > 0 ? ' (+5%)' : ''}
                    </div>
                  </div>
                </div>

                {/* Right Card: Live Wire & 3-Cluster Quorum Preview */}
                <div className="fs-hero-card fs-preview-card">
                  <div className="fs-wire-ends">
                    <span className="fs-wire-node" title={detectedSourceAuthor || shortPlatformLabel(sourcePlatform)}>
                      <PlatformIcon kind={sourcePlatform} />
                      <span>{detectedSourceAuthor || shortPlatformLabel(sourcePlatform)}</span>
                    </span>

                    <div className="fs-wire-mid" aria-hidden="true">
                      <svg className="fs-wire-svg" viewBox="0 0 130 20" preserveAspectRatio="none">
                        {previewState === 'consensus' ? (
                          <line x1="2" y1="10" x2="128" y2="10" className="fs-mini-consensus" vectorEffect="non-scaling-stroke" />
                        ) : previewState === 'contested' ? (
                          <>
                            <line x1="2" y1="10" x2="54" y2="10" className="fs-mini-contested" vectorEffect="non-scaling-stroke" />
                            <line x1="76" y1="10" x2="128" y2="10" className="fs-mini-contested" vectorEffect="non-scaling-stroke" />
                          </>
                        ) : previewState === 'uncertain' ? (
                          <line x1="2" y1="10" x2="128" y2="10" className="fs-mini-uncertain" vectorEffect="non-scaling-stroke" />
                        ) : (
                          <line x1="2" y1="10" x2="128" y2="10" className="fs-mini-unverified" vectorEffect="non-scaling-stroke" />
                        )}
                      </svg>
                      {previewState === 'consensus' && (
                        <span className="fs-bead-runner">
                          <span className="fs-bead-travel" />
                        </span>
                      )}
                      {previewState === 'contested' && (
                        <span className="fs-fracture-mark">
                          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                            <path d="M3 3L9 9M9 3L3 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                          </svg>
                        </span>
                      )}
                    </div>

                    <span className="fs-wire-node" title={detectedPostAuthor || shortPlatformLabel(postPlatform)}>
                      <PlatformIcon kind={postPlatform} />
                      <span>{shortPlatformLabel(postPlatform)}</span>
                    </span>
                  </div>

                  <div className="fs-cluster-strip">
                    <div className="fs-cluster-slots" aria-label={`${quorumCount} community groups`}>
                      {Array.from({ length: quorumCount }, (_, ci) => `G${ci + 1}`).map((lbl, ci) => {
                        const filled = ci < quorumCount;
                        const tone = challengeMode === 'sybil' ? 'cut' : challengeMode === 'consensus' ? 'note' : 'ink';
                        return (
                          <span key={lbl} className={`fs-cluster-ring ${filled ? `filled ${tone}` : ''}`}>
                            {filled ? (challengeMode === 'sybil' ? '✕' : '✓') : lbl}
                          </span>
                        );
                      })}
                    </div>
                    <span className={`fs-cluster-caption ${previewState}`}>{quorumCaption}</span>
                  </div>
                </div>
              </div>

              {analysis.passed ? (
                <div className="fs-sim-section">
                  <span className="fs-eyebrow">{tx('Pretend volunteers checked it')}</span>
                  <div className="fs-sim-grid" role="radiogroup" aria-label={tx('Crowd verification simulation')}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={challengeMode === 'unverified'}
                      className={`fs-sim-card ${challengeMode === 'unverified' ? 'on' : ''}`}
                      onClick={() => setChallengeMode('unverified')}
                    >
                      <strong>{tx('Not checked yet')}</strong>
                      <span>{tx('Dashed line')}</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={challengeMode === 'consensus'}
                      className={`fs-sim-card consensus ${challengeMode === 'consensus' ? 'on' : ''}`}
                      onClick={() => setChallengeMode('consensus')}
                    >
                      <strong>{tx('Volunteers agree')}</strong>
                      <span>{tx('Solid green line')}</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={challengeMode === 'sybil'}
                      className={`fs-sim-card sybil ${challengeMode === 'sybil' ? 'on' : ''}`}
                      onClick={() => setChallengeMode('sybil')}
                    >
                      <strong>{tx('Fake-account attack')}</strong>
                      <span>{tx('Blocked, red line')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="fs-pruned-box" role="status">
                  <div className="fs-pruned-copy">
                    <strong>{tx('Too weak to add: under')} {Math.round(analysis.grayLow * 100)}%</strong>
                    <p>{analysis.reason}</p>
                  </div>
                  <button
                    type="button"
                    className="fs-btn-sec"
                    onClick={() => {
                      applyPreset(PRESETS[0]);
                      setStep(1);
                    }}
                  >
                    {tx('Load IG → AFP link pair')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Slim Unclipped Footer */}
        <footer className="fs-foot">
          <span className="fs-foot-dest">
            {step === 1 ? 'Simulated locally on the 15-story atlas' : destSummary}
          </span>
          <div className="fs-foot-actions">
            {step === 1 ? (
              <>
                <button type="button" className="fs-btn-sec" onClick={onClose}>
                  {tx('Cancel')}
                </button>
                <button
                  type="button"
                  className="fs-btn-pri"
                  disabled={!canAdvance}
                  onClick={() => {
                    setScanTick((n) => n + 1);
                    setStep(2);
                    if (bodyRef.current) bodyRef.current.scrollTop = 0;
                  }}
                >
                  {tx('See what Narro finds ›')}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="fs-btn-sec"
                  onClick={() => {
                    setStep(1);
                    if (bodyRef.current) bodyRef.current.scrollTop = 0;
                  }}
                >
                  {tx('← Edit Links')}
                </button>
                {!analysis.passed && !analysis.tooShort && (
                  <button
                    type="button"
                    className="fs-btn-sec"
                    onClick={() => publish(true)}
                  >
                    {tx('Drop as Low Match')}
                  </button>
                )}
                <button
                  type="button"
                  className={`fs-btn-pri ${primaryBtnTone}`}
                  disabled={!analysis.passed || analysis.tooShort}
                  onClick={() => publish(false)}
                >
                  {primaryBtnLabel} ›
                </button>
              </>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
