import type { VoteCategory } from './voteCategories';

export type { VoteCategory } from './voteCategories';

/** A reader's answer to the poll on one link. */
export interface LinkVote {
  /** the signal / bridge id */
  linkId: string;
  agree: boolean;
  /**
   * How the reader was asked, when not "Do you agree?": Vigie's two readings disagreed ('unsure'),
   * or Vigie had no reading and the reader suggested one ('suggest')
   */
  askedAs?: 'unsure' | 'suggest';
  /** required when agree === false */
  category?: VoteCategory;
  /** optional, at most 280 characters */
  comment?: string;
  /** ISO date */
  at: string;
}

export interface VoteTally {
  agree: number;
  disagree: number;
  byCategory: Record<VoteCategory, number>;
}

/** A link a reader suggests as a source for a story, after voting. */
export interface SourceSuggestion {
  caseId: string;
  url: string;
  at: string;
}

/**
 * Where votes live. The site is static (GitHub Pages), so today this is localStorage: one vote per
 * link per browser. A hosted backend (Supabase, Firebase) only needs another object with this shape;
 * the UI does not change.
 *
 * Votes never change Vigie's confidence or its displayed reading.
 */
export interface VoteStore {
  get(linkId: string): LinkVote | null;
  /** rejects if agree === false and no category */
  submit(vote: LinkVote): Promise<void>;
  /** for later use: nothing displays it yet */
  tally(linkId: string): VoteTally;
  suggestSource(suggestion: SourceSuggestion): Promise<void>;
}

export const COMMENT_MAX = 280;

const VOTES_KEY = 'vigie.linkVotes.v1';
const SOURCES_KEY = 'vigie.sourceSuggestions.v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function createLocalVoteStore(): VoteStore {
  const all = () => readJson<Record<string, LinkVote>>(VOTES_KEY, {});
  return {
    get(linkId) {
      return all()[linkId] ?? null;
    },
    async submit(vote) {
      if (!vote.agree && !vote.category) throw new Error('A disagreeing vote needs a category.');
      const clean: LinkVote = {
        linkId: vote.linkId,
        agree: vote.agree,
        ...(vote.askedAs ? { askedAs: vote.askedAs } : {}),
        at: vote.at,
        ...(vote.agree ? {} : { category: vote.category }),
        ...(!vote.agree && vote.comment?.trim() ? { comment: vote.comment.trim().slice(0, COMMENT_MAX) } : {}),
      };
      localStorage.setItem(VOTES_KEY, JSON.stringify({ ...all(), [vote.linkId]: clean }));
    },
    tally(linkId) {
      const v = all()[linkId];
      const byCategory: Record<VoteCategory, number> = { FAITHFUL: 0, OMISSION: 0, EXAGGERATION: 0, ADDITION: 0 };
      if (v?.category) byCategory[v.category] = 1;
      return { agree: v?.agree ? 1 : 0, disagree: v && !v.agree ? 1 : 0, byCategory };
    },
    async suggestSource(s) {
      const list = readJson<SourceSuggestion[]>(SOURCES_KEY, []);
      localStorage.setItem(SOURCES_KEY, JSON.stringify([...list, s]));
    },
  };
}

export const voteStore: VoteStore = createLocalVoteStore();
