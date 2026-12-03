import { useLang, usePostText, useT } from '../../i18n/i18n';
import { Title, TranslatedTag } from '../../i18n/PostTranslation';
import { Fragment, useEffect, useState } from 'react';
import {
  formatEditorialTimeGap,
  formatShortUtc,
  humanizeFramingShift,
} from '../../aifield/buildAiRoute';
import { postUrlFor, usePostUrls } from '../../aifield/postUrls';
import type { AiCaseMeta, AiPlatform, AiPostLite, AiSignalItem, AiStamp, AiVerificationState } from '../../aifield/types';
import { VolunteerCheck } from './VolunteerCheck';
import { linkStatus, STATUS_SHORT } from '../../aifield/linkStatus';
import { assetUrl } from '../../assetUrl';
import './compareSheet.css';

/* One link the AI suggests, read like Case View's Compare sheet:
   a plain sentence, the two texts side by side in full, a link to each original, and how sure Vigie is. */

interface Props {
  signal: AiSignalItem;
  postA: AiPostLite | undefined;
  postB: AiPostLite | undefined;
  caseMeta: AiCaseMeta | undefined;
  state: AiVerificationState;
  stepIndex: number;
  stepTotal: number;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onOpenStory: () => void;
  onOpenAiCase: () => void;
  onOpenSwitchboard: () => void;
  onClose: () => void;
}

const KIND: Record<AiStamp, { tag: string; tone: 'cut' | 'note' | 'ink' | 'muted'; sentence: (a: string, b: string) => string }> = {
  TWISTED_IT: { tag: 'Wording changed', tone: 'cut', sentence: (a, b) => `${b} repeats ${a}, but changes the wording.` },
  CALLS_IT_OUT: { tag: 'Calls out', tone: 'note', sentence: (a, b) => `${b} pushes back on what ${a} says.` },
  SAME_STORY: { tag: 'Same story', tone: 'ink', sentence: (a, b) => `${b} tells the same story as ${a}.` },
  UNLABELED: { tag: 'Same topic', tone: 'muted', sentence: (a, b) => `${b} talks about the same topic as ${a}.` },
  UNRELATED: { tag: 'Probably not linked', tone: 'muted', sentence: () => 'Vigie thinks these two are probably not linked.' },
};

const PLATFORM_NAME: Record<AiPlatform, string> = { web: 'Article', x: 'Post on X', telegram: 'Telegram post' };
const OPEN_LABEL: Record<AiPlatform, string> = { web: 'Open the article', x: 'Open on X', telegram: 'Open on Telegram' };

function who(author: string, platform: AiPlatform): string {
  if (platform === 'web') return author.replace(/^www\./i, '');
  if (platform === 'x' && !author.startsWith('Compte ') && !author.startsWith('@')) return `@${author}`;
  return author;
}

function when(iso: string | null | undefined): string {
  if (!iso) return 'Undated';
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 'Undated' : formatShortUtc(ms, iso.endsWith('T00:00:00Z'));
}

function highlight(text: string, spans: string[]) {
  const clean = spans.map((s) => s.trim()).filter((s) => s.length >= 2);
  if (!clean.length) return text;
  const re = new RegExp(`(${clean.sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return text.split(re).map((part, i) =>
    clean.some((s) => s.toLowerCase() === part.toLowerCase()) ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>
  );
}

function Side({ post, author, platform, spans, url, fallbackMetrics }: {
  post: AiPostLite | undefined;
  author: string;
  platform: AiPlatform;
  spans: string[];
  url: string | null;
  fallbackMetrics?: { likes: number; retweets: number; views: number };
}) {
  const tx = useT();
  const [broken, setBroken] = useState(false);
  const [open, setOpen] = useState(false);
  const [orig, setOrig] = useState(false);
  const { lang } = useLang();
  const tr = usePostText(post?.text);
  const translated = Boolean(tr.from) && !orig;
  const text = (translated ? tr.shown : post?.text ?? '').replace(/\s+\n/g, '\n').trim();
  const long = text.length > 220;
  const img = post?.image && !broken ? post.image : null;
  const likes = post?.likes || fallbackMetrics?.likes || 0;
  const reposts = post?.retweets || fallbackMetrics?.retweets || 0;
  const views = post?.views || fallbackMetrics?.views || 0;
  const numbers = [
    views ? `${views.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')} ${tx('views')}` : '',
    likes ? `${likes.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')} ${tx('likes')}` : '',
    reposts ? `${reposts.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US')} ${tx('reposts')}` : '',
  ].filter(Boolean);
  const alias = author.startsWith('Compte ');
  return (
    <section className={`cs-side plat-${platform}`}>
      <div className="cs-who">
        <span className="cs-plat">{PLATFORM_NAME[platform]}</span>
        <strong>{who(author, platform)}</strong>
        {alias && <span className="cs-alias" title={tx('Accounts under 10k followers are shown under an alias')}>{tx('alias')}</span>}
        <span className="cs-when">{when(post?.createdIso)}</span>
      </div>
      <div className={`cs-read ${long && !open ? 'short' : ''}`}>
        {img && <img src={assetUrl(img)} alt="" loading="lazy" onError={() => setBroken(true)} />}
        <p lang={translated ? lang : 'fr'}>{text ? (translated ? text : highlight(text, spans)) : tx('The text of this post was not saved.')}</p>
      </div>
      {tr.from && (
        <span className="tl-row">
          <TranslatedTag from={tr.from} />
          <button type="button" className="tl-orig" onClick={() => setOrig((v) => !v)}>
            {orig ? tx('See translation') : tx('See original')}
          </button>
        </span>
      )}
      {long && (
        <button type="button" className="cs-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {tx(open ? 'Show less' : 'Show more')}
        </button>
      )}
      <div className="cs-side-foot">
        {numbers.length > 0 && <span className="cs-numbers">{numbers.join(' · ')}</span>}
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer">
            {OPEN_LABEL[platform]} ↗
          </a>
        ) : (
          <span className="cs-nolink">{alias ? 'Link hidden to protect a small account' : 'No link saved'}</span>
        )}
      </div>
    </section>
  );
}

export function AiCompareSheet({
  signal,
  postA,
  postB,
  caseMeta,
  state,
  stepIndex,
  stepTotal,
  onPrev,
  onNext,
  onOpenStory,
  onOpenAiCase,
  onOpenSwitchboard,
  onClose,
}: Props) {
  const tx = useT();
  const urls = usePostUrls();
  const [why, setWhy] = useState(false);
  useEffect(() => setWhy(false), [signal.id]);

  const a = who(signal.sourceAuthor, signal.sourcePlatform);
  const b = who(signal.targetAuthor, signal.targetPlatform);
  const kind = KIND[signal.relation] ?? KIND.UNLABELED;
  const detail = humanizeFramingShift(signal.framingShift, a, b);
  const gap = formatEditorialTimeGap(postA?.createdIso, postB?.createdIso, signal.deltaTMs);
  const pct = Math.round(signal.confidence * 100);
  const status = linkStatus(state, signal.vigieStatus);
  const stateLabel = tx(STATUS_SHORT[status]);
  const storyNum = caseMeta?.num ?? signal.caseId.replace('fr-', '');
  // confirmed or blocked by volunteers: show how, before the texts
  const settled = status === 'confirmed' || status === 'blocked';
  // when Vigie's two readings disagree, the sheet does not claim either one in its tag
  const tagText = status === 'split' ? 'Two readings' : kind.tag;
  const tagTone = status === 'split' ? 'muted' : kind.tone;

  return (
    <aside className={`cs-sheet tone-${tagTone}`} role="dialog" aria-labelledby="cs-title">
      <header className="cs-head">
        <span className={`cs-tag ${tagTone}`}>{tagText}</span>
        <button type="button" className="cs-story" onClick={onOpenStory} title={tx('See every link in this story')}>
          {tx('Story')} {storyNum} · <span>{caseMeta?.title ? <Title text={caseMeta.title} /> : signal.caseId}</span>
        </button>
        <button type="button" className="cs-x" onClick={onClose} aria-label={tx('Close')}>
          ✕
        </button>
      </header>

      <div key={signal.id} className="cs-body">
        <h2 id="cs-title">{status === 'split' ? `${b} is linked to ${a}, but Vigie read the link two ways.` : kind.sentence(a, b)}</h2>
        {detail && <p className="cs-detail">{detail}</p>}
        {settled && <VolunteerCheck signal={signal} status={status} />}

        <div className="cs-pair">
          <Side
            post={postA}
            author={signal.sourceAuthor}
            platform={signal.sourcePlatform}
            spans={[]}
            url={postUrlFor(signal.sourceId, signal.sourceAuthor, urls)}
          />
          <div className="cs-gap" aria-hidden="true">
            <span>→</span>
            {gap && <small>{gap.label}</small>}
          </div>
          <Side
            post={postB}
            author={signal.targetAuthor}
            platform={signal.targetPlatform}
            spans={signal.twistedSpans}
            url={postUrlFor(signal.targetId, signal.targetAuthor, urls)}
            fallbackMetrics={{ likes: signal.likes, retweets: signal.retweets, views: signal.views }}
          />
        </div>
        {signal.twistedSpans.length > 0 && <p className="cs-hl-key"><mark>{tx('Highlighted')}</mark> {tx('words the post changed or added.')}</p>}

        <div className="cs-sure">
          <span className="cs-sure-label">{tx('How sure is Vigie?')}</span>
          <span className="cs-bar" aria-hidden="true">
            <i style={{ width: `${pct}%` }} />
          </span>
          <b>{pct}%</b>
          <span className={`cs-state st-${state}`}>{stateLabel}</span>
          <button type="button" className="cs-why" aria-expanded={why} onClick={() => setWhy((v) => !v)}>
            {tx('What does this mean?')}
          </button>
        </div>
        {!settled && <VolunteerCheck signal={signal} status={status} />}
        {why && (
          <div className="cs-why-box">
            <p>{tx('Vigie compares what the two texts say, not just their words. The percentage is how sure it is that they are about the same claim.')}</p>
            <p>{tx('Under 45%: too weak, it is not shown to people. 45–80%: likely, a person should check. Above 80%: strong.')}</p>
            <p>{tx('Vigie never says what is true or false. People check each link, and a link is only confirmed when enough separate groups of volunteers, invited through different chains, agree.')}</p>
            {signal.disputed && <p>{tx('Here Vigie’s two readings of the link did not agree, so it needs a person even more.')}</p>}
          </div>
        )}
      </div>

      <footer className="cs-foot">
        <button type="button" className="cs-step" disabled={!onPrev} onClick={() => onPrev?.()}>
          {tx('‹ Previous')}
        </button>
        <span className="cs-count">
          {tx('Link')} {stepIndex + 1} {tx('of')} {stepTotal}
        </span>
        <button type="button" className="cs-step" disabled={!onNext} onClick={() => onNext?.()}>
          {tx('Next ›')}
        </button>
        <span className="cs-foot-gap" />
        <button type="button" className="cs-btn" onClick={onOpenSwitchboard}>
          {tx('Check it in Switchboard')}
        </button>
        <button type="button" className="cs-btn primary" onClick={onOpenAiCase}>
          {tx('Open what Vigie found ›')}
        </button>
      </footer>
    </aside>
  );
}
