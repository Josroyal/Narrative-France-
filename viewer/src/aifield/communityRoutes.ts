import type { AiAtlasData } from './types';
import type { VoteCategory } from './voteCategories';

/**
 * What readers have already done on the stories: the links they verified (these make the
 * Verified route), and the stories whose Verified route still needs readers.
 * Static for now, like the votes; a backend would serve the same shape.
 */
export interface Contributor {
  handle: string;
  /** links this reader has checked across the Observatory */
  checked: number;
}

export interface VerifiedLink {
  caseId: string;
  linkId: string;
  /** the source and the post on the Verified route that the link joins */
  sourceId: string;
  targetId: string;
  /** Vigie's real signal this demo link is drawn from (its % and its place among the links) */
  fromSignalId: string;
  /** the reading most readers gave */
  reading: VoteCategory;
  readers: number;
  agreed: number;
  contributors: Contributor[];
}

const VERIFIED_LINKS: VerifiedLink[] = [
  {
    caseId: 'tech-001',
    // businessinsider.com → @zerohedge's "Elon please hire Jensen", the post that starts the chain:
    // both are stops on the Verified route
    linkId: 'INFERRED:web:59b283a5aab908ef->x:2120658425550135333',
    sourceId: 'web:59b283a5aab908ef',
    targetId: 'x:2120658425550135333',
    fromSignalId: 'INFERRED:web:59b283a5aab908ef->x:2120742216285221102',
    reading: 'ADDITION',
    readers: 128,
    agreed: 117,
    contributors: [
      { handle: 'lea_mrt', checked: 64 },
      { handle: 'tom.rvl', checked: 51 },
      { handle: 'samir_k', checked: 47 },
      { handle: 'julie_dbs', checked: 39 },
      { handle: 'noah.fact', checked: 33 },
      { handle: 'ines_ve', checked: 28 },
      { handle: 'marc_obs', checked: 22 },
      { handle: 'chloe_lt', checked: 19 },
      { handle: 'yanis_r', checked: 14 },
      { handle: 'emma.vrf', checked: 11 },
      { handle: 'hugo_pdl', checked: 9 },
      { handle: 'sarah.nm', checked: 6 },
    ],
  },
];

/** stories where readers haven't checked enough links yet for a Verified route */
const ROUTE_NEEDS_READERS = new Set(['tech-003']);

/**
 * The atlas with each verified link in place: Vigie's strongest link on the story is redrawn to end
 * on the post the Verified route shows, so both views show the same link.
 */
export function withVerifiedLinks(atlas: AiAtlasData): AiAtlasData {
  const byId = new Map(VERIFIED_LINKS.map((v) => [v.fromSignalId, v]));
  if (!atlas.signals.some((s) => byId.has(s.id))) return atlas;
  const posts = new Map(atlas.posts.map((p) => [p.id, p]));
  return {
    ...atlas,
    signals: atlas.signals.map((s) => {
      const v = byId.get(s.id);
      const post = v && posts.get(v.targetId);
      if (!v || !post) return s;
      const src = posts.get(v.sourceId);
      const at = (iso?: string | null) => (iso ? Date.parse(iso) : NaN);
      const gap = at(post.createdIso) - at(src?.createdIso);
      return {
        ...s,
        id: v.linkId,
        targetId: post.id,
        targetAuthor: post.author,
        deltaTMs: Number.isFinite(gap) ? gap : s.deltaTMs,
        views: post.views,
        likes: post.likes,
        retweets: post.retweets,
        quotes: post.quotes,
        replies: post.replies,
        engagement: post.engagement,
        impactScore: post.views,
      };
    }),
  };
}

export const verifiedLinkOf = (caseId: string) => VERIFIED_LINKS.find((v) => v.caseId === caseId) ?? null;
export const isVerifiedLink = (linkId: string) => VERIFIED_LINKS.some((v) => v.linkId === linkId);
export const routeNeedsReaders = (caseId: string) => ROUTE_NEEDS_READERS.has(caseId);
