import { useT } from '../i18n/i18n';
import './linkLegend.css';

/**
 * One key for both readings of a story: What Vigie found and the Verified route draw the same kinds
 * of link, so they explain them with the same words, swatches and order.
 * `verified`: the story has a link readers verified (the green line shared by both views).
 */
export function LinkLegend({ verified = false }: { verified?: boolean }) {
  const t = useT();
  // few on purpose: every grey or dashed line (a guess, two readings, the same topic) is "not sure yet"
  const items: [string, string][] = [
    ['same', 'Same story'],
    ['changed', 'Wording changed'],
    ['note', 'Community Note'],
    ['open', 'Not sure yet'],
  ];
  if (verified) items.push(['verified', 'Verified by readers']);
  return (
    <>
      {items.map(([k, label]) => (
        <span key={k} className={`lk-item ${k === 'verified' ? 'is-verified' : ''}`}>
          <i className={`lk-sw ${k}`} aria-hidden="true" />
          <span>{t(label)}</span>
        </span>
      ))}
    </>
  );
}
