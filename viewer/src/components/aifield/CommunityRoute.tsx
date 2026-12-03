import { useEffect, useRef } from 'react';
import { BadgeCheck, Route } from 'lucide-react';
import { useT } from '../../i18n/i18n';
import { Vigie } from '../mascot/Vigie';
import { VOTE_CATEGORY } from '../../aifield/voteCategories';
import type { VerifiedLink } from '../../aifield/communityRoutes';
import './communityRoute.css';

/**
 * Top of the link panel when readers have already verified the link: how many, what they read,
 * and the way to the Verified route it belongs to. Takes the place of the poll.
 */
export function VerifiedBand({
  link,
  onOpenRoute,
}: {
  link: VerifiedLink;
  onOpenRoute: () => void;
}) {
  const tx = useT();
  const cat = VOTE_CATEGORY[link.reading];
  return (
    <section className="cr-verified" aria-labelledby="cr-verified-title">
      <div className="cr-v-head">
        <BadgeCheck size={30} strokeWidth={2.2} aria-hidden="true" />
        <div className="cr-v-text">
          <h3 id="cr-verified-title">{tx('Verified by {n} readers', { n: link.readers })}</h3>
          <p>
            {tx('{a} of them read it as', { a: link.agreed })}{' '}
            <span className="cr-v-cat">
              <i style={{ background: cat.color }} aria-hidden="true">
                {cat.letter}
              </i>
              {tx(cat.label)}
            </span>
            . {tx('This link is part of the Verified route.')}
          </p>
        </div>
        <button type="button" className="cr-v-route" onClick={onOpenRoute}>
          <Route size={17} strokeWidth={2.2} aria-hidden="true" />
          {tx('See the Verified route')} <span aria-hidden="true">›</span>
        </button>
      </div>
    </section>
  );
}

/**
 * Shown when the reader asks for a Verified route that readers haven't built yet:
 * a sad Vigie, and the way to help build it.
 */
export function RoutePendingCard({ onContribute, onClose }: { onContribute: (() => void) | null; onClose: () => void }) {
  const tx = useT();
  const ref = useRef<HTMLDivElement>(null);
  const cta = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    (cta.current ?? ref.current)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div ref={ref} className="cr-pending" role="dialog" aria-modal="true" aria-labelledby="cr-pending-title" tabIndex={-1}>
      <Vigie mood="sad" size={104} className="cr-p-vigie" />
      <h2 id="cr-pending-title">{tx('This Verified route hasn’t been made yet.')}</h2>
      <p>{tx('Not enough readers have checked my links on this story. I need your help to make it: tell me if I read them right.')}</p>
      {onContribute ? (
        <button ref={cta} type="button" className="cr-p-cta" onClick={onContribute}>
          {tx('Help make it')} <span aria-hidden="true">›</span>
        </button>
      ) : (
        <p className="cr-p-done">{tx('You’ve answered every link in this story. Thank you!')}</p>
      )}
      <button type="button" className="cr-p-later" onClick={onClose}>
        {tx('Not now')}
      </button>
    </div>
  );
}
