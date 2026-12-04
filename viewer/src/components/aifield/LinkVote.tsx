import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { useT } from '../../i18n/i18n';
import { Title } from '../../i18n/PostTranslation';
import type { AiStamp } from '../../aifield/types';
import { isValidHttpUrl } from '../../aifield/privacy';
import { VOTE_CATEGORIES, VOTE_CATEGORY, vigieReading, type VoteCategory } from '../../aifield/voteCategories';
import { COMMENT_MAX, voteStore, type LinkVote as Vote } from '../../aifield/voteStore';
import { Vigie } from '../mascot/Vigie';
import './linkVote.css';

/** Arrow keys inside a field or a radio group move there, not to the next link. */
function keepArrowsHere(e: KeyboardEvent) {
  const tag = (e.target as HTMLElement).tagName;
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (tag === 'INPUT' || tag === 'TEXTAREA')) e.stopPropagation();
}

function CategoryMark({ category, size = 'md' }: { category: VoteCategory; size?: 'sm' | 'md' }) {
  const c = VOTE_CATEGORY[category];
  return (
    <span className={`lv-mark ${size}`} style={{ background: c.color }} aria-hidden="true">
      {c.letter}
    </span>
  );
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Tab marks keyboard use, a click or tap clears it (linkVote.css shows Yes's focus ring only then)
window.addEventListener('keydown', (e) => e.key === 'Tab' && (document.documentElement.dataset.kbd = ''), true);
window.addEventListener('pointerdown', () => delete document.documentElement.dataset.kbd, true);

/** The nearest ancestor that scrolls vertically (the link panel's body). */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

type Phase = 'ask' | 'why' | 'thanks' | 'done';

/**
 * The poll on one link, at the top of the link panel. Mount it with `key={linkId}` so each link
 * starts from its own saved answer. A vote never changes Vigie's confidence or its reading.
 *
 * Every link opens on the same banner: a question and what Vigie read. Then, depending on what
 * Vigie has to offer:
 * - a reading (Same story → Faithful, Wording changed → Exaggeration): "Do you agree?", Yes / No,
 *   then the categories with Vigie's own one disabled;
 * - two readings that disagree (`disputed`): "Vigie is unsure about this link.", Play the game, then
 *   all four open;
 * - no reading yet: "What reading would you suggest?", Play the game, then all four open.
 */
export function LinkVote({
  linkId,
  relation,
  disputed,
  readings = [],
  fresh = false,
  openWhy = false,
  confidencePct,
  hasNext,
  onNext,
  onVoted,
}: {
  linkId: string;
  relation: AiStamp;
  disputed: boolean;
  /** Vigie's two readings when they disagree (English labels, translated here) */
  readings?: string[];
  /** open on the question even if the reader answered before (they were sent here to play) */
  fresh?: boolean;
  /** when it turns true, open the categories as if the reader had pressed No (the home page does this on scroll) */
  openWhy?: boolean;
  confidencePct: number;
  /** another link in this story still waits for the reader's answer */
  hasNext: boolean;
  /** goes to the next link the reader hasn't answered yet */
  onNext: () => void;
  /** called once a vote is saved (the panel then offers "Add a source") */
  onVoted: () => void;
}) {
  const tx = useT();
  const uid = useId();
  const reading = disputed ? null : vigieReading(relation);
  const askedAs: Vote['askedAs'] = reading ? undefined : disputed ? 'unsure' : 'suggest';
  const question = reading
    ? 'Do you agree with Narro’s reading?'
    : disputed
      ? 'Narro is unsure about this link.'
      : 'What reading would you suggest?';
  const firstStep: Phase = 'ask';
  const [saved, setSaved] = useState<Vote | null>(() => voteStore.get(linkId));
  const [phase, setPhase] = useState<Phase>(() => (saved && !fresh ? 'done' : firstStep));
  const [choice, setChoice] = useState<VoteCategory | null>(null);
  const [comment, setComment] = useState('');
  const [announce, setAnnounce] = useState('');

  const yesRef = useRef<HTMLButtonElement>(null);
  const whyRef = useRef<HTMLFieldSetElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);
  /** the categories were opened by the page, not by the reader: leave focus and scroll alone */
  const opened = useRef(false);

  useEffect(() => {
    if (!openWhy) return;
    setPhase((p) => {
      if (p !== 'ask') return p;
      opened.current = true;
      return 'why';
    });
  }, [openWhy]);

  // focus follows the step (not on first render: the sheet places focus itself when it opens)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (phase === 'ask') yesRef.current?.focus({ preventScroll: true });
    if (phase === 'why' && opened.current) opened.current = false;
    else if (phase === 'why') {
      whyRef.current?.querySelector<HTMLInputElement>('input[type="radio"]:not(:disabled)')?.focus({ preventScroll: true });
      whyRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    if (phase === 'thanks') {
      const el = resultRef.current;
      el?.focus({ preventScroll: true });
      // the options pushed the panel down: bring the thank-you back into view at the top of the panel
      const scroller = el && scrollParent(el);
      if (el && scroller) {
        const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 14;
        scroller.scrollTo({ top: Math.max(0, top), behavior: reduceMotion() ? 'auto' : 'smooth' });
      }
    }
  }, [phase]);

  const save = async (vote: Vote) => {
    await voteStore.submit(vote);
    setSaved(vote);
    setPhase('thanks');
    setAnnounce(tx('Thank you! Your answer helps others see more clearly.'));
    onVoted();
  };

  const agree = () => save({ linkId, agree: true, at: new Date().toISOString() });

  const submitWhy = () => {
    if (!choice) return;
    save({
      linkId,
      agree: false,
      ...(askedAs ? { askedAs } : {}),
      category: choice,
      comment: comment.trim() || undefined,
      at: new Date().toISOString(),
    });
  };

  const restart = () => {
    setChoice(null);
    setComment('');
    setAnnounce('');
    setPhase(firstStep);
  };

  const answered = (phase === 'thanks' || phase === 'done') && saved;

  return (
    <section className="lv" aria-labelledby={`${uid}-q`} onKeyDown={keepArrowsHere}>
      <p className="aic-sr-only" role="status" aria-live="polite">
        {announce}
      </p>

      {answered ? (
        <div ref={resultRef} tabIndex={-1} className={`lv-result ${phase === 'thanks' ? 'is-new' : ''}`}>
          <h3 id={`${uid}-q`} className="aic-sr-only">
            {tx(question)}
          </h3>
          {phase === 'thanks' && (
            <div className="lv-thanks">
              <Vigie mood="inviting" size={46} />
              <p className="lv-thanks-text">{tx('Thank you! Your answer helps others see more clearly.')}</p>
            </div>
          )}
          <div className="lv-said">
            <span className="lv-said-label">{tx(saved.askedAs === 'suggest' ? 'You suggested:' : 'You said:')}</span>
            {saved.agree ? (
              <span className="lv-said-answer">
                <ThumbsUp size={16} strokeWidth={2.2} aria-hidden="true" />
                {tx('Yes, I agree with Narro')}
              </span>
            ) : (
              <span className="lv-said-answer">
                {!saved.askedAs && <ThumbsDown size={16} strokeWidth={2.2} aria-hidden="true" />}
                {saved.category && <CategoryMark category={saved.category} size="sm" />}
                {saved.category ? tx(VOTE_CATEGORY[saved.category].label) : tx('No')}
              </span>
            )}
            <button type="button" className="lv-link" onClick={restart}>
              {tx('Change my answer')}
            </button>
            {hasNext ? (
              <button type="button" className="lv-next" onClick={onNext}>
                {tx('Next link →')}
              </button>
            ) : (
              <span className="lv-all-done">{tx('You’ve answered every link in this story.')}</span>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="lv-ask">
            <div className="lv-ask-text">
              <h3 id={`${uid}-q`} className="lv-q">
                {tx(question)}
              </h3>
              <p className="lv-reading">
                <span>{tx('Narro read:')}</span>
                {reading ? (
                  <span className="lv-reading-cat">
                    <CategoryMark category={reading.category} size="sm" />
                    {tx(VOTE_CATEGORY[reading.category].label)}
                  </span>
                ) : disputed && readings.length > 1 ? (
                  <span className="lv-reading-cat">
                    {tx(readings[0])} <span className="lv-or">{tx('or')}</span> {tx(readings[1])}
                  </span>
                ) : (
                  <span className="lv-reading-cat">{tx('Topic match')}</span>
                )}
                {reading?.provisional && (
                  <span className="lv-provisional" title={tx('Narro will re-read this link with the four categories')}>
                    {tx('provisional')}
                  </span>
                )}
                <span className="lv-reading-pct">
                  · <b>{confidencePct}%</b> {tx('sure')}
                </span>
              </p>
            </div>
            {reading ? (
              <div className="lv-yn" role="group" aria-label={tx('Your answer')}>
                <button ref={yesRef} type="button" className="lv-yn-btn" aria-pressed={false} onClick={agree}>
                  <ThumbsUp size={22} strokeWidth={2} aria-hidden="true" />
                  {tx('Yes')}
                </button>
                <button
                  type="button"
                  className="lv-yn-btn"
                  aria-pressed={phase === 'why'}
                  aria-expanded={phase === 'why'}
                  aria-controls={`${uid}-why`}
                  onClick={() => setPhase((p) => (p === 'why' ? 'ask' : 'why'))}
                >
                  <ThumbsDown size={22} strokeWidth={2} aria-hidden="true" />
                  {tx('No')}
                </button>
              </div>
            ) : (
              phase === 'ask' && (
                <button
                  ref={yesRef}
                  type="button"
                  className="lv-play"
                  aria-expanded={false}
                  aria-controls={`${uid}-why`}
                  onClick={() => setPhase('why')}
                >
                  {tx('Play the game')} <span aria-hidden="true">›</span>
                </button>
              )
            )}
          </div>

          {phase === 'why' && (
            <fieldset id={`${uid}-why`} ref={whyRef} className="lv-why">
              <legend className="lv-why-q">{tx('What changed between Post 1 and Post 2?')}</legend>
              <div className="lv-options">
                {VOTE_CATEGORIES.map((c) => {
                  const isVigie = c.key === reading?.category;
                  const on = choice === c.key;
                  return (
                    <label
                      key={c.key}
                      className={`lv-opt ${on ? 'on' : ''} ${isVigie ? 'is-vigie' : ''}`}
                      style={{ ['--lv-c' as string]: c.color, ['--lv-t' as string]: c.tint }}
                    >
                      <input
                        type="radio"
                        name={`${uid}-cat`}
                        value={c.key}
                        checked={on}
                        disabled={isVigie}
                        onChange={() => setChoice(c.key)}
                        aria-describedby={`${uid}-${c.key}-def`}
                      />
                      <CategoryMark category={c.key} />
                      <span className="lv-opt-text">
                        <span className="lv-opt-label">
                          {tx(c.label)}
                          {isVigie && <span className="lv-opt-tag">{tx('Narro’s reading')}</span>}
                        </span>
                        <span id={`${uid}-${c.key}-def`} className="lv-opt-def">
                          {tx(c.definition)}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <label className="lv-comment">
                <span>{tx('Want to explain? (optional)')}</span>
                <textarea rows={2} maxLength={COMMENT_MAX} value={comment} onChange={(e) => setComment(e.target.value)} />
                <small aria-hidden="true">
                  {comment.length}/{COMMENT_MAX}
                </small>
              </label>
              <div className="lv-why-foot">
                {!choice && <span className="lv-hint">{tx('Pick one answer to send.')}</span>}
                <button type="button" className="lv-submit" disabled={!choice} onClick={submitWhy}>
                  {tx('Submit')}
                </button>
              </div>
            </fieldset>
          )}
        </>
      )}
    </section>
  );
}

/** A box under the thank-you, after a vote: suggest a source for the current story. */
export function AddSourceBar({ caseId, storyTitle, onDismiss }: { caseId: string; storyTitle: string; onDismiss: () => void }) {
  const tx = useT();
  const uid = useId();
  const [url, setUrl] = useState('');
  const [state, setState] = useState<'idle' | 'error' | 'sent'>('idle');

  const add = async () => {
    if (!isValidHttpUrl(url)) {
      setState('error');
      return;
    }
    await voteStore.suggestSource({ caseId, url: url.trim(), at: new Date().toISOString() });
    setUrl('');
    setState('sent');
  };

  return (
    <form
      className="lv-src"
      noValidate
      aria-labelledby={`${uid}-h`}
      onKeyDown={keepArrowsHere}
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
    >
      <div className="lv-src-head">
        <h3 id={`${uid}-h`}>{tx('Add a source to this story')}</h3>
        <span className="lv-src-story">
          <Title text={storyTitle} />
        </span>
      </div>
      <div className="lv-src-row">
        <input
          type="url"
          inputMode="url"
          value={url}
          placeholder={tx('Paste a link (https://…)')}
          aria-label={tx('Link to the source')}
          aria-invalid={state === 'error'}
          aria-describedby={`${uid}-msg`}
          onChange={(e) => {
            setUrl(e.target.value);
            if (state !== 'idle') setState('idle');
          }}
        />
        <button type="submit" className="lv-src-add">
          {tx('Add')}
        </button>
        <button type="button" className="lv-link" onClick={onDismiss}>
          {tx('Not now')}
        </button>
      </div>
      <p id={`${uid}-msg`} className={`lv-src-msg ${state}`} role="status">
        {state === 'error' && tx('That doesn’t look like a link. Paste a full address starting with https://')}
        {state === 'sent' && tx('Thanks! We’ll look at this source.')}
      </p>
    </form>
  );
}
