/**
 * Forgiving search for the Observatory's story box: accents, capitals and punctuation are ignored,
 * and each typed word may match a story word exactly, as its start, inside it, by a shared root
 * (ukraine ↔ ukrainien) or with a typo or two (macorn → macron). Every typed word must match
 * something; better matches rank higher.
 */

/** "Dette Française," → "dette francaise" */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** edit distance where swapping two neighbouring letters counts as one typo */
function typos(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** how well one typed word matches one story word: 0 is no match */
function wordScore(q: string, w: string): number {
  if (w === q) return 4;
  if (w.startsWith(q)) return 3;
  if (q.length >= 3 && w.includes(q)) return 2;
  if (q.length < 4) return 0;
  // same root: ukraine / ukrainien, francais / france
  let common = 0;
  while (common < q.length && common < w.length && q[common] === w[common]) common++;
  if (common >= 5 || (common >= 4 && common >= Math.min(q.length, w.length) - 1)) return 1.5;
  // typos, against the whole word or the part of it typed so far
  const max = q.length >= 7 ? 2 : 1;
  if (typos(q, w, max) <= max || (w.length > q.length && typos(q, w.slice(0, q.length), max) <= max)) return 1;
  return 0;
}

export interface SearchField {
  text: string;
  /** titles count fully; secondary text (the Community Note) less */
  weight: number;
}

/** 0 when some typed word matches nothing, else higher for better matches */
export function storyScore(query: string, fields: SearchField[]): number {
  const q = fold(query);
  const terms = q.split(' ').filter(Boolean);
  if (!terms.length) return 0;
  const folded = fields
    .filter((f) => f.text)
    .map((f) => {
      const text = fold(f.text);
      return { weight: f.weight, text, words: text.split(' ') };
    });
  let total = 0;
  for (const term of terms) {
    let best = 0;
    for (const f of folded) for (const w of f.words) best = Math.max(best, wordScore(term, w) * f.weight);
    if (!best) return 0;
    total += best;
  }
  // the words typed together, in order, inside a title
  if (terms.length > 1 && folded.some((f) => f.weight === 1 && f.text.includes(q))) total += 2;
  return total;
}
