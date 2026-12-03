import { currentLang, translate, useLang, usePostText, useT } from '../../i18n/i18n';
import { Title, TranslatedTag } from '../../i18n/PostTranslation';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import gsap from 'gsap';
import {
  buildAiRoute,
  excerptAroundSpans,
  formatAxisUtc,
  formatCompactNumber,
  formatEditorialTimeGap,
  formatShortUtc,
  highlightTwistedSpans,
  isReplyPost,
  PLATFORM_LABEL,
  semanticBadgeFor,
  STAMP_LABEL,
  type AiRouteBridge,
  type AiRouteModel,
  type AiRouteStop,
} from '../../aifield/buildAiRoute';
import { fetchPublicXHandles, isValidHttpUrl, sanitizeAtlasForPrivacy } from '../../aifield/privacy';
import { useVigieSim } from '../../aifield/vigieSimStore';
import type {
  AiAtlasData,
  AiStamp,
  AiUserSubmission,
  AiVerificationState,
} from '../../aifield/types';
import type { CaseGraph } from '../../types';
import { Vigie, type VigieMood } from '../mascot/Vigie';
import { useTour, type TourStep } from '../tour/Tour';
import { CaseLayerSwitch, CaseTitlePicker } from '../CaseLayerSwitch';
import { VigieDock, type VigieMove } from '../vigie/VigieDock';
import { VolunteerCheck } from './VolunteerCheck';
import { linkStatus, STATUS_SENTENCE } from '../../aifield/linkStatus';
import { assetUrl } from '../../assetUrl';
import './aiCase.css';

export interface AiCaseViewProps {
  initialCaseId?: string | null;
  initialSignalId?: string | null;
  userSubmissions?: AiUserSubmission[];
  onOpenField: () => void;
  onOpenDeterministicCase: (caseId: string) => void;
  onOpenSwitchboard: () => void;
  onOpenSubmitter?: (caseId?: string) => void;
  /** the title is the story's name, not a story picker (the Observatory has its own list) */
  plainTitle?: boolean;
}

const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useDialogFocusTrap(containerRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const focusableSel =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusables = () =>
      Array.from(el.querySelectorAll<HTMLElement>(focusableSel)).filter(
        (node) => node.offsetParent !== null
      );
    const list = focusables();
    (list[0] ?? el).focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !el.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !el.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    el.addEventListener('keydown', onKeyDown);
    return () => el.removeEventListener('keydown', onKeyDown);
  }, [containerRef]);
}

/** singular / plural, in the reader's language (callers re-render on a language change) */
const plural = (n: number, one: string, many: string) => translate(currentLang(), n === 1 ? one : many);

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url.slice(0, 40);
  }
}

/* ── Drawn SVG icons (consistent 1.8px stroke, zero emoji) ── */
function PlayIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <path d="M2.5 1.8 L10.2 6 L2.5 10.2 Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <rect x="2.2" y="1.8" width="2.7" height="8.4" rx="0.6" />
      <rect x="7.1" y="1.8" width="2.7" height="8.4" rx="0.6" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true">
      <path d="M7 2.5 V11.5 M2.5 7 H11.5" />
    </svg>
  );
}

function ArrowLeftIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.5 3 L4.5 7 L9.5 11" />
    </svg>
  );
}

function CheckIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.6 7.3 L5.6 10.3 L11.4 3.8" />
    </svg>
  );
}

function CrossIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M3.2 3.2 L10.8 10.8 M10.8 3.2 L3.2 10.8" />
    </svg>
  );
}

function ExternalIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 2.5 H9.5 V7.5 M9.5 2.5 L2.5 9.5" />
    </svg>
  );
}

/* Line colour by kind of link (the same key as the AI Draft map) */
const KIND_COLOR: Partial<Record<string, string>> = { TWISTED_IT: '#D7261E', CALLS_IT_OUT: '#12925F', SAME_STORY: '#1C1C1C' };
const KIND_TONE: Partial<Record<string, 'cut' | 'note' | 'ink'>> = { TWISTED_IT: 'cut', CALLS_IT_OUT: 'note', SAME_STORY: 'ink' };
const KIND_LABEL: Partial<Record<string, string>> = { TWISTED_IT: 'Wording changed', CALLS_IT_OUT: 'Calls out', SAME_STORY: 'Same story' };

/* ── Inline highlighted text with verbatim Kept Yellow twisted_spans ── */
function HighlightedText({ text, spans }: { text: string; spans: string[] }) {
  const chunks = useMemo(() => highlightTwistedSpans(text, spans), [text, spans]);
  return (
    <>
      {chunks.map((ch, idx) =>
        ch.highlighted ? (
          <mark key={idx} className="aic-twist-mark">
            {ch.text}
          </mark>
        ) : (
          <Fragment key={idx}>{ch.text}</Fragment>
        )
      )}
    </>
  );
}

/* ── Effective presentation metadata for any bridge + optional demo override ── */
interface EffectiveBridgeView {
  state: AiVerificationState;
  confidencePct: number;
  badgeText: string;
  sublineText: string;
  clustersReached: number;
  rawVotes: number;
  effWeight: number;
  isSybilCollapse: boolean;
  isModelDispute: boolean;
}

function resolveBridgeView(bridge: AiRouteBridge): EffectiveBridgeView {
  const state = bridge.state;
  const pct = Math.round(bridge.confidence * 100);
  if (state === 'consensus') {
    const k = bridge.vigieK >= 3 ? bridge.vigieK : 3;
    const raw = bridge.vigieRawVotes > 0 ? bridge.vigieRawVotes : 12;
    const eff = bridge.vigieEffWeight > 0 ? bridge.vigieEffWeight : 12;
    return {
      state,
      confidencePct: pct,
      badgeText: 'CONFIRMED (SIMULATED)',
      sublineText: `Separate volunteer groups agree (simulated, ${raw} votes)`,
      clustersReached: k,
      rawVotes: raw,
      effWeight: eff,
      isSybilCollapse: false,
      isModelDispute: false,
    };
  }
  if (state === 'contested') {
    const sybil = bridge.vigieStatus === 'sybil_blocked';
    return {
      state,
      confidencePct: pct,
      badgeText: sybil ? 'BLOCKED (SIMULATED)' : 'TWO READINGS',
      sublineText: sybil
        ? `Blocked (simulated): ${bridge.vigieRawVotes || 200} votes through one invite chain count once`
        : 'Vigie read this two ways · people need to decide',
      // volunteer groups only exist in the simulation: a split link has none
      clustersReached: sybil ? 1 : 0,
      rawVotes: bridge.vigieRawVotes,
      effWeight: bridge.vigieEffWeight,
      isSybilCollapse: sybil,
      isModelDispute: bridge.disputed,
    };
  }
  if (state === 'uncertain') {
    return {
      state,
      confidencePct: pct,
      badgeText: 'WEAK MATCH',
      sublineText: 'Under 45%: too weak to show people',
      clustersReached: 0,
      rawVotes: 0,
      effWeight: 0,
      isSybilCollapse: false,
      isModelDispute: false,
    };
  }
  return {
    state: 'unverified_ai',
    confidencePct: pct,
    badgeText: 'NEEDS REVIEW',
    sublineText:
      bridge.confidence >= 0.8
        ? 'Strong match · not checked by people yet'
        : bridge.confidence < 0.55 && bridge.relation === 'UNLABELED'
          ? 'Weak topic overlap · not checked by people yet'
          : 'Link Vigie found · not checked by people yet',
    clustersReached: 0,
    rawVotes: 0,
    effWeight: 0,
    isSybilCollapse: false,
    isModelDispute: false,
  };
}

function cardLeftPos(stageWidth: number, cx: number, cardW: number): number {
  return Math.max(96, Math.min(stageWidth - cardW - 10, cx - cardW / 2));
}

/* ── Top-track Source Card (Telegram speech bubble / Press clipping / Multi-platform live input) ── */
function SourceCard({
  model,
  stop,
  dim,
  onClick,
  onHover,
}: {
  model: AiRouteModel;
  stop: AiRouteStop;
  dim: boolean;
  onClick: () => void;
  onHover: (id: string | null) => void;
}) {
  const tx = useT();
  const left = cardLeftPos(model.width, stop.x, stop.cardWidth);
  const bottom = model.height - (stop.y - 22);
  const post = usePostText(stop.text);
  const cleanText = post.shown.replace(/\s+/g, ' ').trim();
  const textLang = post.from ? undefined : stop.lang;

  return (
    <div
      className={`aic-card aic-k-${stop.platform} ${stop.isUserSubmission ? 'aic-k-live' : ''} ${dim ? 'aic-dim' : ''}`}
      data-src-card={stop.id}
      style={{ left, bottom, width: stop.cardWidth }}
      role="button"
      tabIndex={0}
      aria-label={`Inspect probabilistic bridges from ${stop.displayAuthor}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={() => onHover(stop.id)}
      onMouseLeave={() => onHover(null)}
    >
      {post.from && (
        <span className="aic-tl">
          <TranslatedTag from={post.from} compact />
        </span>
      )}
      <div className="aic-card-surface">
        {stop.platform === 'telegram' ? (
          <>
            <div className="aic-cb aic-cb-tight">
              <div className="aic-who">
                <span className="aic-av dark">{stop.avatar}</span>
                <span className="aic-name">{stop.displayAuthor}</span>
                {stop.lang === 'ru' && <span className="aic-lang-tag">RU</span>}
                {stop.isUserSubmission && <span className="aic-live-tag">{tx('LIVE')}</span>}
                <span className="aic-time">{formatShortUtc(stop.timeMs, stop.dateOnly)}</span>
              </div>
            </div>
            <div className="aic-tg-bubble">
              <p lang={textLang}>{cleanText}</p>
            </div>
            {stop.views > 0 && (
              <div className="aic-meta-bar">
                <b>{formatCompactNumber(stop.views)}</b> {tx('views ·')} {stop.bridgeIds.length}{' '}
                {plural(stop.bridgeIds.length, 'link', 'links')}
                {stop.chronologyTag === 'later_coverage' && (
                  <span className="aic-chrono-tag">{tx('Published after tweet')}</span>
                )}
              </div>
            )}
          </>
        ) : stop.platform === 'web' ? (
          <>
            <div className="aic-plat-bar">
              <span>{tx('PRESS ·')} {stop.displayAuthor}</span>
              {stop.isUserSubmission ? (
                <span className="aic-live-tag">{tx('LIVE')}</span>
              ) : (
                <span>{formatShortUtc(stop.timeMs, stop.dateOnly)}</span>
              )}
            </div>
            <div className={`aic-cb ${stop.image ? 'aic-press-row' : ''}`}>
              {stop.image && (
                <div className="aic-thumb aic-press-thumb">
                  <img src={assetUrl(stop.image)} alt="" loading="lazy" />
                </div>
              )}
              <p className="aic-press-hl" lang={stop.lang}>
                {stop.headline ?? cleanText}
              </p>
            </div>
            <div className="aic-meta-bar aic-meta-split">
              <span>
                {tx(stop.bridgeIds.length === 1 ? '{n} post links here' : '{n} posts link here', { n: stop.bridgeIds.length })}
              </span>
              {stop.chronologyTag === 'same_day' && (
                <span className="aic-chrono-tag" title={tx('Article date matches the social post date (no hour timestamp)')}>
                  {tx('Same-day coverage')}
                </span>
              )}
              {stop.chronologyTag === 'later_coverage' && (
                <span className="aic-chrono-tag" title={tx('Published after the earliest X post in this route')}>
                  {tx('After tweet')}
                </span>
              )}
              {stop.chronologyTag === 'archive' && (
                <span className="aic-chrono-tag" title={tx('Older archive page matched by semantic similarity')}>
                  {tx('Archive')}
                </span>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="aic-plat-bar">
              <span>{PLATFORM_LABEL[stop.platform]} · {stop.displayAuthor}</span>
              {stop.isUserSubmission && <span className="aic-live-tag">{tx('LIVE')}</span>}
            </div>
            <div className="aic-cb">
              <p lang={textLang}>{cleanText}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ── Bottom-track Social Post Card (with inline Kept Yellow verbatim twisted_spans!) ── */
function TargetCard({
  model,
  stop,
  dim,
  isSpotlightTarget,
  onClick,
  onHover,
}: {
  model: AiRouteModel;
  stop: AiRouteStop;
  dim: boolean;
  isSpotlightTarget: boolean;
  onClick: () => void;
  onHover: (id: string | null) => void;
}) {
  const tx = useT();
  const left = cardLeftPos(model.width, stop.x, stop.cardWidth);
  const top = stop.y + 22;
  const post = usePostText(stop.text);
  const cleanText = excerptAroundSpans(stop.text, stop.twistedSpans);
  const isReply = isReplyPost(stop.text);

  return (
    <div
      className={`aic-card aic-tgt aic-k-${stop.platform} ${stop.isUserSubmission ? 'aic-k-live' : ''} ${
        isSpotlightTarget ? 'aic-spotlight-card' : ''
      } ${dim ? 'aic-dim' : ''}`}
      data-tgt-card={stop.id}
      style={{ left, top, width: stop.cardWidth }}
      role="button"
      tabIndex={0}
      aria-label={`Inspect probabilistic bridge to ${stop.displayAuthor}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={() => onHover(stop.id)}
      onMouseLeave={() => onHover(null)}
    >
      {post.from && (
        <span className="aic-tl">
          <TranslatedTag from={post.from} compact />
        </span>
      )}
      <div className="aic-card-surface">
        {stop.image && (
          <div className="aic-thumb aic-tgt-thumb">
            <img src={assetUrl(stop.image)} alt="" loading="lazy" />
          </div>
        )}
        <div className="aic-cb">
          <div className="aic-who">
            <span className={`aic-av ${stop.noted || stop.isUserSubmission ? 'dark' : ''}`}>{stop.avatar}</span>
            <span className="aic-name">{stop.displayAuthor}</span>
            {stop.author.startsWith('Compte ') && (
              <span
                className="aic-alias-tag"
                title={tx('Private account under 10k followers — anonymized for privacy')}
              >
                {tx('alias')}
              </span>
            )}
            {isReply && (
              <span className="aic-reply-tag" title={tx('This post is a reply in an X thread')}>
                {tx('Reply')}
              </span>
            )}
            {stop.platform !== 'x' && <span className="aic-plat-chip">{PLATFORM_LABEL[stop.platform]}</span>}
            {stop.isUserSubmission && <span className="aic-live-tag">{tx('LIVE')}</span>}
            <span className="aic-time">{formatShortUtc(stop.timeMs, stop.dateOnly)}</span>
          </div>
          <p className="aic-post-copy clamp-3" lang={post.from ? undefined : stop.lang}>
            {post.from ? post.shown : <HighlightedText text={cleanText} spans={stop.twistedSpans} />}
          </p>
          <div className="aic-metrics-inline">
            {stop.views > 0 ? (
              <span>
                <b data-count={stop.views}>{formatCompactNumber(stop.views)}</b> {tx('views')}
              </span>
            ) : stop.likes > 0 ? (
              <span>
                <b data-count={stop.likes}>{formatCompactNumber(stop.likes)}</b> {tx('likes')}
              </span>
            ) : stop.isUserSubmission ? (
              <span>{tx('Your test post')}</span>
            ) : (
              <span>{tx('Social post')}</span>
            )}
            {stop.views > 0 && stop.likes > 0 && (
              <span>· {formatCompactNumber(stop.likes)} {tx('likes')}</span>
            )}
            {stop.twistedSpans.length > 0 && (
              <span className="aic-span-pill">
                {stop.twistedSpans.length} {plural(stop.twistedSpans.length, 'changed phrase', 'changed phrases')}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function formatTechnique(raw: string): string {
  const s = raw.trim().replace(/_/g, ' ');
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

function relationDotTone(rel: string | null | undefined): 'cut' | 'note' | 'ink' | 'muted' {
  if (rel === 'TWISTED_IT') return 'cut';
  if (rel === 'CALLS_IT_OUT') return 'note';
  if (rel === 'SAME_STORY') return 'ink';
  return 'muted';
}

/* ── 2-Tier Visual Signal Studio Modal ── */
function TransferSheet({
  model,
  bridge,
  reduced,
  onSelectBridge,
  onClose,
  onOpenSwitchboard,
  onOpenDeterministicCase,
}: {
  model: AiRouteModel;
  bridge: AiRouteBridge;
  reduced: boolean;
  onSelectBridge: (bridgeId: string) => void;
  onClose: () => void;
  onOpenSwitchboard: () => void;
  onOpenDeterministicCase: (caseId: string) => void;
}) {
  const tx = useT();
  const sheetRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(sheetRef);

  const [showOrigSrc, setShowOrigSrc] = useState(false);
  const [showOrigTgt, setShowOrigTgt] = useState(false);
  const { lang: readerLang } = useLang();
  const [expandSrc, setExpandSrc] = useState(false);
  const [expandTgt, setExpandTgt] = useState(false);

  useEffect(() => {
    setShowOrigSrc(false);
    setExpandSrc(false);
    setExpandTgt(false);
  }, [bridge.id]);

  const src = model.sourceStops.find((s) => s.id === bridge.sourceId);
  const tgt = model.targetStops.find((s) => s.id === bridge.targetId);
  const eff = resolveBridgeView(bridge);

  const idx = model.bridges.findIndex((b) => b.id === bridge.id);
  const prev = idx > 0 ? model.bridges[idx - 1] : null;
  const next = idx >= 0 && idx < model.bridges.length - 1 ? model.bridges[idx + 1] : null;
  const timeGap = formatEditorialTimeGap(
    src?.createdIso ?? bridge.sourceCreatedIso,
    tgt?.createdIso ?? bridge.targetCreatedIso,
    bridge.deltaTMs
  );
  const semantic = semanticBadgeFor(bridge.relation, bridge.confidence);
  const status = linkStatus(eff.state, bridge.vigieStatus);

  const stateBorderClass =
    eff.state === 'consensus'
      ? 'state-consensus'
      : status === 'blocked'
        ? 'state-contested'
        : eff.state === 'uncertain'
          ? 'state-uncertain'
          : 'state-unverified_ai';

  const srcPost = usePostText(src?.text ?? '');
  const tgtPost = usePostText(tgt?.text ?? '');
  // the atlas carries its own English for Russian sources; DeepL covers the rest and French
  const srcTranslated = srcPost.from ? srcPost.shown : readerLang === 'en' ? src?.translation ?? null : null;
  const hasTranslation = Boolean(srcTranslated);
  const srcFrom = srcPost.from ?? (hasTranslation ? src?.lang ?? null : null);
  const srcLangUpper = (src?.lang ?? 'RU').toUpperCase();
  const srcDisplayText = hasTranslation && !showOrigSrc ? srcTranslated ?? '' : src?.text ?? '';
  const srcDisplayLang = hasTranslation && !showOrigSrc ? readerLang : src?.lang ?? 'fr';
  const tgtTranslated = Boolean(tgtPost.from) && !showOrigTgt;
  const tgtText = tgtTranslated ? tgtPost.shown : tgt?.text ?? '';
  const srcTooLong = srcDisplayText.length > 220;
  const tgtTooLong = tgtText.length > 220;

  // Instrument 1: Dual Concentric Radial Match Gauge math
  const pctClamped = Math.max(0, Math.min(100, eff.confidencePct));
  const outerCirc = 2 * Math.PI * 31;
  const outerOffset = Number((outerCirc * (1 - pctClamped / 100)).toFixed(2));
  // Color the % ring strictly by human verification state so unverified guesses never look confirmed green
  const gaugeColor = { confirmed: '#12925F', blocked: '#D7261E', split: '#1C1C1C', weak: '#9C9C97', open: '#1C1C1C' }[status];
  const stateChipLabel = tx(STATUS_SENTENCE[status]);

  // Instrument 2: Dual-model comparison & framing techniques
  const hasModelJudgment = Boolean(bridge.mediumRelation || bridge.largeRelation);
  const primaryLabel = bridge.mediumRelation
    ? STAMP_LABEL[bridge.mediumRelation as AiStamp] ?? bridge.mediumRelation
    : 'Topic match';
  const secondLabel = bridge.largeRelation
    ? STAMP_LABEL[bridge.largeRelation as AiStamp] ?? bridge.largeRelation
    : 'Not escalated';
  const cleanTechniques = bridge.techniques
    .map(formatTechnique)
    .filter((t) => t.length > 0 && t.toLowerCase() !== 'none');

  // Tier 2 Right Card: Relative Viral Reach
  const maxCaseEngagement = Math.max(1, ...model.targetStops.map((s) => s.engagement || s.views || 0));
  const tgtReachRaw = tgt ? tgt.engagement || tgt.views || 0 : 0;
  const reachPct = tgtReachRaw > 0 ? Math.max(6, Math.min(100, Math.round((tgtReachRaw / maxCaseEngagement) * 100))) : 0;
  const tgtSpans = bridge.relation === 'TWISTED_IT' ? bridge.twistedSpans : [];

  return (
    <div
      ref={sheetRef}
      tabIndex={-1}
      className={`aic-sheet ${stateBorderClass}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="aic-sheet-title"
    >
      <div className="aic-sh-top">
        <span className="aic-sign">{PLATFORM_LABEL[bridge.sourcePlatform]}</span>
        <span className="aic-arrow-sep" aria-hidden="true">
          {timeGap?.isNonCausal ? '↔' : '→'}
        </span>
        <span className="aic-sign">{PLATFORM_LABEL[bridge.targetPlatform]}</span>
        {status === 'split' ? (
          <span className="aic-sign tone-muted">{tx('TWO READINGS')}</span>
        ) : (
          bridge.relation !== 'UNRELATED' && <span className={`aic-sign tone-${semantic.tone}`}>{tx(semantic.label)}</span>
        )}
        {timeGap && <span className="aic-sh-lag">{timeGap.label}</span>}
        <button
          type="button"
          className="aic-sh-case-btn"
          title={tx('Open manually curated Case View')}
          onClick={() => onOpenDeterministicCase(model.caseId)}
        >
          {tx('Compare in Case View ›')}
        </button>
        <button className="aic-x" onClick={onClose} aria-label={tx('Close bridge comparison')}>
          <CrossIcon size={15} />
        </button>
      </div>

      <h2 id="aic-sheet-title" className="aic-sr-only">
        {tx('Link comparison from')} {src?.displayAuthor ?? bridge.sourceAuthor} {tx('to')} {tgt?.displayAuthor ?? bridge.targetAuthor}
      </h2>

      <div className="aic-sh-studio-body">
        {/* TIER 1: Full-Width Visual Telemetry Band */}
        <section className={`aic-studio-hero ${!reduced ? 'is-live' : ''}`} aria-label={tx('AI signal telemetry')}>
          {/* Instrument 1: Dual Concentric Radial Match Gauge */}
          <div className="aic-hero-card aic-hero-gauge">
            <svg className="aic-gauge-svg" width="76" height="76" viewBox="0 0 76 76" aria-hidden="true">
              <circle cx="38" cy="38" r="31" fill="none" stroke="#ECECE8" strokeWidth="6" />
              <circle
                cx="38"
                cy="38"
                r="31"
                fill="none"
                stroke={gaugeColor}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={outerCirc.toFixed(2)}
                strokeDashoffset={outerOffset}
                transform="rotate(-90 38 38)"
                className="aic-gauge-arc"
              />
              <text x="38" y="39" textAnchor="middle" dominantBaseline="central" className="aic-gauge-val">
                {pctClamped}%
              </text>
            </svg>
            <div className="aic-gauge-meta">
              <span className="aic-hero-eyebrow">{tx('How sure is Vigie?')}</span>
              <span className={`aic-hero-pill st-${eff.state}`}>{stateChipLabel}</span>
            </div>
          </div>

          {/* Instrument 2: Dual-AI Verdict Visualizer & Editorial Takeaway */}
          <div className="aic-hero-card aic-hero-models">
            <span className="aic-hero-eyebrow">{bridge.disputed ? 'Vigie read it two ways' : 'What Vigie read'}</span>
            {hasModelJudgment ? (
              <div className="aic-model-compare">
                <div className="aic-model-chip" title={tx('Mistral-24B classification')}>
                  <small>{bridge.disputed ? 'One reading' : 'First reading'}</small>
                  <strong>
                    <i className={`aic-mc-dot tone-${relationDotTone(bridge.mediumRelation)}`} aria-hidden="true" />
                    {primaryLabel}
                  </strong>
                </div>
                <span
                  className={`aic-model-bridge ${
                    bridge.disputed ? 'split' : bridge.largeRelation ? 'agree' : 'idle'
                  }`}
                  title={
                    bridge.disputed
                      ? 'Vigie’s two readings disagreed'
                      : bridge.largeRelation
                        ? 'Models agreed'
                        : 'The second reading runs on links that need it'
                  }
                  aria-label={bridge.disputed ? 'Models disagreed' : bridge.largeRelation ? 'Models agreed' : 'Single model'}
                >
                  {bridge.disputed ? 'or' : bridge.largeRelation ? 'and' : '·'}
                </span>
                <div className={`aic-model-chip ${!bridge.largeRelation ? 'muted' : ''}`} title={tx('gpt-oss-120b second opinion')}>
                  <small>{bridge.disputed ? 'Other reading' : 'Second reading'}</small>
                  <strong>
                    <i className={`aic-mc-dot tone-${relationDotTone(bridge.largeRelation)}`} aria-hidden="true" />
                    {secondLabel}
                  </strong>
                </div>
              </div>
            ) : (
              <div className="aic-stage1-pill">{tx('Matched by topic only, not read closely yet')}</div>
            )}
            {bridge.disputed && (
              <p className="aic-hero-verdict">
                {tx(status === 'confirmed' ? 'Volunteers settled it (simulated).' : 'They don’t match, so people decide which is right.')}
              </p>
            )}
            {bridge.framingShift && <p className="aic-hero-takeaway">{bridge.framingShift}</p>}
            {cleanTechniques.length > 0 && (
              <div className="aic-tech-chips">
                {cleanTechniques.slice(0, 3).map((tech) => (
                  <span key={tech} className="aic-tech-chip">
                    {tech}
                  </span>
                ))}
              </div>
            )}
          </div>

        </section>

        {/* Volunteers: the same panel as the Compare sheet, so a link's status reads the same everywhere */}
        <div className="aic-volunteers">
          <VolunteerCheck signal={bridge} status={status} />
          <button type="button" className="aic-btn primary aic-quorum-cta" onClick={onOpenSwitchboard}>
            {tx('Check it in Switchboard ›')}
          </button>
        </div>

        {/* TIER 2: Spacious 2-Column Visual Post Comparison */}
        <div className="aic-compare-grid">
          {/* Left Card: Source Post A */}
          <article className="aic-post-card source">
            <div className="aic-post-top">
              <span className="aic-hero-eyebrow">{tx('SOURCE')}</span>
              {hasTranslation && (
                <div className="aic-lang-seg" role="group" aria-label={tx('Source language')}>
                  <button
                    type="button"
                    className={!showOrigSrc ? 'on' : ''}
                    onClick={() => setShowOrigSrc(false)}
                  >
                    {readerLang.toUpperCase()}
                  </button>
                  <button
                    type="button"
                    className={showOrigSrc ? 'on' : ''}
                    onClick={() => setShowOrigSrc(true)}
                  >
                    {srcLangUpper}
                  </button>
                </div>
              )}
            </div>

            <header className="aic-sh-who">
              <span className="aic-av dark">{src?.avatar ?? 'SR'}</span>
              <div className="aic-sh-who-txt">
                <strong>{src?.displayAuthor ?? bridge.sourceAuthor}</strong>
                <span>
                  {PLATFORM_LABEL[bridge.sourcePlatform]} · {src ? formatShortUtc(src.timeMs, src.dateOnly) : tx('Undated')}
                </span>
              </div>
            </header>

            {src?.image && (
              <div className="aic-sh-photo">
                <img src={assetUrl(src.image)} alt="" />
              </div>
            )}

            {bridge.sourcePlatform === 'telegram' ? (
              <div className="aic-sh-tg-bubble">
                <p className={!expandSrc && srcTooLong ? 'aic-quote-clamped-4' : ''} lang={srcDisplayLang}>
                  {srcDisplayText}
                </p>
              </div>
            ) : (
              <p className={`aic-sh-quote ${!expandSrc && srcTooLong ? 'aic-quote-clamped-4' : ''}`} lang={srcDisplayLang}>
                {srcDisplayText}
              </p>
            )}

            {srcFrom && !showOrigSrc && (
              <span className="tl-row">
                <TranslatedTag from={srcFrom} />
                <button type="button" className="tl-orig" onClick={() => setShowOrigSrc(true)}>
                  {tx('See original')}
                </button>
              </span>
            )}

            {srcTooLong && (
              <button type="button" className="aic-read-more" onClick={() => setExpandSrc((v) => !v)}>
                {tx(expandSrc ? 'Show less' : 'Read full text')}
              </button>
            )}

            <div className="aic-sh-foot-meta">
              {src && src.views > 0 && (
                <span>
                  <b>{formatCompactNumber(src.views)}</b> {tx('views')}
                </span>
              )}
              {src?.url && isValidHttpUrl(src.url) && (
                <a href={src.url} target="_blank" rel="noreferrer">
                  {domainOf(src.url)} <ExternalIcon />
                </a>
              )}
            </div>
          </article>

          {/* Right Card: Social Post B */}
          <article className="aic-post-card target">
            <div className="aic-post-top">
              <span className="aic-hero-eyebrow">{tx('SOCIAL POST')}</span>
              <div className="aic-post-chips">
                {isReplyPost(tgt?.text) && <span className="aic-reply-tag">{tx('Reply')}</span>}
                {tgt?.author.startsWith('Compte ') && <span className="aic-alias-tag">alias (&lt;10k)</span>}
              </div>
            </div>

            <header className="aic-sh-who">
              <span className={`aic-av ${tgt?.noted ? 'dark' : ''}`}>{tgt?.avatar ?? 'TG'}</span>
              <div className="aic-sh-who-txt">
                <strong>{tgt?.displayAuthor ?? bridge.targetAuthor}</strong>
                <span>
                  {PLATFORM_LABEL[bridge.targetPlatform]} · {tgt ? formatShortUtc(tgt.timeMs, tgt.dateOnly) : 'Undated'}
                </span>
              </div>
            </header>

            {tgt?.image && (
              <div className="aic-sh-photo">
                <img src={assetUrl(tgt.image)} alt="" />
              </div>
            )}

            <p
              className={`aic-sh-quote ${!expandTgt && tgtTooLong ? 'aic-quote-clamped-4' : ''}`}
              lang={tgtTranslated ? readerLang : tgt?.lang ?? 'fr'}
            >
              {tgtTranslated ? tgtText : <HighlightedText text={tgtText} spans={tgtSpans} />}
            </p>
            {tgtPost.from && (
              <span className="tl-row">
                <TranslatedTag from={tgtPost.from} />
                <button type="button" className="tl-orig" onClick={() => setShowOrigTgt((v) => !v)}>
                  {showOrigTgt ? tx('See translation') : tx('See original')}
                </button>
              </span>
            )}

            {tgtTooLong && (
              <button type="button" className="aic-read-more" onClick={() => setExpandTgt((v) => !v)}>
                {tx(expandTgt ? 'Show less' : 'Read full text')}
              </button>
            )}

            {tgtSpans.length > 0 && (
              <div className="aic-sh-spans-legend">
                <i className="aic-sw-kept" />
                <span>
                  <b>{tgtSpans.length}</b> {plural(tgtSpans.length, 'changed phrase', 'changed phrases')}
                </span>
              </div>
            )}

            {tgt && (tgt.views > 0 || tgt.likes > 0 || tgt.retweets > 0 || tgt.replies > 0) && (
              <div className="aic-reach-strip">
                {reachPct > 0 && (
                  <div className="aic-reach-track" title={`Relative engagement in this case: ${reachPct}%`}>
                    <div className="aic-reach-bar" style={{ width: `${reachPct}%` }} />
                  </div>
                )}
                <div className="aic-inline-metrics">
                  {tgt.views > 0 && <span><b>{formatCompactNumber(tgt.views)}</b> {tx('views')}</span>}
                  {tgt.likes > 0 && <span><b>{formatCompactNumber(tgt.likes)}</b> {tx('likes')}</span>}
                  {tgt.retweets > 0 && <span><b>{formatCompactNumber(tgt.retweets)}</b> {tx('reposts')}</span>}
                  {tgt.replies > 0 && <span><b>{formatCompactNumber(tgt.replies)}</b> {tx('replies')}</span>}
                </div>
              </div>
            )}

            {tgt?.url && isValidHttpUrl(tgt.url) && !tgt.author.startsWith('Compte ') && (
              <div className="aic-sh-foot-meta">
                <a href={tgt.url} target="_blank" rel="noreferrer">
                  {tx('Original post')} <ExternalIcon />
                </a>
              </div>
            )}
          </article>
        </div>
      </div>

      {/* Bottom Route Strip (Case View DNA) */}
      <div className="aic-route-strip">
        <button
          type="button"
          className="aic-rt"
          disabled={!prev}
          onClick={() => prev && onSelectBridge(prev.id)}
        >
          <small>{tx('← Previous bridge')}</small>
          <span>{prev ? `${prev.sourceAuthor} → ${prev.targetAuthor}` : 'First link'}</span>
        </button>

        <div className="aic-rt-dots" role="navigation" aria-label={tx('Vigie’s links in this story')}>
          {model.bridges.map((b) => {
            const st = b.state;
            const isCur = b.id === bridge.id;
            return (
              <button
                key={b.id}
                type="button"
                className={`aic-rdot st-${st} ${b.relation === 'TWISTED_IT' ? 'twisted' : ''} ${isCur ? 'on' : ''}`}
                aria-label={`${b.sourceAuthor} to ${b.targetAuthor}, ${Math.round(b.confidence * 100)}%`}
                aria-current={isCur ? 'step' : undefined}
                title={`${b.sourceAuthor} → ${b.targetAuthor} (${Math.round(b.confidence * 100)}%)`}
                onClick={() => onSelectBridge(b.id)}
              />
            );
          })}
        </div>

        <button
          type="button"
          className="aic-rt next"
          disabled={!next}
          onClick={() => next && onSelectBridge(next.id)}
        >
          <small>{tx('Next bridge →')}</small>
          <span>{next ? `${next.sourceAuthor} → ${next.targetAuthor}` : 'Last link'}</span>
        </button>
      </div>
    </div>
  );
}

/* ── Community Note Benchmark Sheet ── */
function NoteBenchmarkSheet({
  model,
  onClose,
  onOpenDeterministicCase,
}: {
  model: AiRouteModel;
  onClose: () => void;
  onOpenDeterministicCase: (caseId: string) => void;
}) {
  const tx = useT();
  const noteSheetRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(noteSheetRef);

  return (
    <div
      ref={noteSheetRef}
      tabIndex={-1}
      className="aic-sheet state-consensus aic-sheet-note"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aic-note-title"
    >
      <div className="aic-sh-top">
        <span className="aic-sign tone-note">{tx('COMMUNITY NOTE BENCHMARK')}</span>
        {model.noteDelayHours != null && (
          <span className="aic-sh-lag">{tx('Appeared +')}{model.noteDelayHours.toFixed(1)}{tx('h after viral post')}</span>
        )}
        <button className="aic-x" onClick={onClose} aria-label={tx('Close Community Note benchmark')}>
          <CrossIcon size={15} />
        </button>
      </div>
      <div className="aic-note-body">
        <h2 id="aic-note-title">{tx('Community Note vs. Vigie’s links')}</h2>
        <p className="aic-sh-quote" lang={model.noteStop?.lang ?? 'fr'}>
          <Title text={model.noteText ?? ""} />
        </p>
        {model.noteStop?.translation && (
          <div className="aic-sh-trans">
            <b>{tx('English translation')}</b>
            <p>{model.noteStop.translation}</p>
          </div>
        )}
        <div className="aic-note-compare">
          <div>
            <b>{model.totalCaseSignals}</b>
            <span>{tx('Albert candidate bridges surfaced automatically')}</span>
          </div>
          <div>
            <b>{model.counts.twisted}</b>
            <span>{plural(model.counts.twisted, 'changed phrase', 'changed phrases')} {tx('highlighted')}</span>
          </div>
          <div>
            <b>{model.counts.consensus}</b>
            <span>{tx('links confirmed by separate volunteer groups')}</span>
          </div>
        </div>
        <div className="aic-note-foot">
          {model.noteSources.length > 0 && (
            <div className="aic-note-links">
              {tx('Cited sources:')}{' '}
              {model.noteSources.map((u, i) => (
                <Fragment key={u}>
                  {i > 0 && ' · '}
                  <a href={u} target="_blank" rel="noreferrer">
                    {domainOf(u)} <ExternalIcon />
                  </a>
                </Fragment>
              ))}
            </div>
          )}
          <button type="button" className="aic-btn primary" onClick={() => onOpenDeterministicCase(model.caseId)}>
            {tx('Compare in Case View ›')}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Main Exported Component: AiCaseView ── */
const AI_CASE_TOUR: TourStep[] = [
  { target: '.aic-stage-shell', title: 'What Vigie found for one story', body: 'Top line: the original sources. Bottom line: posts on X. Each line between them is a link Vigie found.' },
  { target: '.aic-head-stats', title: 'The numbers', body: 'How many links Vigie found for this story, and how many of those posts change the wording of their source.' },
  { target: '.aic-legend', title: 'What the lines mean', body: 'Colour says what kind of link: red, the post changed the wording; green, it corrects the claim. Dashed: no person has checked it yet. Click any line to compare the two posts.' },
  { target: '.aic-tb.primary', title: 'Watch it happen', body: 'Replay shows the sources, then Vigie’s search, then the posts, step by step.' },
];

const AI_CASE_SHEET_TOUR: TourStep[] = [
  { target: '.aic-sh-top', title: 'Which two posts', body: 'Where the link starts and ends, the kind of link, and the time between them.' },
  { target: '.aic-studio-hero', title: 'What Vigie thinks', body: 'Left: how sure it is. Middle: what Vigie’s two readings said and which framing tricks they spotted. Right: whether volunteers have checked it yet.' },
  { target: '.aic-compare-grid', title: 'Read both posts', body: 'Highlighted words are what changed. Use “Read full text” for the whole post and the link under each card for the original.' },
];

export function AiCaseView({
  initialCaseId,
  initialSignalId,
  userSubmissions = [],
  onOpenField,
  onOpenDeterministicCase,
  onOpenSwitchboard,
  onOpenSubmitter,
  plainTitle = false,
}: AiCaseViewProps) {
  const tx = useT();
  const [atlas, setAtlas] = useState<AiAtlasData | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [caseId, setCaseId] = useState<string>(initialCaseId || 'fr-006');
  const [graph, setGraph] = useState<CaseGraph | null>(null);
  const [showAll, setShowAll] = useState(false);

  const [vigieOn, setVigieOn] = useVigieSim();
  const [spotlightId, setSpotlightId] = useState<string | null>(initialSignalId ?? null);
  const [sheetBridgeId, setSheetBridgeId] = useState<string | null>(null);
  const [noteSheetOpen, setNoteSheetOpen] = useState(false);
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const [replayPhase, setReplayPhase] = useState<1 | 2 | 3 | 4>(4);
  const [isPaused, setIsPaused] = useState(true);
  const [vigieMood, setVigieMood] = useState<VigieMood>('curious');
  const [vigieText, setVigieText] = useState<string>('I connect sources and posts by what they say.');
  const [scale, setScale] = useState(1);
  const [scrollCue, setScrollCue] = useState<{ canRight: boolean; canLeft: boolean }>({
    canRight: false,
    canLeft: false,
  });

  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const scrubRef = useRef<HTMLInputElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const playedCaseRef = useRef<string | null>(null);
  const scaleRef = useRef(1);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  scaleRef.current = scale;

  const reduced = useMemo(() => reduceMotion(), []);

  // Sync incoming navigation props (e.g., jumping from AI Field -> specific case/signal)
  useEffect(() => {
    if (initialCaseId) setCaseId(initialCaseId);
  }, [initialCaseId]);

  useEffect(() => {
    if (initialSignalId) {
      setSpotlightId(initialSignalId);
    }
  }, [initialSignalId]);

  // Load and pseudonymise AI atlas data
  useEffect(() => {
    let live = true;
    Promise.all([
      fetch(assetUrl('/ai/ai_atlas.json')).then((r) => {
        if (!r.ok) throw new Error('missing');
        return r.json() as Promise<AiAtlasData>;
      }),
      fetchPublicXHandles(),
    ])
      .then(([rawAtlas, publicHandles]) => {
        if (!live) return;
        setAtlas(sanitizeAtlasForPrivacy(rawAtlas, publicHandles));
        setLoadState('ready');
      })
      .catch(() => {
        if (live) setLoadState('error');
      });
    return () => {
      live = false;
    };
  }, []);

  // Load optional deterministic CaseGraph for real URLs, titles, note citations & exact views
  useEffect(() => {
    if (!caseId) return;
    let live = true;
    fetch(assetUrl(`/exports/${caseId}.graph.json`))
      .then((r) => (r.ok ? r.json() : null))
      .then((g: CaseGraph | null) => {
        if (live) setGraph(g);
      })
      .catch(() => {
        if (live) setGraph(null);
      });
    return () => {
      live = false;
    };
  }, [caseId]);

  const model = useMemo<AiRouteModel | null>(() => {
    if (!atlas) return null;
    return buildAiRoute({
      atlas,
      caseId,
      graph,
      userSubmissions,
      showAll,
      vigieOn,
    });
  }, [atlas, caseId, graph, userSubmissions, showAll, vigieOn]);

  // Keep spotlight valid when case or filter changes
  useEffect(() => {
    if (!model) return;
    const valid = spotlightId && model.bridges.some((b) => b.id === spotlightId);
    if (!valid) {
      // If a brand-new user submission was added on this case, spotlight it!
      const liveSub = model.bridges.find((b) => b.isUserSubmission);
      setSpotlightId(liveSub?.id ?? model.defaultSpotlightId);
    }
  }, [model, spotlightId]);

  // Close sheet on case switch
  useEffect(() => {
    setSheetBridgeId(null);
    setNoteSheetOpen(false);
    setHoverKey(null);
  }, [caseId]);

  // Responsive fit: curated mode auto-fits width & height cleanly with zero right-edge cut-off at 1495px;
  // All-20 mode or narrow viewports preserve legible scale and reveal a crisp horizontal scroll cue.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || !model) return;
    let rafId = 0;
    const syncScroll = () => {
      const maxScroll = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
      const canRight = maxScroll > 14 && wrap.scrollLeft < maxScroll - 10;
      const canLeft = maxScroll > 14 && wrap.scrollLeft > 10;
      setScrollCue((prev) =>
        prev.canRight === canRight && prev.canLeft === canLeft ? prev : { canRight, canLeft }
      );
    };
    const fit = () => {
      const availH = Math.max(320, wrap.clientHeight - 8);
      const availW = Math.max(320, wrap.clientWidth - 6);
      const fitH = availH / model.height;
      const fitW = availW / model.width;
      const next = !showAll
        ? Math.max(0.76, Math.min(1.06, fitH, fitW))
        : Math.max(0.68, Math.min(1.06, fitH));
      setScale(next);
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(syncScroll);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    wrap.addEventListener('scroll', syncScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      wrap.removeEventListener('scroll', syncScroll);
    };
  }, [model, showAll]);

  // Hover focus dimming
  const keepSet = useMemo(() => {
    if (!hoverKey || !model || sheetBridgeId || noteSheetOpen) return null;
    return new Set([hoverKey, ...(model.connectedByStop[hoverKey] ?? [])]);
  }, [hoverKey, model, sheetBridgeId, noteSheetOpen]);

  const isDimmed = (id: string) => Boolean(keepSet && !keepSet.has(id));

  // Context-aware Vigie narration when hovering a wire or toggling Vigie Sim
  useEffect(() => {
    if (!model) return;
    if (hoverKey) {
      const br = model.bridges.find((b) => b.id === hoverKey);
      if (br) {
        if (br.relation === 'TWISTED_IT') {
          setVigieMood('twisted');
          setVigieText(`Framing twist (${Math.round(br.confidence * 100)}%) — click to compare spans.`);
        } else if (br.state === 'consensus') {
          setVigieMood('noted');
          setVigieText(`Simulated consensus: ${br.vigieK || 3} groups (${Math.round(br.confidence * 100)}%).`);
        } else if (br.state === 'contested') {
          setVigieMood('twisted');
          setVigieText(
            br.vigieStatus === 'sybil_blocked'
              ? 'Simulated raid collapsed 200 → 1.0.'
              : 'Primary & second AI disagreed — needs Switchboard tie-break.'
          );
        } else {
          setVigieMood('following');
          setVigieText(`I am ${Math.round(br.confidence * 100)}% sure about this link. Click it to compare both posts.`);
        }
      }
    } else if (vigieOn) {
      setVigieMood('noted');
      setVigieText('Simulation on: volunteers confirm links, and votes from fake accounts are blocked.');
    }
  }, [hoverKey, model, vigieOn]);

  /* ── Scrubbable 4-Phase GSAP Discovery Replay ── */
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const svg = svgRef.current;
    if (!stage || !svg || !model) return;

    const reduce = reduceMotion();
    const ctx = gsap.context(() => {
      const wireGroups = Array.from(svg.querySelectorAll<SVGGElement>('[data-wire-reveal]'));
      const scanLine = svg.querySelector<SVGLineElement>('[data-scanline]');
      const vigieEl = stage.querySelector<HTMLDivElement>('[data-vigie]');
      const firstX = model.sourceStops[0]?.x ?? 240;
      const lastX = model.noteStop?.x ?? model.targetStops[model.targetStops.length - 1]?.x ?? model.width - 200;
      const trackPos = { vx: firstX };

      const syncVigie = (progress: number) => {
        if (vigieEl) {
          gsap.set(vigieEl, { x: Math.max(120, Math.min(model.width - 330, trackPos.vx - 28)), y: model.axisY - 62 });
        }
        const phase: 1 | 2 | 3 | 4 = progress < 0.24 ? 1 : progress < 0.56 ? 2 : progress < 0.8 ? 3 : 4;
        setReplayPhase(phase);
        if (progress < 0.99) {
          if (phase === 1) {
            setVigieMood('curious');
            setVigieText('1 · First, the original sources appear on the top line.');
          } else if (phase === 2) {
            setVigieMood('following');
            setVigieText('2 · I look for posts that repeat them.');
          } else if (phase === 3) {
            setVigieMood(model.counts.twisted > 0 ? 'twisted' : 'following');
            setVigieText(
              model.counts.twisted > 0
                ? '3 · Posts arrive. Red marks where the wording changed.'
                : '3 · The posts that repeat them arrive on the bottom line.'
            );
          } else {
            setVigieMood('noted');
            setVigieText(
              vigieOn
                ? '4 · Volunteers confirm the strongest links (simulated).'
                : '4 · The Community Note only arrives later.'
            );
          }
        } else {
          setVigieMood(model.counts.consensus > 0 ? 'noted' : 'inviting');
          setVigieText('Click a line to compare the two posts side by side.');
        }
      };

      const tl = gsap.timeline({
        paused: true,
        defaults: { ease: 'power3.out' },
        onUpdate: () => {
          const p = tl.progress();
          syncVigie(p);
          if (scrubRef.current) scrubRef.current.value = String(Math.round(p * 1000));
        },
        onComplete: () => {
          setIsPaused(true);
          syncVigie(1);
        },
      });

      const safeFrom = (selector: string, vars: gsap.TweenVars, pos?: gsap.Position) => {
        const nodes = stage.querySelectorAll(selector);
        if (nodes.length > 0) tl.from(nodes, vars, pos);
      };

      // Phase 1 (0.00 -> 0.85s): Sources arrive + photo clip-path reveal
      tl.addLabel('sources', 0);
      safeFrom(
        '[data-src-station]',
        { scale: 0.72, opacity: 0, transformOrigin: '50% 50%', duration: 0.3, stagger: 0.08, ease: 'back.out(1.6)' },
        'sources'
      );
      safeFrom('[data-src-card]', { opacity: 0, y: 12, scale: 0.96, duration: 0.42, stagger: 0.09 }, 'sources+=0.06');
      safeFrom(
        '[data-src-card] .aic-thumb',
        { clipPath: 'inset(0 0 100% 0)', duration: 0.46, stagger: 0.08, ease: 'power3.out' },
        'sources+=0.14'
      );
      tl.to(trackPos, { vx: firstX + (lastX - firstX) * 0.25, duration: 0.75, ease: 'power1.inOut' }, 'sources');

      // Phase 2 (0.85 -> 2.05s): Albert bge-m3 scan line + probabilistic candidate wires draw
      tl.addLabel('scan', 0.82);
      if (scanLine) {
        tl.fromTo(
          scanLine,
          { attr: { x1: 96, x2: 96 }, opacity: 0 },
          { opacity: 0.75, duration: 0.14 },
          'scan'
        )
          .to(scanLine, { attr: { x1: model.width - 36, x2: model.width - 36 }, duration: 1.1, ease: 'power2.inOut' }, 'scan+=0.08')
          .to(scanLine, { opacity: 0, duration: 0.25 }, 'scan+=1.12');
      }

      wireGroups.forEach((g, idx) => {
        tl.fromTo(
          g,
          { clipPath: 'inset(0 0 100% 0)', opacity: 0.2 },
          {
            clipPath: 'inset(0 0 0% 0)',
            opacity: 1,
            duration: 0.62,
            ease: 'power2.inOut',
            clearProps: 'clipPath,opacity',
          },
          `scan+=${0.08 + Math.min(0.55, idx * 0.07)}`
        );
      });

      safeFrom(
        '[data-wire-pill]',
        { opacity: 0, scale: 0.9, duration: 0.34, stagger: { each: 0.06, from: 'start' } },
        'scan+=0.42'
      );
      tl.to(trackPos, { vx: firstX + (lastX - firstX) * 0.58, duration: 1.15, ease: 'power1.inOut' }, 'scan');

      // Phase 3 (2.00 -> 3.05s): Social posts arrive + numeric counters + yellow verbatim twist wipe
      tl.addLabel('posts', 1.92);
      safeFrom(
        '[data-tgt-station]',
        { scale: 0.72, opacity: 0, transformOrigin: '50% 50%', duration: 0.28, stagger: 0.06, ease: 'back.out(1.6)' },
        'posts'
      );
      safeFrom('[data-tgt-card]', { opacity: 0, y: -12, scale: 0.96, duration: 0.42, stagger: 0.07 }, 'posts+=0.05');
      safeFrom(
        '[data-tgt-card] .aic-thumb',
        { clipPath: 'inset(0 0 100% 0)', duration: 0.48, stagger: 0.08 },
        'posts+=0.14'
      );
      safeFrom(
        '[data-tgt-card] .aic-twist-mark',
        { backgroundSize: '0% 100%', duration: 0.42, stagger: 0.08, ease: 'power2.out', clearProps: 'backgroundSize' },
        'posts+=0.34'
      );
      tl.to(trackPos, { vx: firstX + (lastX - firstX) * 0.84, duration: 0.95, ease: 'power1.inOut' }, 'posts');

      stage.querySelectorAll<HTMLElement>('[data-tgt-card] [data-count]').forEach((el, idx) => {
        const end = Number(el.dataset.count ?? 0);
        if (!end) return;
        const counter = { v: 0 };
        tl.to(
          counter,
          {
            v: end,
            duration: 0.72,
            ease: 'power2.out',
            onUpdate: () => {
              el.textContent = formatCompactNumber(Math.round(counter.v));
            },
          },
          `posts+=${0.18 + Math.min(0.4, idx * 0.06)}`
        );
      });

      // Phase 4 (3.00 -> 3.75s): Vigie consensus wave + Sybil fracture + Community Note benchmark
      tl.addLabel('vigie', 2.94);
      safeFrom('[data-consensus-bead]', { opacity: 0, duration: 0.35, stagger: 0.06 }, 'vigie');
      safeFrom(
        '[data-fracture-badge]',
        { scale: 0.75, opacity: 0, transformOrigin: '50% 50%', duration: 0.32, stagger: 0.07 },
        'vigie+=0.06'
      );
      safeFrom('[data-note-cite]', { opacity: 0, duration: 0.4 }, 'vigie+=0.12');
      safeFrom('[data-note-card]', { opacity: 0, y: -10, scale: 0.96, duration: 0.4 }, 'vigie+=0.14');
      tl.to(trackPos, { vx: Math.min(lastX, firstX + 380), duration: 0.7, ease: 'power2.out' }, 'vigie');

      tlRef.current = tl;
      // the replay plays once per story; a rebuilt model for the same story (e.g. the volunteer
      // simulation switching) lands on the finished state instead of replaying behind an open sheet
      const sameStory = playedCaseRef.current === model.caseId;
      playedCaseRef.current = model.caseId;
      if (reduce || sameStory) {
        tl.progress(1).pause();
        setIsPaused(true);
        syncVigie(1);
      } else {
        setIsPaused(false);
        tl.play(0);
      }
    }, stage);

    return () => {
      ctx.revert();
      tlRef.current = null;
    };
  }, [model]);

  // Smoothly settle timeline if user interacts mid-replay (100% interruptible!)
  const settleReplay = useCallback(() => {
    const tl = tlRef.current;
    if (tl && tl.progress() < 0.99) {
      tl.progress(1).pause();
      setIsPaused(true);
    }
  }, []);

  const openBridgeSheet = useCallback(
    (bridgeId: string, triggerEl?: HTMLElement | null) => {
      settleReplay();
      if (triggerEl) lastTriggerRef.current = triggerEl;
      setNoteSheetOpen(false);
      setSpotlightId(bridgeId);
      setSheetBridgeId(bridgeId);
    },
    [settleReplay]
  );

  const openStopBridge = useCallback(
    (stop: AiRouteStop) => {
      if (!model) return;
      const firstId = stop.bridgeIds[0] ?? model.defaultSpotlightId;
      if (firstId) openBridgeSheet(firstId, document.activeElement as HTMLElement | null);
    },
    [model, openBridgeSheet]
  );

  const closeSheets = useCallback(() => {
    setSheetBridgeId(null);
    setNoteSheetOpen(false);
    lastTriggerRef.current?.focus?.({ preventScroll: true });
  }, []);

  // Keyboard shortcuts for open Transfer Sheet (Escape close, Left/Right step)
  useEffect(() => {
    if (!sheetBridgeId && !noteSheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSheets();
        return;
      }
      if (!sheetBridgeId || !model) return;
      const idx = model.bridges.findIndex((b) => b.id === sheetBridgeId);
      if (e.key === 'ArrowRight' && idx >= 0 && idx < model.bridges.length - 1) {
        e.preventDefault();
        const nextId = model.bridges[idx + 1].id;
        setSpotlightId(nextId);
        setSheetBridgeId(nextId);
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        e.preventDefault();
        const prevId = model.bridges[idx - 1].id;
        setSpotlightId(prevId);
        setSheetBridgeId(prevId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetBridgeId, noteSheetOpen, model, closeSheets]);

  const handleReplay = () => {
    setSheetBridgeId(null);
    setNoteSheetOpen(false);
    setHoverKey(null);
    const tl = tlRef.current;
    if (!tl) return;
    if (reduceMotion()) {
      tl.progress(1).pause();
      setIsPaused(true);
    } else {
      setIsPaused(false);
      tl.restart();
    }
  };

  const handlePauseToggle = () => {
    const tl = tlRef.current;
    if (!tl) return;
    if (tl.paused()) {
      if (tl.progress() >= 0.99) tl.restart();
      else tl.play();
      setIsPaused(false);
    } else {
      tl.pause();
      setIsPaused(true);
    }
  };

  const tour = useTour('ai-case', AI_CASE_TOUR, loadState === 'ready');
  const sheetTour = useTour('ai-case-sheet', AI_CASE_SHEET_TOUR, loadState === 'ready' && sheetBridgeId != null);

  /* Vigie: during a replay it rides the axis; at rest it waits in its dock with moves */
  const vigieHome = useRef<() => void>(() => {});
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => {
      const tl = tlRef.current;
      setPlaying(Boolean(tl && !tl.paused() && tl.progress() < 1));
    }, 250);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    if (!sheetBridgeId) vigieHome.current();
  }, [sheetBridgeId]);
  const vigieMoves: VigieMove[] = [];
  const twistBridge = model?.bridges.filter((b) => b.relation === 'TWISTED_IT').sort((a, b) => b.confidence - a.confidence)[0];
  if (twistBridge)
    vigieMoves.push({
      id: 'twist',
      label: 'Show me a changed wording',
      line: 'This post repeats its source but changes the words.',
      mood: 'twisted',
      run: () => {
        openBridgeSheet(twistBridge.id);
        return '.aic-sheet';
      },
    });
  const promoted = model?.bridges.find((b) => b.vigieStatus === 'promoted');
  if (promoted) {
    let simWas = vigieOn;
    vigieMoves.push({
      id: 'confirmed',
      label: 'Show me a confirmed link (simulated)',
      line: 'Separate groups of volunteers agreed on this one.',
      mood: 'noted',
      run: () => {
        simWas = vigieOn;
        setVigieOn(true);
        openBridgeSheet(promoted.id);
        return '.aic-sheet';
      },
      onHome: () => setVigieOn(simWas),
    });
  }
  vigieMoves.push({ id: 'replay', label: 'Replay', line: '', mood: 'following', stay: true, run: () => (handleReplay(), null) });

  if (loadState === 'loading') {
    return (
      <div className="aic-root aic-empty">
        <Vigie mood="following" size={64} />
        <p>{tx('Vigie is loading this story…')}</p>
      </div>
    );
  }

  if (loadState === 'error' || !atlas || !model) {
    return (
      <div className="aic-root aic-empty">
        <Vigie mood="twisted" size={64} />
        <p>{tx('Vigie could not load this story.')}</p>
        <button type="button" className="aic-btn primary" onClick={onOpenField}>
          {tx('Return to AI Field')}
        </button>
      </div>
    );
  }

  const activeSheetBridge = sheetBridgeId ? model.bridges.find((b) => b.id === sheetBridgeId) ?? null : null;
  const spotlightBridge = model.bridges.find((b) => b.id === spotlightId) ?? model.bridges[0] ?? null;

  return (
    <div className="aic-root">
      {/* ── Header Bar ── */}
      <header className="aic-head">
        <div className="aic-head-main">
          <h1>
            {plainTitle ? (
              <Title text={atlas.cases.find((c) => c.id === model.caseId)?.title ?? model.caseId} />
            ) : (
              <CaseTitlePicker
                value={model.caseId}
                options={atlas.cases.map((c) => ({ value: c.id, label: c.title }))}
                onChange={setCaseId}
              />
            )}
          </h1>
          <div className="aic-head-controls">
            <CaseLayerSwitch active="ai" onVerified={() => onOpenDeterministicCase(model.caseId)} onAi={() => {}} />
            <VigieDock
              id="case-vigie"
              inline
              resting={playing}
              line={sheetBridgeId ? 'Here it is. Close it when you are done.' : 'What I found for this story.'}
              mood={sheetBridgeId ? 'following' : 'inviting'}
              moves={vigieMoves}
              compact={Boolean(sheetBridgeId)}
              onReady={(api) => (vigieHome.current = api.home)}
            />

            <button type="button" className="aic-btn ghost" onClick={onOpenField}>
              <ArrowLeftIcon /> {tx('All Vigie links on the map')}
            </button>

            {onOpenSubmitter && (
              <button
                type="button"
                className="aic-btn"
                onClick={() => onOpenSubmitter(model.caseId)}
              >
                <PlusIcon /> {tx('Try your own post')}
              </button>
            )}

            {model.otherCaseSubmissionIds.length > 0 && (
              <button
                type="button"
                className="aic-btn live-jump"
                onClick={() => setCaseId(model.otherCaseSubmissionIds[0])}
              >
                {tx('Live input in')} {model.otherCaseSubmissionIds[0].replace('fr-', '')} ›
              </button>
            )}
          </div>
        </div>

        <div className="aic-head-stats">
          <div className="aic-stat-label">{tx('Links Vigie found')}</div>
          <strong>{model.bridges.length}</strong>
          <div className="aic-stat-sub">
            {tx(model.counts.twisted === 1 ? '{n} changes the wording' : '{n} change the wording', { n: model.counts.twisted })}
          </div>
        </div>
      </header>

      {/* ── Dual-Purpose Toolbar: Scrubbable Replay + 4-State Connection Sandbox ── */}
      <div className="aic-toolbar">
        <div className="aic-tb-group aic-replay-group">
          <button type="button" className="aic-tb primary" onClick={handleReplay}>
            <PlayIcon /> {tx('Replay')}
          </button>
          <button
            type="button"
            className="aic-tb icon-only"
            aria-label={isPaused ? 'Play discovery replay' : 'Pause discovery replay'}
            onClick={handlePauseToggle}
          >
            {isPaused ? <PlayIcon /> : <PauseIcon />}
          </button>
          <input
            ref={scrubRef}
            className="aic-scrub"
            type="range"
            min={0}
            max={1000}
            defaultValue={1000}
            aria-label={tx('Replay progress')}
            onInput={(e) => {
              const tl = tlRef.current;
              if (!tl) return;
              tl.pause();
              setIsPaused(true);
              tl.progress(Number((e.target as HTMLInputElement).value) / 1000);
            }}
          />
          <span className="aic-phase-badge">
            {tx(replayPhase === 1
              ? '1 · Sources'
              : replayPhase === 2
                ? '2 · Vigie searches'
                : replayPhase === 3
                  ? '3 · Posts'
                  : '4 · Volunteers')}
          </span>
          <button
            type="button"
            className={`aic-tb ${showAll ? 'active-ink' : ''}`}
            onClick={() => setShowAll((v) => !v)}
            title={tx('Show every link Vigie found, including the weak ones')}
          >
            {showAll ? tx('Show the main {n}', { n: model.bridges.length }) : tx('Show all {n}', { n: model.totalCaseSignals })}
          </button>
        </div>

        {/* Synchronized Vigie Sim toggle + Non-interactive 4-State Legend */}
        <div className="aic-tb-group aic-demo-bar">
          <button type="button" className="tour-help" onClick={() => (sheetBridgeId ? sheetTour.start() : tour.start())}>
            {tx('How to read this')}
          </button>
          <button
            type="button"
            aria-pressed={vigieOn}
            className={`aic-btn ${vigieOn ? 'active-note' : ''}`}
            onClick={() => setVigieOn((v) => !v)}
            title={tx('Simulate volunteers checking the links: real agreement confirms a link, fake-account votes are blocked')}
          >
            {tx('Simulate volunteers')}
          </button>
          {vigieOn && (
            <span className="aic-sim-banner" role="status">
              {tx('Simulation, not real volunteers')}
            </span>
          )}
          <div className="aic-legend" aria-label={tx('What the lines mean')}>
            {(['TWISTED_IT', 'CALLS_IT_OUT', 'SAME_STORY'] as const).map((k) => (
              <span key={k} className="aic-legend-item">
                <i className="aic-k-line" style={{ borderColor: KIND_COLOR[k] }} />
                <span>{tx(KIND_LABEL[k] ?? '')}</span>
              </span>
            ))}
            <span className="aic-legend-item">
              <i className="aic-k-line" style={{ borderColor: '#9C9C97' }} />
              <span>{tx('Same topic')}</span>
            </span>
            <span className="aic-legend-item">
              <i className="aic-k-line dashed" />
              <span>{tx('Not checked by a person yet')}</span>
            </span>
          </div>
        </div>
      </div>

      {/* ── Main Horizontal Transit Stage Shell ── */}
      <div className="aic-stage-shell">
        <div className="aic-wrap" ref={wrapRef}>
          <div className="aic-sizer" style={{ width: model.width * scale, height: model.height * scale }}>
            <div
              className="aic-stage"
              ref={stageRef}
              style={{ width: model.width, height: model.height, transform: `scale(${scale})` }}
            >
              {/* SVG Tracks, Corridor, Living Wires, Stations & Axis */}
              <svg
                ref={svgRef}
                className="aic-svg"
                width={model.width}
                height={model.height}
                viewBox={`0 0 ${model.width} ${model.height}`}
              >
                {/* Middle Probabilistic AI Field Band */}
                <rect
                  x={90}
                  y={model.bridgeBandTop}
                  width={model.width - 98}
                  height={model.bridgeBandBot - model.bridgeBandTop}
                  rx={6}
                  fill="#F6F6F3"
                  stroke="#DEDED9"
                  strokeWidth={1}
                />
                <line
                  x1={96}
                  y1={model.bridgeMidY}
                  x2={model.width - 14}
                  y2={model.bridgeMidY}
                  stroke="#DEDED9"
                  strokeWidth={1}
                  strokeDasharray="4 6"
                />
                <text x={model.width - 18} y={model.bridgeBandTop + 16} textAnchor="end" className="aic-corridor-caption">
                  {tx('MATCHED BY MEANING, NOT TIME ORDER')}
                </text>

                {/* Top Track Rail & Line Sign */}
                <line x1={90} y1={model.topLaneY} x2={model.width - 10} y2={model.topLaneY} stroke="#ECECE8" strokeWidth={2.5} />
                <rect x={4} y={model.topLaneY - 12} width={82} height={24} rx={4} fill="#1C1C1C" />
                <text x={45} y={model.topLaneY + 5} textAnchor="middle" className="aic-lane-sign sm">
                  PRESS &amp; DOCS
                </text>

                {/* Middle AI Field Line Sign */}
                <rect x={4} y={model.bridgeMidY - 12} width={82} height={24} rx={4} fill="#1C1C1C" />
                <text x={45} y={model.bridgeMidY + 5} textAnchor="middle" className="aic-lane-sign">
                  {tx('VIGIE’S LINKS')}
                </text>

                {/* Bottom Track Rail & Line Sign */}
                <line x1={90} y1={model.botLaneY} x2={model.width - 10} y2={model.botLaneY} stroke="#ECECE8" strokeWidth={2.5} />
                <rect x={4} y={model.botLaneY - 12} width={82} height={24} rx={4} fill="#1C1C1C" />
                <text x={45} y={model.botLaneY + 5} textAnchor="middle" className="aic-lane-sign">
                  {tx('X / POSTS')}
                </text>

                {/* Bottom Time Axis */}
                <line x1={90} y1={model.axisY} x2={model.width - 14} y2={model.axisY} stroke="#DEDED9" strokeWidth={1.5} />
                {model.targetStops.map((st) => (
                  <g key={`ax:${st.id}`}>
                    <line x1={st.x} y1={model.axisY - 4} x2={st.x} y2={model.axisY + 4} stroke="#9C9C97" strokeWidth={1.5} />
                    <text x={st.x} y={model.axisY + 19} textAnchor="middle" className="aic-axis-txt">
                      {formatAxisUtc(st.timeMs, st.dateOnly)}
                    </text>
                  </g>
                ))}
                {model.noteStop && (
                  <g>
                    <line
                      x1={model.noteStop.x}
                      y1={model.axisY - 4}
                      x2={model.noteStop.x}
                      y2={model.axisY + 4}
                      stroke="#12925F"
                      strokeWidth={2}
                    />
                    <text x={model.noteStop.x} y={model.axisY + 19} textAnchor="middle" className="aic-axis-txt note">
                      {model.noteDelayHours != null ? `Note +${model.noteDelayHours.toFixed(1)}h` : tx('Community Note')}
                    </text>
                  </g>
                )}

                {/* Albert Discovery Scan Line (visible during Phase 2 replay) */}
                <line
                  data-scanline
                  x1={118}
                  y1={model.bridgeBandTop}
                  x2={118}
                  y2={model.bridgeBandBot}
                  stroke="#1C1C1C"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  opacity={0}
                />

                {/* Deterministic Note Citations (dotted Note Green benchmark line + clear label) */}
                {model.noteCitations.map((c) => (
                  <path
                    key={`nc:${c.fromId}`}
                    data-note-cite
                    className={isDimmed(c.fromId) ? 'aic-dim' : ''}
                    d={c.d}
                    fill="none"
                    stroke="#12925F"
                    strokeWidth={2.5}
                    strokeDasharray="2 7"
                    strokeLinecap="round"
                    opacity={0.78}
                  />
                ))}
                {model.noteCitations.length > 0 && model.noteStop && (
                  <g
                    data-note-cite
                    transform={`translate(${model.noteStop.x}, ${model.bridgeBandBot - 22})`}
                    pointerEvents="none"
                  >
                    <rect x={-52} y={-10} width={104} height={18} rx={4} fill="#E7F5EE" stroke="#12925F" strokeWidth={1} />
                    <text y={3} textAnchor="middle" className="aic-note-cite-txt">
                      {model.noteSources.length > model.noteCitations.length
                        ? tx('Cited ({a}/{b})', { a: model.noteCitations.length, b: model.noteSources.length })
                        : tx('Cited by Note')}
                    </text>
                  </g>
                )}

                {/* Living Probabilistic Wires */}
                {model.bridges.map((br) => {
                  const isSpot = br.id === spotlightBridge?.id;
                  const eff = resolveBridgeView(br);
                  const dim = isDimmed(br.id);
                  const shifted = Math.hypot(br.pillX - br.curveX, br.pillY - br.curveY) > 12;

                  return (
                    <g
                      key={br.id}
                      data-wire-reveal={br.id}
                      className={`aic-bridge-g st-${eff.state} ${isSpot ? 'is-spotlight' : ''} ${dim ? 'aic-dim' : ''}`}
                      onMouseEnter={() => setHoverKey(br.id)}
                      onMouseLeave={() => setHoverKey(null)}
                    >
                      {/* Invisible wide hit-area so clicking anywhere along the curve opens the sheet */}
                      <path
                        d={br.d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={22}
                        className="aic-wire-hit"
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect ${eff.confidencePct}% ${eff.badgeText} bridge from ${br.sourceAuthor} to ${br.targetAuthor}`}
                        onClick={() => openBridgeSheet(br.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openBridgeSheet(br.id);
                          }
                        }}
                      />

                      {/* Subtle leader tick if de-overlapped pill sits slightly off curve */}
                      {shifted && (
                        <line
                          x1={br.curveX}
                          y1={br.curveY}
                          x2={br.pillX}
                          y2={br.pillY}
                          stroke={KIND_COLOR[br.relation] ?? '#9C9C97'}
                          strokeWidth={1.2}
                          strokeDasharray="2 3"
                          opacity={0.7}
                          pointerEvents="none"
                        />
                      )}

                      {/* One line per link: colour = kind of link, dashed = no person has checked it yet */}
                      <path
                        data-wire-main={br.id}
                        d={br.d}
                        fill="none"
                        stroke={KIND_COLOR[br.relation] ?? '#9C9C97'}
                        strokeWidth={eff.state === 'consensus' ? (isSpot ? 5 : 4) : isSpot ? 3.8 : 2.8}
                        strokeDasharray={eff.state === 'consensus' ? undefined : '9 6'}
                        strokeLinecap="round"
                        pointerEvents="none"
                      />
                    </g>
                  );
                })}

                {/* Top Source Stems & Stations */}
                {model.sourceStops.map((st) => (
                  <g
                    key={`sst:${st.id}`}
                    data-src-station={st.id}
                    className={`aic-station ${isDimmed(st.id) ? 'aic-dim' : ''}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`Inspect source ${st.displayAuthor}`}
                    onClick={() => openStopBridge(st)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openStopBridge(st);
                      }
                    }}
                    onMouseEnter={() => setHoverKey(st.id)}
                    onMouseLeave={() => setHoverKey(null)}
                  >
                    <line x1={st.x} y1={st.y - 12} x2={st.x} y2={st.y - 22} stroke="#1C1C1C" strokeWidth={1.6} />
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r={12}
                      fill={st.isUserSubmission ? '#12925F' : '#FFFFFF'}
                      stroke={st.isUserSubmission ? '#12925F' : '#1C1C1C'}
                      strokeWidth={4}
                    />
                    {st.isUserSubmission && <circle cx={st.x} cy={st.y} r={4.5} fill="#FFFFFF" />}
                  </g>
                ))}

                {/* Bottom Target Stems & Stations */}
                {model.targetStops.map((st) => (
                  <g
                    key={`tst:${st.id}`}
                    data-tgt-station={st.id}
                    className={`aic-station ${isDimmed(st.id) ? 'aic-dim' : ''}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`Inspect social post by ${st.displayAuthor}`}
                    onClick={() => openStopBridge(st)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openStopBridge(st);
                      }
                    }}
                    onMouseEnter={() => setHoverKey(st.id)}
                    onMouseLeave={() => setHoverKey(null)}
                  >
                    <line x1={st.x} y1={st.y + 12} x2={st.x} y2={st.y + 22} stroke="#1C1C1C" strokeWidth={1.6} />
                    <circle
                      cx={st.x}
                      cy={st.y}
                      r={12}
                      fill={st.noted ? '#1C1C1C' : st.isUserSubmission ? '#12925F' : '#FFFFFF'}
                      stroke={st.twistedSpans.length > 0 ? '#D7261E' : st.isUserSubmission ? '#12925F' : '#1C1C1C'}
                      strokeWidth={4}
                    />
                  </g>
                ))}

                {/* Community Note Benchmark Station */}
                {model.noteStop && (
                  <g
                    className="aic-station"
                    tabIndex={0}
                    role="button"
                    aria-label={tx('Inspect Community Note benchmark')}
                    onClick={() => {
                      settleReplay();
                      setSheetBridgeId(null);
                      setNoteSheetOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        settleReplay();
                        setSheetBridgeId(null);
                        setNoteSheetOpen(true);
                      }
                    }}
                  >
                    <line
                      x1={model.noteStop.x}
                      y1={model.noteStop.y + 12}
                      x2={model.noteStop.x}
                      y2={model.noteStop.y + 22}
                      stroke="#12925F"
                      strokeWidth={2}
                    />
                    <circle cx={model.noteStop.x} cy={model.noteStop.y} r={13} fill="#12925F" />
                    <path
                      d={`M ${model.noteStop.x - 5.5} ${model.noteStop.y} l 4 4 l 7 -8`}
                      stroke="#FFFFFF"
                      strokeWidth={2.6}
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                )}
              </svg>

              {/* Middle Corridor Radial Score Capsules */}
              {model.bridges.map((br) => {
                const isSpot = br.id === spotlightBridge?.id;
                const eff = resolveBridgeView(br);
                const dim = isDimmed(br.id);
                const ringCirc = 59.69;
                const pctClamped = Math.max(0, Math.min(100, eff.confidencePct));
                const dashOffset = Number((ringCirc * (1 - pctClamped / 100)).toFixed(2));

                const ringColor = KIND_COLOR[br.relation] ?? '#9C9C97';
                const tagTone = KIND_TONE[br.relation] ?? 'muted';
                const pillTag = KIND_LABEL[br.relation] ? tx(KIND_LABEL[br.relation]!) : null;

                return (
                  <button
                    key={`pill:${br.id}`}
                    type="button"
                    data-wire-pill={br.id}
                    aria-label={`${eff.confidencePct}% ${pillTag ?? 'topic match'}, ${br.sourceAuthor} to ${br.targetAuthor}`}
                    className={`aic-wire-pill st-${eff.state} ${isSpot ? 'is-spotlight' : ''} ${dim ? 'aic-dim' : ''}`}
                    style={{ left: br.pillX, top: br.pillY }}
                    onClick={(e) => openBridgeSheet(br.id, e.currentTarget)}
                    onMouseEnter={() => setHoverKey(br.id)}
                    onMouseLeave={() => setHoverKey(null)}
                  >
                    <svg className="aic-wp-ring" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
                      <circle cx="13" cy="13" r="9.5" fill="none" stroke="#ECECE8" strokeWidth="3" />
                      <circle
                        cx="13"
                        cy="13"
                        r="9.5"
                        fill="none"
                        stroke={ringColor}
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={dashOffset}
                        transform="rotate(-90 13 13)"
                      />
                    </svg>
                    <b className="aic-wp-pct">{eff.confidencePct}%</b>
                    {pillTag && (
                      <span className={`aic-wp-tag tone-${tagTone}`}>
                        {eff.state === 'consensus' && <CheckIcon size={10} />}
                        {pillTag}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Top-Track Source Cards */}
              {model.sourceStops.map((st) => (
                <SourceCard
                  key={st.id}
                  model={model}
                  stop={st}
                  dim={isDimmed(st.id)}
                  onClick={() => openStopBridge(st)}
                  onHover={setHoverKey}
                />
              ))}

              {/* Bottom-Track Social Post Cards */}
              {model.targetStops.map((st) => (
                <TargetCard
                  key={st.id}
                  model={model}
                  stop={st}
                  dim={isDimmed(st.id)}
                  isSpotlightTarget={spotlightBridge?.targetId === st.id}
                  onClick={() => openStopBridge(st)}
                  onHover={setHoverKey}
                />
              ))}

              {/* Community Note Benchmark Card */}
              {model.noteStop && (
                <div
                  className="aic-card aic-note-card"
                  data-note-card
                  style={{
                    left: cardLeftPos(model.width, model.noteStop.x, model.noteStop.cardWidth),
                    top: model.noteStop.y + 22,
                    width: model.noteStop.cardWidth,
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={tx('Open Community Note benchmark')}
                  onClick={() => {
                    settleReplay();
                    setSheetBridgeId(null);
                    setNoteSheetOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      settleReplay();
                      setSheetBridgeId(null);
                      setNoteSheetOpen(true);
                    }
                  }}
                >
                  <div className="aic-card-surface">
                    <div className="aic-nh">
                      <span>{tx('COMMUNITY NOTE')}</span>
                      <span>{model.noteDelayHours != null ? `+${model.noteDelayHours.toFixed(1)}h` : 'BENCHMARK'}</span>
                    </div>
                    <div className="aic-cb">
                      <p className="aic-note-copy" lang={model.noteStop.lang}>
                        <Title text={model.noteText ?? ""} />
                      </p>
                      <div className="aic-note-foot-mini">
                        {tx('Cites')} {model.noteSources.length} {plural(model.noteSources.length, 'source', 'sources')} · Compare ›
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Vigie Mascot riding along the bottom timeline axis */}
              <div className={`aic-vigie ${playing ? '' : 'resting'}`} data-vigie aria-live="polite" aria-hidden={!playing}>
                <Vigie mood={vigieMood} size={64} />
                <div className="aic-vigie-say">
                  {vigieText}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Crisp horizontal scroll cue when All 20 mode or narrow viewport exceeds width */}
        {scrollCue.canRight && !activeSheetBridge && !noteSheetOpen && (
          <button
            type="button"
            className="aic-scroll-cue"
            onClick={() => {
              const wrap = wrapRef.current;
              if (!wrap) return;
              wrap.scrollBy({ left: Math.max(320, wrap.clientWidth * 0.6), behavior: reduced ? 'auto' : 'smooth' });
            }}
          >
            {tx('Scroll timeline →')}
          </button>
        )}

        {/* Wide Horizontal Transfer Sheet Overlay (100% native resolution, never clipped by horizontal scroll) */}
        {(activeSheetBridge || noteSheetOpen) && (
          <div
            className="aic-overlay"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeSheets();
            }}
          >
            {activeSheetBridge && (
              <TransferSheet
                model={model}
                bridge={activeSheetBridge}
                reduced={reduced}
                onSelectBridge={(id) => {
                  setSpotlightId(id);
                  setSheetBridgeId(id);
                }}
                onClose={closeSheets}
                onOpenSwitchboard={onOpenSwitchboard}
                onOpenDeterministicCase={onOpenDeterministicCase}
              />
            )}
            {noteSheetOpen && (
              <NoteBenchmarkSheet
                model={model}
                onClose={closeSheets}
                onOpenDeterministicCase={onOpenDeterministicCase}
              />
            )}
          </div>
        )}
      </div>
      {tour.layer}
      {sheetTour.layer}
    </div>
  );
}
