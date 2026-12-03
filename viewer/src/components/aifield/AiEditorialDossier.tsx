import { useT } from '../../i18n/i18n';
import { Title } from '../../i18n/PostTranslation';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  semanticBadgeFor,
  VERIFICATION_STATE_META,
} from '../../aifield/buildAiRoute';
import { deriveVerificationState } from '../../aifield/physics';
import { isValidHttpUrl } from '../../aifield/privacy';
import { assetUrl } from '../../assetUrl';
import { AiCompareSheet } from './AiCompareSheet';
import type {
  AiAtlasData,
  AiCaseMeta,
  AiPlatform,
  AiPostLite,
  AiSignalItem,
  AiUserSubmission,
} from '../../aifield/types';

export interface AiEditorialDossierProps {
  atlas: AiAtlasData;
  focus: { kind: 'case'; id: string } | { kind: 'signal'; id: string } | { kind: 'submission'; id: string };
  visibleSignals: AiSignalItem[];
  userSubmissions?: AiUserSubmission[];
  postMap: Map<string, AiPostLite>;
  caseMap: Map<string, AiCaseMeta>;
  vigieOn: boolean;
  grayLow: number;
  grayHigh: number;
  onSelectSignal: (signalId: string) => void;
  onSelectCase: (caseId: string) => void;
  onRemoveSubmission?: (id: string) => void;
  onClose: () => void;
  onOpenCase: (caseId: string) => void;
  onOpenAiCase: (caseId: string, signalId?: string) => void;
  onOpenSwitchboard: () => void;
}

function avatarLabel(author: string): string {
  const alias = author.match(/#\s?(\d+)$/);
  if (alias) return `#${alias[1]}`;
  const clean = author.replace(/^@/, '').replace(/^www\./, '');
  return clean.slice(0, 2).toUpperCase() || '??';
}

function displayAuthor(author: string, platform: AiPlatform): string {
  if (platform === 'web') return author.replace(/^www\./i, '');
  if (platform === 'x') {
    if (author.startsWith('Compte ') || author.startsWith('@')) return author;
    return `@${author}`;
  }
  return author;
}

function fmtDelayHours(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 48) return `${Math.round(hours * 10) / 10}h`;
  return `${Math.round((hours / 24) * 10) / 10}d`;
}

function editorialRank(s: AiSignalItem): number {
  if (s.relation === 'TWISTED_IT') return 0;
  if (s.relation === 'CALLS_IT_OUT') return 1;
  if (s.disputed) return 2;
  if (s.relation === 'SAME_STORY') return 3;
  if (s.relation === 'UNLABELED') return 4;
  return 5;
}

function sortSignalsEditorial(signals: AiSignalItem[]): AiSignalItem[] {
  return signals.slice().sort((a, b) => {
    const r = editorialRank(a) - editorialRank(b);
    if (r !== 0) return r;
    if (b.impactScore !== a.impactScore) return b.impactScore - a.impactScore;
    if (b.confidence !== a.confidence) return b.confidence - a.confidence;
    return a.id.localeCompare(b.id);
  });
}

/** Safe React highlighting for verbatim twistedSpans (zero dangerouslySetInnerHTML). */
function renderHighlightedText(text: string, spans: string[]): React.ReactNode {
  if (!text) return 'Text unavailable.';
  const cleanSpans = spans.map((s) => s.trim()).filter((s) => s.length >= 2);
  if (!cleanSpans.length) return text;

  const escaped = cleanSpans
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(re);

  return parts.map((part, idx) => {
    const isHit = cleanSpans.some((sp) => sp.toLowerCase() === part.toLowerCase());
    if (!isHit) return <Fragment key={idx}>{part}</Fragment>;
    return (
      <mark key={idx} className="af-hl">
        {part}
      </mark>
    );
  });
}

export function AiEditorialDossier({
  atlas,
  focus,
  visibleSignals,
  userSubmissions = [],
  postMap,
  caseMap,
  vigieOn,
  grayLow,
  grayHigh,
  onSelectSignal,
  onSelectCase,
  onRemoveSubmission,
  onClose,
  onOpenCase,
  onOpenAiCase,
  onOpenSwitchboard,
}: AiEditorialDossierProps): JSX.Element | null {
  const tx = useT();
  const deckRef = useRef<HTMLElement>(null);
  const [expandedNote, setExpandedNote] = useState(false);
  const [brokenImgs, setBrokenImgs] = useState<Set<string>>(() => new Set());

  const handleImgError = (src: string) => {
    setBrokenImgs((prev) => {
      if (prev.has(src)) return prev;
      const next = new Set(prev);
      next.add(src);
      return next;
    });
  };

  useEffect(() => {
    setExpandedNote(false);
  }, [focus.kind, focus.id]);

  const signalById = useMemo(
    () => new Map(atlas.signals.map((s) => [s.id, s])),
    [atlas.signals]
  );

  const activeSignal = focus.kind === 'signal' ? signalById.get(focus.id) : undefined;
  const activeCase =
    focus.kind === 'case'
      ? caseMap.get(focus.id)
      : activeSignal
        ? caseMap.get(activeSignal.caseId)
        : undefined;

  const storySignalList = useMemo(() => {
    const cid = activeCase?.id ?? activeSignal?.caseId;
    if (!cid) return [];
    const visInCase = visibleSignals.filter((s) => s.caseId === cid);
    if (visInCase.length > 0 && (!activeSignal || visInCase.some((s) => s.id === activeSignal.id))) {
      return sortSignalsEditorial(visInCase);
    }
    const allInCase = atlas.signals.filter((s) => s.caseId === cid);
    const nonUnrelated = allInCase.filter(
      (s) => s.relation !== 'UNRELATED' || s.id === activeSignal?.id
    );
    return sortSignalsEditorial(nonUnrelated.length > 0 ? nonUnrelated : allInCase);
  }, [activeCase?.id, activeSignal, visibleSignals, atlas.signals]);

  const stepIndex = activeSignal ? storySignalList.findIndex((s) => s.id === activeSignal.id) : -1;
  const prevSignal = stepIndex > 0 ? storySignalList[stepIndex - 1] : null;
  const nextSignal =
    stepIndex >= 0 && stepIndex < storySignalList.length - 1
      ? storySignalList[stepIndex + 1]
      : null;

  // Keyboard support: ArrowLeft / ArrowRight step links whenever signal deck is open (outside text inputs)
  useEffect(() => {
    if (focus.kind !== 'signal') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target != null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inInput) return;

      if (e.key === 'ArrowLeft' && prevSignal) {
        e.preventDefault();
        e.stopPropagation();
        onSelectSignal(prevSignal.id);
      } else if (e.key === 'ArrowRight' && nextSignal) {
        e.preventDefault();
        e.stopPropagation();
        onSelectSignal(nextSignal.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focus.kind, prevSignal, nextSignal, onSelectSignal]);

  // ── MODE 3: LIVE SANDBOX USER SUBMISSION INSPECTOR ──
  if (focus.kind === 'submission') {
    const sub = userSubmissions.find((s) => s.id === focus.id);
    if (!sub) return null;
    const subCase = caseMap.get(sub.caseId);
    const subCaseNum = subCase?.num ?? sub.caseId.replace('fr-', '');
    const safeUrl = sub.sourceUrl && isValidHttpUrl(sub.sourceUrl) ? sub.sourceUrl.trim() : null;
    const stMeta = VERIFICATION_STATE_META[sub.verificationState];
    return (
      <aside
        ref={deckRef}
        className={`af-deck af-deck-signal state-${sub.verificationState} tone-${sub.verificationState === 'consensus' ? 'note' : sub.verificationState === 'contested' ? 'cut' : 'ink'}`}
        role="region"
        aria-labelledby="af-sub-title"
        tabIndex={-1}
      >
        <header className="af-deck-bar">
          <div className="af-deck-bar-left">
            <span className={`af-sign ${sub.verificationState === 'consensus' ? 'note' : sub.verificationState === 'contested' ? 'cut' : 'ink'}`}>
              {stMeta.shortLabel}
            </span>
            <span className="af-sim-micro">{tx('SANDBOX DEMO')}</span>
            <button
              type="button"
              className="af-deck-crumb"
              onClick={() => onSelectCase(sub.caseId)}
            >
              <span className="af-crumb-num">{subCaseNum}</span>
              <span id="af-sub-title">
                {subCase?.title ? <Title text={subCase.title} /> : sub.caseId}
              </span>
            </button>
          </div>
          <div className="af-deck-bar-right">
            <span className="af-deck-cos">{tx('Match')} {Math.round(sub.confidence * 100)}%</span>
            <button
              type="button"
              className="af-deck-close"
              onClick={onClose}
              aria-label={tx('Close submission inspector')}
            >
              ✕
            </button>
          </div>
        </header>

        <div className="af-deck-grid-signal af-step-fade">
          <div className="af-deck-col af-deck-col-source">
            <article className="af-pcard af-pcard-press">
              <div className="af-pcard-top">
                <span className="af-av dark" aria-hidden="true">
                  {avatarLabel(sub.sourceAuthor)}
                </span>
                <div className="af-pcard-id">
                  <div className="af-pcard-author-row">
                    <strong className="af-pcard-author">{sub.sourceAuthor}</strong>
                  </div>
                  <span className="af-pcard-role">
                    {tx('Attached source ·')} {sub.sourcePlatform.toUpperCase()}
                  </span>
                </div>
              </div>
              <p className="af-pcard-text" lang="fr">
                {sub.sourceText}
              </p>
              {safeUrl && (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="af-ext-link"
                >
                  {tx('Open source link ↗')}
                </a>
              )}
            </article>
          </div>

          <div className="af-deck-col af-deck-col-bridge">
            <p className="af-deck-framing">{sub.framingShift}</p>
            <div className={`af-consensus-box st-${sub.verificationState}`}>
              <div className="af-cons-top">
                <strong>
                  {sub.clustersReached} {tx('separate')} {sub.clustersReached === 1 ? 'group' : 'groups'} · {sub.rawVotes} votes
                </strong>
              </div>
              <span className="af-cons-sub">{stMeta.tip}</span>
            </div>
          </div>

          <div className="af-deck-col af-deck-col-target">
            <div className="af-deck-target-body">
              <article className="af-pcard af-pcard-x">
                <div className="af-pcard-top">
                  <span className="af-av dark" aria-hidden="true">
                    {avatarLabel(sub.targetAuthor)}
                  </span>
                  <div className="af-pcard-id">
                    <div className="af-pcard-author-row">
                      <strong className="af-pcard-author">{sub.targetAuthor}</strong>
                    </div>
                    <span className="af-pcard-role">
                      {tx('Submitted post ·')} {sub.targetPlatform.toUpperCase()}
                    </span>
                  </div>
                </div>
                <p className="af-pcard-text" lang="fr">
                  {renderHighlightedText(sub.targetText, sub.twistedSpans)}
                </p>
              </article>
            </div>
            <div className="af-deck-actions">
              {onRemoveSubmission && (
                <button
                  type="button"
                  className="af-btn af-btn-sm"
                  onClick={() => onRemoveSubmission(sub.id)}
                >
                  {tx('Remove submission')}
                </button>
              )}
              <button
                type="button"
                className="af-btn primary af-btn-sm"
                onClick={() => onOpenAiCase(sub.caseId)}
              >
                {tx('Open what Vigie found ›')}
              </button>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // ── MODE 1: WIDE HORIZONTAL STORY DECK ──
  if (focus.kind === 'case') {
    if (!activeCase) return null;

    const allCaseSignals = atlas.signals.filter((s) => s.caseId === activeCase.id);
    const twistCount = allCaseSignals.filter((s) => s.relation === 'TWISTED_IT').length;
    const calloutCount = allCaseSignals.filter((s) => s.relation === 'CALLS_IT_OUT').length;
    const heroImg = activeCase.image && !brokenImgs.has(activeCase.image) ? activeCase.image : null;
    const noteText = activeCase.noteText?.trim() || null;

    const stateCounts = { uncertain: 0, unverified_ai: 0, consensus: 0, contested: 0 };
    for (const s of storySignalList) {
      stateCounts[deriveVerificationState(s, grayLow, grayHigh, vigieOn)] += 1;
    }

    return (
      <aside
        ref={deckRef}
        className="af-deck af-deck-case"
        role="region"
        aria-labelledby="af-dock-title"
        tabIndex={-1}
      >
        <header className="af-deck-bar">
          <div className="af-deck-bar-left">
            {twistCount > 0 && <span className="af-sign cut">✂ {twistCount} {tx('TWISTED')}</span>}
            {calloutCount > 0 && <span className="af-sign note">{calloutCount} {tx('CALLS OUT')}</span>}
            <h2 id="af-dock-title" className="af-deck-story-title">
              <Title text={activeCase.title} />
            </h2>
          </div>
          <div className="af-deck-bar-right">
            <span className="af-deck-meta-inline">
              <b>{activeCase.posts}</b> {tx('posts ·')} <b>{allCaseSignals.length}</b> {tx('links')}
              {activeCase.noteDelayHours != null
                ? ` · Note +${fmtDelayHours(activeCase.noteDelayHours)}`
                : ''}
            </span>
            <button
              type="button"
              className="af-btn af-btn-sm"
              title={tx('Open manually curated Case View')}
              onClick={() => onOpenCase(activeCase.id)}
            >
              {tx('Verified Timeline ›')}
            </button>
            <button
              type="button"
              className="af-btn primary af-btn-sm"
              onClick={() => onOpenAiCase(activeCase.id)}
            >
              {tx('Open what Vigie found ›')}
            </button>
            <button
              type="button"
              className="af-deck-close"
              onClick={onClose}
              aria-label={tx('Close story deck')}
            >
              ✕
            </button>
          </div>
        </header>

        <div className="af-deck-grid-story">
          {/* Left: Hero photo + Albert sub-clusters + Community Note */}
          <div className="af-story-left">
            <div className="af-story-top-row">
              <div className="af-story-photo">
                {heroImg ? (
                  <img
                    src={assetUrl(heroImg)}
                    alt=""
                    onError={() => handleImgError(heroImg)}
                  />
                ) : (
                  <span className="af-story-photo-num" aria-hidden="true" />
                )}
              </div>

              {activeCase.subclusters.length > 0 && (
                <div className="af-story-clusters" aria-label={tx('Albert sub-clusters')}>
                  <div className="af-deck-micro-head">
                    <span>{tx('Albert sub-clusters')}</span>
                    <b>{activeCase.subclusters.length}</b>
                  </div>
                  <ul className="af-subcluster-list compact">
                    {activeCase.subclusters.slice(0, 4).map((sc) => (
                      <li key={sc.id} className="af-subcluster-row compact">
                        <strong title={sc.summary || sc.title}>{sc.title}</strong>
                        <span className="af-subcluster-size">{sc.size}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {noteText && (
              <div className="af-deck-note">
                <button
                  type="button"
                  className={`af-note-toggle ${expandedNote ? '' : 'clamped'}`}
                  aria-expanded={expandedNote}
                  onClick={() => setExpandedNote((v) => !v)}
                >
                  <b>{tx('COMMUNITY NOTE')}</b> <Title text={noteText} />
                </button>
              </div>
            )}
          </div>

          {/* Right: Wide 2-column grid of Albert AI links immediately visible above the fold */}
          <div className="af-story-right">
            <div className="af-deck-micro-head">
              <span>{tx('Vigie’s links · click one to compare')}</span>
              <span className="af-story-state-tally">
                {stateCounts.consensus > 0 && (
                  <b className="note">{stateCounts.consensus} {tx('consensus')}</b>
                )}
                {stateCounts.unverified_ai > 0 && (
                  <span>{stateCounts.unverified_ai} {tx('unverified')}</span>
                )}
                {stateCounts.contested > 0 && (
                  <b className="cut">{stateCounts.contested} {tx('contested')}</b>
                )}
              </span>
            </div>

            <div className="af-story-link-grid" role="list">
              {storySignalList.map((sig) => {
                const pA = postMap.get(sig.sourceId);
                const pB = postMap.get(sig.targetId);
                const thumbRaw = pA?.image || pB?.image || null;
                const thumb = thumbRaw && !brokenImgs.has(thumbRaw) ? thumbRaw : null;
                const st = semanticBadgeFor(sig.relation, sig.confidence, sig.disputed);
                const vState = deriveVerificationState(sig, grayLow, grayHigh, vigieOn);
                const confPct = Math.round(sig.confidence * 100);

                return (
                  <button
                    key={sig.id}
                    type="button"
                    role="listitem"
                    className={`af-deck-link-card state-${vState}`}
                    onClick={() => onSelectSignal(sig.id)}
                  >
                    <span className={`af-link-thumb sm ${thumb ? 'img' : `plat-${sig.sourcePlatform}`}`}>
                      {thumb ? (
                        <img
                          src={assetUrl(thumb)}
                          alt=""
                          loading="lazy"
                          onError={() => handleImgError(thumb)}
                        />
                      ) : (
                        <span>{avatarLabel(sig.sourceAuthor)}</span>
                      )}
                    </span>
                    <span className="af-link-main">
                      <span className="af-link-top">
                        <i className={`af-vdot ${vState}`} aria-hidden="true" />
                        <span className={`af-mini-stamp ${st.tone}`}>{tx(st.label)}</span>
                        {sig.disputed && (
                          <span className="af-mini-dispute" title={tx('Vigie’s two readings disagreed')}>
                            {tx('TWO READINGS')}
                          </span>
                        )}
                        <span className="af-link-conf">{confPct}%</span>
                      </span>
                      <span className="af-link-route">
                        {displayAuthor(sig.sourceAuthor, sig.sourcePlatform)} →{' '}
                        {displayAuthor(sig.targetAuthor, sig.targetPlatform)}
                      </span>
                    </span>
                    <span className="af-link-chev" aria-hidden="true">
                      ›
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // ── MODE 2: WIDE 3-COLUMN HORIZONTAL LINK TRANSFER DECK ──
  if (!activeSignal) return null;

  return (
    <AiCompareSheet
      signal={activeSignal}
      postA={postMap.get(activeSignal.sourceId)}
      postB={postMap.get(activeSignal.targetId)}
      caseMeta={activeCase}
      state={deriveVerificationState(activeSignal, grayLow, grayHigh, vigieOn)}
      stepIndex={Math.max(0, stepIndex)}
      stepTotal={Math.max(1, storySignalList.length)}
      onPrev={prevSignal ? () => onSelectSignal(prevSignal.id) : null}
      onNext={nextSignal ? () => onSelectSignal(nextSignal.id) : null}
      onOpenStory={() => onSelectCase(activeSignal.caseId)}
      onOpenAiCase={() => onOpenAiCase(activeSignal.caseId, activeSignal.id)}
      onOpenSwitchboard={onOpenSwitchboard}
      onClose={onClose}
    />
  );
}
