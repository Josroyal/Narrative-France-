/* The approved 90-second script (docs/superpowers/specs/2026-12-01-guard-script-design.md):
   caption and Vigie changes on a 90-unit clock. Numbers come from FilmData, never literals. */
import type { VigieMood } from '../../mascot/Vigie';
import type { FilmData } from './data';
import { currentLang, translate } from '../../../i18n/i18n';

/** captions are built when shown, so they follow the reader's language */
const tr = (en: string, vars?: Record<string, string | number>) => translate(currentLang(), en, vars);

export const FILM_UNITS = 90;
export const SHOT_STARTS = [0, 9, 20, 28, 36, 50, 58, 72, 82] as const;

export interface Beat {
  at: number;
  /** Short label above the caption: where we are in the explanation. */
  step: string;
  caption: (d: FilmData) => string;
  /** Vigie changes only when a beat says so; otherwise the last mood and line stay. */
  mood?: VigieMood;
  line?: string;
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const WORDS_FR = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'];
const word = (n: number) => (currentLang() === 'fr' ? WORDS_FR : WORDS)[n] ?? String(n);
const Word = (n: number) => {
  const w = word(n);
  return w.charAt(0).toUpperCase() + w.slice(1);
};
const bots = (d: FilmData) => d.dots.filter((x) => x.bot).length;

/* Captions explain in plain words what is happening and why. The script's "wary" mood is
   Vigie's 'following' (the watchful look). */
export const BEATS: Beat[] = [
  {
    at: 0,
    step: 'The rumour',
    caption: (d) =>
      tr('This post on X tells Lyon not to drink its tap water. On a site that just counts votes, {n} fake confirmations are enough to label it as an official notice, and people rush to buy bottled water.', { n: d.naiveThreshold }),
    mood: 'following',
    line: 'That was fast.',
  },
  {
    at: 7,
    step: 'The rumour',
    caption: () => tr('Let’s rewind and follow the same post through our system, step by step.'),
    mood: 'curious',
    line: 'Rewind.',
  },
  {
    at: 9,
    step: 'Step 1 · The AI finds the source',
    caption: () =>
      tr('Our AI reads public posts and web pages, and finds where this post most likely came from: a notice on a website about pipe work on one street in Lyon.'),
    mood: 'curious',
    line: 'Found it.',
  },
  {
    at: 14.5,
    step: 'Step 1 · The AI finds the source',
    caption: () =>
      tr('But it can’t tell whether the post repeats the notice or distorts it. When the AI is unsure, it doesn’t guess: it sends the pair to people.'),
    line: 'Not sure.',
  },
  {
    at: 20,
    step: 'Step 2 · People check it',
    caption: () =>
      tr('In a 90-second daily game, a volunteer compares the two texts and spots the changes: one street became the whole city, one day became four, “let the water run” became “contamination”. They stamp it Twisted.'),
    mood: 'twisted',
    line: 'Twisted.',
  },
  {
    at: 28,
    step: 'Step 3 · Someone tries to cheat',
    caption: (d) =>
      tr('Because people’s stamps decide what the map shows, an attacker could try to fake them. Here, the attacker wants this pair stamped “Same story”, so they buy {w} invitations and create {n} fake accounts.', { w: word(d.entryVouchers.length), n: bots(d) }),
    mood: 'following',
    line: 'New faces.',
  },
  {
    at: 36,
    step: 'Vigie guard · rule 1 of 3 · Different groups must agree',
    caption: (d) =>
      tr('Volunteers are grouped by a short survey: city, age, job, habits, never politics. A link only counts when enough different groups agree. So the attacker gives each of the {n} accounts a different profile, to land in every group.', { n: bots(d) }),
  },
  {
    at: 43,
    step: 'Vigie guard · rule 2 of 3 · Same entry, one voice',
    caption: (d) =>
      tr('But Vigie guard also checks behaviour. All {n} accounts came in through the same {w} invitations and voted within seconds of each other, so together they count as one voice, not {n}.', { n: bots(d), w: word(d.entryVouchers.length) }),
    mood: 'following',
    line: 'Same door.',
  },
  {
    at: 50,
    step: 'Vigie guard · rule 3 of 3 · Decoy stories',
    caption: (d) =>
      tr('A few stories in everyone’s queue are fakes we made up. Real people mark them as unrelated. The fake accounts confirm everything without reading, so each one loses {p}% of its weight.', { p: Math.round((1 - d.penalty) * 100) }),
    mood: 'noted',
    line: 'Gotcha.',
  },
  {
    at: 58,
    step: 'The real check',
    caption: (d) =>
      tr('Meanwhile, real volunteers check the same pair. {w} teachers in Lyon stamp it Twisted together: they count as one voice, but keep their full weight.', { w: Word(d.lyonVoices) }),
  },
  {
    at: 65,
    step: 'The real check',
    caption: () =>
      tr('Students in Paris and retirees in Bordeaux agree. Now different groups with no shared invitations agree, so the link is recorded: the post twists the notice.'),
    mood: 'noted',
    line: 'Different groups.',
  },
  {
    at: 72,
    step: 'Two outcomes',
    caption: (d) =>
      tr('Same post, same {n} fake accounts. Counting votes labels the rumour as official. Vigie guard holds it back and shows readers exactly how it was twisted.', { n: bots(d) }),
  },
  { at: 82, step: '', caption: () => '', mood: 'inviting', line: '' },
];

export const END_TITLE = 'Anyone can fake a crowd. Nobody can fake many different kinds of people.';
export const endFooter = (d: FilmData) =>
  tr('The AI figure comes from {c} real cases. Volunteers, accounts and votes are simulated (seed {s}). The notice and the message are invented.', { c: d.atlasCases, s: d.seed });
export const realLabel = (d: FilmData) =>
  tr('{g} of the {l} links our AI proposed across {c} real cases land here.', { g: d.atlasGray, l: d.atlasLinks, c: d.atlasCases });

/** Index of the beat active at time t, and the Vigie mood and line in force then. */
export function beatAt(t: number): { index: number; mood: VigieMood; line: string } {
  let index = 0;
  BEATS.forEach((b, i) => {
    if (t >= b.at) index = i;
  });
  let mood: VigieMood = 'curious';
  let line = '';
  for (let i = 0; i <= index; i++) {
    if (BEATS[i].mood !== undefined) mood = BEATS[i].mood as VigieMood;
    if (BEATS[i].line !== undefined) line = BEATS[i].line as string;
  }
  return { index, mood, line };
}
