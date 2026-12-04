import { useT } from '../i18n/i18n';
import { VOTE_CATEGORY, type VoteCategory } from '../aifield/voteCategories';
import './linkLegend.css';

/**
 * One key for both readings of a story: What Narro found and the Verified route draw the same kinds
 * of link, so they explain them with the same words, swatches and order. The four readings use the
 * poll's colours; Omission and Addition are listed even when no line on the story uses them yet.
 * The Community Note keeps its green.
 */
const READINGS: VoteCategory[] = ['FAITHFUL', 'OMISSION', 'EXAGGERATION', 'ADDITION'];

export function LinkLegend() {
  const t = useT();
  return (
    <>
      {READINGS.map((k) => (
        <span key={k} className="lk-item">
          <i className="lk-sw" style={{ borderTopColor: VOTE_CATEGORY[k].color }} aria-hidden="true" />
          <span>{t(VOTE_CATEGORY[k].label)}</span>
        </span>
      ))}
      <span className="lk-item">
        <i className="lk-sw note" aria-hidden="true" />
        <span>{t('Community Note')}</span>
      </span>
    </>
  );
}
