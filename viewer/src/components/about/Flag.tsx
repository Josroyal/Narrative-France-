import { useId, type ReactNode } from 'react';

/* Small flags drawn inline: emoji flags do not render on Windows. */

export type Country = 'UK' | 'Peru' | 'Canada' | 'China' | 'Netherlands' | 'France';

/** a five-point star centred on (x, y), radius r, first point at `rot` degrees from straight up */
function star(x: number, y: number, r: number, rot = 0) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = ((rot + i * 36) * Math.PI) / 180;
    const rr = i % 2 ? r * 0.382 : r;
    pts.push(`${(x + rr * Math.sin(a)).toFixed(2)},${(y - rr * Math.cos(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

export function Flag({ country }: { country: Country }) {
  const clip = useId();
  let viewBox = '0 0 3 2';
  let body: ReactNode = null;
  switch (country) {
    case 'France':
      body = (
        <>
          <rect width="1" height="2" fill="#000091" />
          <rect x="1" width="1" height="2" fill="#fff" />
          <rect x="2" width="1" height="2" fill="#E1000F" />
        </>
      );
      break;
    case 'Peru':
      body = (
        <>
          <rect width="3" height="2" fill="#D91023" />
          <rect x="1" width="1" height="2" fill="#fff" />
        </>
      );
      break;
    case 'Netherlands':
      body = (
        <>
          <rect width="3" height="2" fill="#21468B" />
          <rect width="3" height="1.333" fill="#fff" />
          <rect width="3" height="0.667" fill="#AE1C28" />
        </>
      );
      break;
    case 'China':
      viewBox = '0 0 30 20';
      body = (
        <>
          <rect width="30" height="20" fill="#EE1C25" />
          <g fill="#FFFF00">
            <polygon points={star(5, 5, 3)} />
            <polygon points={star(10, 2, 1, 23)} />
            <polygon points={star(12, 4, 1, 46)} />
            <polygon points={star(12, 7, 1, 70)} />
            <polygon points={star(10, 9, 1, 21)} />
          </g>
        </>
      );
      break;
    case 'Canada':
      viewBox = '0 0 9600 4800';
      body = (
        <>
          <rect width="9600" height="4800" fill="#D52B1E" />
          <path
            fill="#fff"
            fillRule="evenodd"
            d="m2400 0h4800v4800h-4800zm2490 4430-45-863a95 95 0 0 1 111-98l859 151-116-320a65 65 0 0 1 20-73l941-762-212-99a65 65 0 0 1-34-79l186-572-542 115a65 65 0 0 1-73-38l-105-247-423 454a65 65 0 0 1-111-57l204-1052-327 189a65 65 0 0 1-91-27l-332-652-332 652a65 65 0 0 1-91 27l-327-189 204 1052a65 65 0 0 1-111 57l-423-454-105 247a65 65 0 0 1-73 38l-542-115 186 572a65 65 0 0 1-34 79l-212 99 941 762a65 65 0 0 1 20 73l-116 320 859-151a95 95 0 0 1 111 98l-45 863z"
          />
        </>
      );
      break;
    case 'UK':
      viewBox = '0 0 60 30';
      body = (
        <>
          <clipPath id={clip}>
            <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
          </clipPath>
          <rect width="60" height="30" fill="#012169" />
          <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
          <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${clip})`} stroke="#C8102E" strokeWidth="4" />
          <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
          <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
        </>
      );
      break;
  }
  return (
    <svg className="ab-flag" viewBox={viewBox} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {body}
    </svg>
  );
}
