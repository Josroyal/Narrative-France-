/**
 * Vigie Switchboard — Core TypeScript Types
 * Pure domain types for shifts, 4-stamp links, word highlighting,
 * 2D Case Board graph layout, bell curve analytics, operator profile, and SFX.
 */

/** The 4 editorial relationship stamps — never True/False. */
export type StampAction =
  | 'SAME_STORY'
  | 'TWISTED_IT'
  | 'CALLS_IT_OUT'
  | 'UNRELATED';

/** Node action on the 2D Case Board graph (includes the root origin node). */
export type GraphNodeAction = StampAction | 'ORIGIN';

export type ShiftRank = 'S' | 'A' | 'B' | 'C';

export type PunchDayValue = ShiftRank | 'TODAY';

export type CityId = 'LYON' | 'PARIS' | 'MARSEILLE' | 'LILLE' | 'BORDEAUX';

export type DeskInkId = 'red' | 'cyan' | 'gold' | 'emerald';

export type BeatId = 'transit' | 'tech' | 'health' | 'sports' | 'campus' | 'local';

export type AvatarId = 'headphones' | 'press_hat' | 'retro_glasses' | 'night_owl';

export type UnlockableStampKey =
  | 'twistSniper'
  | 'noiseCutter'
  | 'zeroFuse'
  | 'transitWatch'
  | 'worldDesk';

export type SwitchboardTab = 'desk' | 'idcard';

export type DeskScreen = 'start' | 'play' | 'graph_beat' | 'finale';

export type ScopeMode = 'calm' | 'surge' | 'static';

export type SfxCue =
  | 'keyClick'
  | 'switchOn'
  | 'switchOff'
  | 'teleprinter'
  | 'paperToss'
  | 'plotterDraw'
  | 'pinThunk'
  | 'markerSwipe'
  | 'stampThunk'
  | 'scissorsSnip'
  | 'electricZap'
  | 'shieldThud'
  | 'comboChime'
  | 'bullseye'
  | 'fuseBlow'
  | 'victoryFanfare'
  | 'pinDrop';

export interface ActionMeta {
  action: StampAction;
  label: string;
  shortLabel: string;
  description: string;
  stamp: string;
  emoji: string;
  color: string;
  bgTint: string;
  shortcutKey: '1' | '2' | '3' | '4';
}

export interface PostItem {
  icon: string;
  source: string;
  time: string;
  text: string;
}

export interface WordToken {
  index: number;
  raw: string;
  normalized: string;
  isBullseye: boolean;
}

export type CrowdPulse = Record<StampAction, number>;

export interface ShiftCard {
  index: number;
  parentNodeIdx: number;
  nodeLabel: string;
  beatNote: string;
  postA: PostItem;
  postB: PostItem;
  idealAction: StampAction;
  bullseyeWords: string[];
  /** the same twisted words as they appear in the French text of postB */
  bullseyeWordsFr?: string[];
  crowdPulse: CrowdPulse;
}

export interface ShiftData {
  id: number;
  caseNum: number;
  title: string;
  originLabel: string;
  /** Reach in thousands (e.g. 18.4 -> 18,400 readers). */
  reachNum: number;
  /** Exact reader count for animated counters (e.g. 18400). */
  reachReaders: number;
  reachText: string;
  cards: ShiftCard[];
}

export interface GraphPoint {
  /** Percentage 0..100 along horizontal axis. */
  x: number;
  /** Percentage 0..100 along vertical axis. */
  y: number;
}

export interface GraphNodeItem {
  nodeIdx: number;
  parentNodeIdx: number;
  unlocked: boolean;
  action: GraphNodeAction;
  icon: string;
  label: string;
  pos: GraphPoint;
  post?: PostItem;
  highlightedWords?: string[];
  bullseyeWords?: string[];
  isMatch?: boolean;
  hitBullseye?: boolean;
  beatNote?: string;
}

export interface GraphEdgeItem {
  id: string;
  fromNodeIdx: number;
  toNodeIdx: number;
  from: GraphPoint;
  to: GraphPoint;
  mid: GraphPoint;
  action: StampAction;
  unlocked: boolean;
}

export interface CaseGraphLayout {
  caseNum: number;
  title: string;
  originLabel: string;
  nodes: GraphNodeItem[];
  edges: GraphEdgeItem[];
}

export interface ArchiveNodeDef {
  label: string;
  icon: string;
  action: GraphNodeAction;
  parent: number;
  source: string;
  time: string;
  text: string;
  bullseyeWords?: string[];
  bullseyeWordsFr?: string[];
}

export interface ArchiveCase {
  caseNum: number;
  title: string;
  originLabel: string;
  reachNum: number;
  reachReaders: number;
  reachText: string;
  nodes: ArchiveNodeDef[];
}

export interface CardResult {
  cardIndex: number;
  action: StampAction;
  isMatch: boolean;
  hitBullseye: boolean;
  blewFuse: boolean;
  clarityGain: number;
  comboAfter: number;
  highlightedWords: string[];
  radarCities: CityId[];
}

export interface ShiftRankBadge {
  rank: ShiftRank;
  label: string;
  color: string;
  bgColor: string;
}

export interface OperatorArchetype {
  id: 'twist_sniper' | 'zero_fuse' | 'noise_cutter' | 'signal_scout';
  emoji: string;
  label: string;
  fullLabel: string;
}

export interface BellCurvePoint {
  index: number;
  scorePct: number;
  density: number;
  isPlayer: boolean;
  isAbovePlayer: boolean;
}

export interface BellCurveDistribution {
  mean: number;
  std: number;
  playerScore: number;
  topPct: number;
  playerIndex: number;
  points: BellCurvePoint[];
}

export interface ShiftSummaryData {
  shiftId: number;
  caseNum: number;
  title: string;
  score: number;
  topPct: number;
  rank: ShiftRank;
  rankBadge: ShiftRankBadge;
  archetype: OperatorArchetype;
  maxCombo: number;
  bullseyes: number;
  fusesRemaining: number;
  readersHelped: number;
  reachText: string;
  results: CardResult[];
  shareReceipt: string;
  newlyUnlockedStamps: UnlockableStampKey[];
  newlyUnlockedInks: DeskInkId[];
}

export interface CompletedShiftRecord {
  rank: ShiftRank;
  score: number;
  topPct: number;
  maxCombo: number;
  bullseyes: number;
  fusesRemaining: number;
  completedAt: string;
  results: CardResult[];
}

export interface CityInfo {
  id: CityId;
  name: string;
  /** SVG coordinate on 120x115 France radar map. */
  x: number;
  y: number;
}

export interface DeskInk {
  id: DeskInkId;
  name: string;
  short: string;
  color: string;
  bg: string;
  unlockCondition: string;
  defaultUnlocked: boolean;
}

export interface BeatInfo {
  id: BeatId;
  icon: string;
  label: string;
  description: string;
}

export interface AvatarOption {
  id: AvatarId;
  index: number;
  name: string;
  emoji: string;
  accent: string;
}

export interface UnlockableStampDef {
  key: UnlockableStampKey;
  icon: string;
  name: string;
  description: string;
}

export interface OperatorRankInfo {
  title: string;
  next: string;
  pct: number;
  cap: number;
  minXp: number;
}

export interface OperatorProfile {
  callsign: string;
  badgeId: string;
  avatarIdx: number;
  cityIdx: number;
  inkId: DeskInkId;
  unlockedInks: DeskInkId[];
  xp: number;
  rumorsUnmasked: number;
  peopleReachedK: number;
  casesLive: number;
  streakDays: number;
  avgTopPct: number;
  completedShifts: Partial<Record<number, CompletedShiftRecord>>;
  activeBeats: BeatId[];
  stamps: Record<UnlockableStampKey, boolean>;
  punchDays: PunchDayValue[];
  teletype: string[];
  sfxEnabled: boolean;
}

export interface InspectableNode {
  nodeIdx: number;
  badge: string;
  badgeColor: string;
  source: string;
  icon: string;
  time: string;
  text: string;
  metaText: string;
  action: GraphNodeAction;
  highlightedWords?: string[];
  bullseyeWords?: string[];
}
