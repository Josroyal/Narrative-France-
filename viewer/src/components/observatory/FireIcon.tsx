/**
 * The "hot" flame, drawn the way Vigie is: one flat shape, with an outline of itself slightly off
 * behind it (the retelling that never quite lines up), and at larger sizes Vigie's white pill eyes.
 * Flat orange, no gradient, so it sits with the rest of the platform.
 */
const FLAME = 'M12 2.5c.6 3.2-1.3 5-3 6.9C7.3 11.3 6 13.2 6 15.9 6 19.4 8.7 22 12 22s6-2.6 6-6.1c0-2.4-1-4.3-2.4-5.9.1 1.5-.5 2.7-1.5 3.3.4-3.3-.4-7.1-2.1-10.8Z';

export function FireIcon({ size = 16, className = '' }: { size?: number; className?: string }) {
  const eyes = size >= 18;
  return (
    <svg className={`fire-icon ${className}`} width={size} height={size} viewBox="0 0 26 26" overflow="visible" aria-hidden="true">
      {/* the echo: the same flame, a little off, in outline */}
      <path d={FLAME} transform="translate(2.2 1.6)" fill="none" stroke="#E8590C" strokeWidth="1.6" strokeLinejoin="round" />
      <path d={FLAME} fill="#F76707" />
      {eyes && (
        <g fill="#fff">
          <rect x="9.6" y="14.2" width="1.9" height="4" rx="0.95" />
          <rect x="13.4" y="14.2" width="1.9" height="4" rx="0.95" />
        </g>
      )}
    </svg>
  );
}
