import type { Stop } from '../../routemap/buildRoute';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Times are shown in UTC, as exported. */
export function fmtMs(ms: number, opts: { year?: boolean; time?: boolean } = {}): string {
  const d = new Date(ms);
  const day = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${opts.year ? ` ${d.getUTCFullYear()}` : ''}`;
  if (opts.time === false) return day;
  return `${day} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

export function fmtStopTime(s: Stop): string {
  return s.dateOnly ? fmtMs(s.timeMs, { year: true, time: false }) : fmtMs(s.timeMs);
}

export function fmtHM(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
