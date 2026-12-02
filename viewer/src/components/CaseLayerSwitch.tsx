/** The two ways to read one case, right under its title: what people verified, and what the AI found. */
export function CaseLayerSwitch({ active, onVerified, onAi }: { active: 'verified' | 'ai'; onVerified: () => void; onAi: () => void }) {
  return (
    <div className="case-switch" role="tablist" aria-label="How to read this case">
      <button type="button" role="tab" aria-selected={active === 'verified'} onClick={active === 'verified' ? undefined : onVerified}>
        Verified route
      </button>
      <button type="button" role="tab" aria-selected={active === 'ai'} onClick={active === 'ai' ? undefined : onAi}>
        What Vigie found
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
  return (
    <label className="case-title-picker">
      <span className="sr-only">Choose a story</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} lang="fr">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M4 6 l4 4 l4 -4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}
