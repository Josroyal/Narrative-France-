export type AiStamp = 'SAME_STORY' | 'TWISTED_IT' | 'CALLS_IT_OUT' | 'UNRELATED' | 'UNLABELED';
export type AiTriageBand = 'PRUNED' | 'GRAY_ZONE_SWITCHBOARD' | 'AUTO_DRAFT';
export type AiVigieStatus = 'promoted' | 'sybil_blocked' | 'none';
export type AiFieldMode = 'ecosystem' | 'triage';
export type AiPlatform = 'x' | 'web' | 'telegram';
export type AiExtendedPlatform = 'x' | 'web' | 'telegram' | 'instagram' | 'facebook' | 'tiktok';
export type AiVerificationState = 'uncertain' | 'unverified_ai' | 'consensus' | 'contested';
export type AiFocus =
  | { kind: 'case'; id: string }
  | { kind: 'signal'; id: string }
  | { kind: 'finding'; id: string }
  | { kind: 'submission'; id: string }
  | null;

export interface AiUserSubmission {
  id: string;
  caseId: string;
  sourcePlatform: 'x' | 'web' | 'telegram' | 'instagram' | 'facebook' | 'tiktok';
  targetPlatform: 'x' | 'web' | 'telegram' | 'instagram' | 'facebook' | 'tiktok';
  sourceAuthor: string;
  sourceText: string;
  sourceUrl?: string;
  targetAuthor: string;
  targetText: string;
  confidence: number;
  bgeSim: number;
  stage: 'prefilter' | 'accepted' | 'challenged' | 'validated' | 'rejected';
  verificationState: AiVerificationState;
  clustersReached: number;
  rawVotes: number;
  effWeight: number;
  framingShift: string;
  twistedSpans: string[];
  sx: number;
  sy: number;
}

export interface AiSubCluster {
  id: string;
  title: string;
  summary: string;
  size: number;
  cx: number;
  cy: number;
  radius: number;
  /** where this AI group sits inside its opened story on the category map (unit disc) */
  mx?: number;
  my?: number;
}

export interface AiCaseMeta {
  id: string;
  num: string;
  title: string;
  image: string | null;
  noteText: string | null;
  posts: number;
  edgesDb: number;
  noteDelayHours: number | null;
  centroidX: number;
  centroidY: number;
  subclusters: AiSubCluster[];
  /** where the story sits inside its category on the category map (unit square) */
  mapX?: number;
  mapY?: number;
}

export interface AiPostLite {
  id: string;
  caseId: string;
  platform: AiPlatform;
  author: string;
  createdIso: string | null;
  text: string;
  image: string | null;
  views: number;
  likes: number;
  retweets: number;
  quotes: number;
  replies: number;
  engagement: number;
  sx: number;
  sy: number;
  subclusterId: string;
  /** place inside its story (mx, my) and inside its AI group (gx, gy) on the category map (unit disc) */
  mx?: number;
  my?: number;
  gx?: number;
  gy?: number;
}

export interface AiSignalItem {
  id: string;
  caseId: string;
  sourceId: string;
  targetId: string;
  sourcePlatform: AiPlatform;
  targetPlatform: AiPlatform;
  sourceAuthor: string;
  targetAuthor: string;
  isCrossPlatform: boolean;
  deltaTMs: number | null;
  bgeSim: number;
  rerankScore: number;
  confidence: number;
  triageBand: AiTriageBand;
  labeled: boolean;
  relation: AiStamp;
  llmConfidence: number | null;
  mediumRelation: string | null;
  largeRelation: string | null;
  disputed: boolean;
  twistedSpans: string[];
  framingShift: string;
  techniques: string[];
  impactScore: number;
  views: number;
  likes: number;
  retweets: number;
  quotes: number;
  replies: number;
  engagement: number;
  sx: number;
  sy: number;
  vigieStatus: AiVigieStatus;
  vigieRawVotes: number;
  vigieEffWeight: number;
  vigieK: number;
  semanticNeighbors: string[];
}

export interface AiCaseSimilarity {
  a: string;
  b: string;
  sim: number;
}

export interface AiAtlasMeta {
  provider: string;
  albertModels: Record<string, string>;
  semanticSource: string;
  totalPosts: number;
  totalCases: number;
  totalStructuralEdges: number;
  medianNoteDelayHours: number;
  triageThresholds: {
    grayLow: number;
    grayHigh: number;
  };
  ablation: Array<Record<string, string | number>>;
  chosenHybridModel: string;
  openStreamMultiGenre: {
    top1_same_case_accuracy?: number;
    top5_same_case_purity?: number;
  };
  sourceRetrieval: Array<Record<string, string | number>>;
  llmEval: {
    labeledEdgesCount: number;
    stampDistribution: Record<string, number>;
    anchorUnrelatedAccuracy: number;
    anchorNoteCitesAccuracy: number;
    mediumVsLargeAgreement: number;
    mediumVsLargeKappa: number;
    twistedSpanGroundingRate: number;
  };
  vigieSimulation: {
    syntheticVoters: boolean;
    naivePrecision: number;
    vigiePrecision: number;
    sybilBlocked: number;
    promotedCount: number;
    switchboardShifts: number;
  };
}

export interface AiAtlasData {
  meta: AiAtlasMeta;
  cases: AiCaseMeta[];
  caseSimilarities: AiCaseSimilarity[];
  /** story pairs in one category whose bge-m3 vectors, centred, are alike (≥ 0.25) */
  storyBridges?: AiCaseSimilarity[];
  posts: AiPostLite[];
  signals: AiSignalItem[];
}

export interface AiFindingItem {
  id: string;
  figure: string;
  text: string;
  signalIds: string[];
  tone?: 'cut' | 'note' | 'ink';
}

export interface AiBandCounts {
  pruned: number;
  gray: number;
  auto: number;
  visible: number;
}

export interface AiStampFilters {
  TWISTED_IT: boolean;
  CALLS_IT_OUT: boolean;
  SAME_STORY: boolean;
  disputedOnly: boolean;
  UNLABELED: boolean;
  UNRELATED: boolean;
}
