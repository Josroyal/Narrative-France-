import { Lock } from 'lucide-react';
import { useT, useTitleTranslator } from '../i18n/i18n';
/** The two ways to read one case, right under its title: what the AI found first, then the route people verified.
 *  `verifiedLocked`: readers haven't built this story's Verified route yet; the tab still answers, to say so. */
export function CaseLayerSwitch({
  active,
  onVerified,
  onAi,
  verifiedLocked = false,
}: {
  active: 'verified' | 'ai';
  onVerified: () => void;
  onAi: () => void;
  verifiedLocked?: boolean;
}) {
  const t = useT();
  return (
    <div className="case-switch" role="tablist" aria-label={t('How to read this case')}>
      <button type="button" role="tab" aria-selected={active === 'ai'} onClick={active === 'ai' ? undefined : onAi}>
        {t('What Vigie found')}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={active === 'verified'}
        className={verifiedLocked ? 'is-locked' : undefined}
        aria-description={verifiedLocked ? t('Not built yet') : undefined}
        onClick={active === 'verified' ? undefined : onVerified}
      >
        {verifiedLocked && <Lock size={13} strokeWidth={2.4} aria-hidden="true" />}
        {t('Verified route')}
      </button>
    </div>
  );
}

/** A story picker that reads as the page title. */
export function CaseTitlePicker({
  value,
  options,
  onChange,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const t = useT();
  const titleOf = useTitleTranslator();
  return (
    <label className="case-title-picker">
      <span className="sr-only">{t('Choose a story')}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {titleOf(o.label)}
          </option>
        ))}
      </select>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M4 6 l4 4 l4 -4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}
