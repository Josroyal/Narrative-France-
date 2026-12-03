import type { AiStamp } from './types';

/**
 * The four ways Post 2 can differ from Post 1, offered to readers when they disagree with Vigie.
 *
 * Colours are non-evaluative on purpose: no red, no green (those mean "context cut" and "Community
 * Note" on the map, and read as wrong / right). The four share a similar lightness and saturation,
 * pass AA with a white letter, and never carry meaning alone: every option also shows its letter
 * and its label.
 */
export type VoteCategory = 'FAITHFUL' | 'OMISSION' | 'EXAGGERATION' | 'ADDITION';

export interface VoteCategoryDef {
  key: VoteCategory;
  letter: string;
  /** English label; French comes from i18n/fr.ts like every interface string */
  label: string;
  definition: string;
  color: string;
  /** a 10% wash of the colour on white, for the chosen option */
  tint: string;
}

export const VOTE_CATEGORIES: VoteCategoryDef[] = [
  {
    key: 'FAITHFUL',
    letter: 'F',
    label: 'Faithful',
    definition: 'Post 2 gives the same information as Post 1, possibly in other words.',
    color: '#3E63B8',
    tint: '#ECF0F8',
  },
  {
    key: 'OMISSION',
    letter: 'O',
    label: 'Omission',
    definition: 'Post 2 leaves out an important part (context, nuance, a condition, the source).',
    color: '#7E57A8',
    tint: '#F2EEF6',
  },
  {
    key: 'EXAGGERATION',
    letter: 'E',
    label: 'Exaggeration',
    definition: 'Post 2 keeps the core but makes it stronger, more certain, broader or more alarming.',
    // a shade darker than the proposed #B07A1E so the white letter passes AA (4.7:1)
    color: '#9A6A16',
    tint: '#F5F0E8',
  },
  {
    key: 'ADDITION',
    letter: 'A',
    label: 'Addition',
    definition: 'Post 2 adds something that wasn’t in Post 1 (a new claim, a false context, a different date, place or person).',
    color: '#2B7C8C',
    tint: '#EAF2F4',
  },
];

export const VOTE_CATEGORY: Record<VoteCategory, VoteCategoryDef> = Object.fromEntries(
  VOTE_CATEGORIES.map((c) => [c.key, c])
) as Record<VoteCategory, VoteCategoryDef>;

/**
 * Vigie's reading in the new categories, until the links are labelled again with them.
 * Returns null when there is nothing to vote on.
 */
// TODO(decision): temporary mapping from the old AI labels. TWISTED_IT is shown as a provisional
// Exaggeration (it may really be an Omission or an Addition); CALLS_IT_OUT, UNLABELED and UNRELATED
// get no vote. Remove once the labelling is re-run with the four categories.
export function vigieReading(relation: AiStamp): { category: VoteCategory; provisional: boolean } | null {
  if (relation === 'SAME_STORY') return { category: 'FAITHFUL', provisional: false };
  if (relation === 'TWISTED_IT') return { category: 'EXAGGERATION', provisional: true };
  return null;
}
