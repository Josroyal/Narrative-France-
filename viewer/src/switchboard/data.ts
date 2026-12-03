import type {
  ActionMeta,
  ArchiveCase,
  AvatarOption,
  BeatInfo,
  BellCurveDistribution,
  BellCurvePoint,
  CardResult,
  CaseGraphLayout,
  CityId,
  CityInfo,
  DeskInk,
  DeskInkId,
  GraphEdgeItem,
  GraphNodeItem,
  GraphPoint,
  InspectableNode,
  OperatorArchetype,
  OperatorProfile,
  OperatorRankInfo,
  ShiftCard,
  ShiftData,
  ShiftRank,
  ShiftRankBadge,
  ShiftSummaryData,
  StampAction,
  UnlockableStampDef,
  UnlockableStampKey,
  WordToken,
} from './types';
import { currentLang, translate } from '../i18n/i18n';

/** strings built here (receipts, inspect cards) read the language when they are built */
const tr = (en: string, vars?: Record<string, string | number>) => translate(currentLang(), en, vars);

/** the twisted words to match, in the language the post is shown in */
export const bullseyeFor = (x: { bullseyeWords?: string[]; bullseyeWordsFr?: string[] }): string[] =>
  (currentLang() === 'fr' && x.bullseyeWordsFr) || x.bullseyeWords || [];

export const BELL_CURVE_MEAN = 66;
export const BELL_CURVE_STD = 15;

/** Polygon coordinates for the 120x115 France radar map SVG. */
export const FRANCE_OUTLINE_POINTS =
  '58,8 78,18 98,36 94,58 104,78 88,98 66,104 42,98 22,82 18,54 28,34 40,22';

export const CITY_COORDS: Record<CityId, CityInfo> = {
  LYON: { id: 'LYON', name: 'Lyon', x: 78, y: 66 },
  PARIS: { id: 'PARIS', name: 'Paris', x: 58, y: 34 },
  MARSEILLE: { id: 'MARSEILLE', name: 'Marseille', x: 82, y: 92 },
  LILLE: { id: 'LILLE', name: 'Lille', x: 64, y: 18 },
  BORDEAUX: { id: 'BORDEAUX', name: 'Bordeaux', x: 34, y: 74 },
};

export const CITIES: CityId[] = ['LYON', 'PARIS', 'MARSEILLE', 'LILLE', 'BORDEAUX'];

export const DESK_INKS: DeskInk[] = [
  {
    id: 'red',
    name: 'Classic Press Red',
    short: 'Red Ink',
    color: '#E1000F',
    bg: '#FCE4E5',
    unlockCondition: 'Standard Press Corps issue',
    defaultUnlocked: true,
  },
  {
    id: 'cyan',
    name: 'Neon Cyan Ink',
    short: 'Cyan Ink',
    color: '#1C1C1C',
    bg: '#ECE9E1',
    unlockCondition: 'Signal Scout standard issue',
    defaultUnlocked: true,
  },
  {
    id: 'gold',
    name: 'Gold Chief Ink',
    short: 'Gold Ink',
    color: '#1C1C1C',
    bg: '#EFEBE0',
    unlockCondition: 'Finish any shift with Rank A or S',
    defaultUnlocked: false,
  },
  {
    id: 'emerald',
    name: 'Observatory Emerald',
    short: 'Emerald Ink',
    color: '#0E7C55',
    bg: '#E3F1EA',
    unlockCondition: 'Finish a shift with all 3 fuses intact',
    defaultUnlocked: false,
  },
];

/** Everyday non-political beats only — zero political profiling. */
export const BEATS: BeatInfo[] = [
  {
    id: 'transit',
    icon: '🚆',
    label: 'TRANSIT',
    description: 'Regional rail, metro & commuter alerts',
  },
  {
    id: 'tech',
    icon: '💻',
    label: 'TECH',
    description: 'Service outages, apps & consumer tech',
  },
  {
    id: 'health',
    icon: '🏥',
    label: 'HEALTH',
    description: 'Hospitals, pharmacies & public health notices',
  },
  {
    id: 'sports',
    icon: '⚽',
    label: 'SPORTS',
    description: 'Matches, clubs & stadium rumors',
  },
  {
    id: 'campus',
    icon: '🎓',
    label: 'CAMPUS',
    description: 'Schools, universities & exam updates',
  },
  {
    id: 'local',
    icon: '🌦️',
    label: 'LOCAL LIFE',
    description: 'Local weather, utilities & neighborhood news',
  },
];

export const AVATARS: AvatarOption[] = [
  { id: 'headphones', index: 0, name: 'Headphones', emoji: '🎧', accent: '#1C1C1C' },
  { id: 'press_hat', index: 1, name: 'Press Hat', emoji: '🗞️', accent: '#1C1C1C' },
  { id: 'retro_glasses', index: 2, name: 'Retro Glasses', emoji: '👓', accent: '#0E7C55' },
  { id: 'night_owl', index: 3, name: 'Night Owl', emoji: '🦉', accent: '#1C1C1C' },
];

export const UNLOCKABLE_STAMPS: UnlockableStampDef[] = [
  {
    key: 'twistSniper',
    icon: '🎯',
    name: 'Twist Sniper',
    description: "Spot a #1 bull's-eye twisted word",
  },
  {
    key: 'noiseCutter',
    icon: '✂️',
    name: 'Noise Cutter',
    description: 'Snip an unrelated noise transmission',
  },
  {
    key: 'zeroFuse',
    icon: '⚡',
    name: 'Zero-Fuse Pro',
    description: 'Complete a shift with all 3 signal fuses intact',
  },
  {
    key: 'transitWatch',
    icon: '🚆',
    name: 'Transit Watch',
    description: 'Map Case #42 (The Commuter Train Surcharge)',
  },
  {
    key: 'worldDesk',
    icon: '🌍',
    name: 'World Desk',
    description: 'Map Case #43 (The Cancelled Summit Rumor)',
  },
];

export const STAMP_ACTION_ORDER: StampAction[] = [
  'SAME_STORY',
  'TWISTED_IT',
  'CALLS_IT_OUT',
  'UNRELATED',
];

export const ACTION_META: Record<StampAction, ActionMeta> = {
  SAME_STORY: {
    action: 'SAME_STORY',
    label: 'Same story',
    shortLabel: 'Same Story',
    description: 'Repeats the same claim faithfully',
    stamp: 'CONNECTED',
    emoji: '🔗',
    color: '#1C1C1C',
    bgTint: 'rgba(28, 28, 28, 0.02)',
    shortcutKey: '1',
  },
  TWISTED_IT: {
    action: 'TWISTED_IT',
    label: 'Twisted it',
    shortLabel: 'Twisted It',
    description: 'Exaggerates, crops, or changes the meaning',
    stamp: 'TWISTED!',
    emoji: '🖍️',
    color: '#E1000F',
    bgTint: 'rgba(225, 0, 15, 0.04)',
    shortcutKey: '2',
  },
  CALLS_IT_OUT: {
    action: 'CALLS_IT_OUT',
    label: 'Calls it out',
    shortLabel: 'Calls It Out',
    description: 'Pushes back on Post 1',
    stamp: 'PUSHBACK',
    emoji: '🛡️',
    color: '#0E7C55',
    bgTint: 'rgba(14, 124, 85, 0.04)',
    shortcutKey: '3',
  },
  UNRELATED: {
    action: 'UNRELATED',
    label: 'Unrelated',
    shortLabel: 'Unrelated',
    description: 'Noise — not about the same rumor',
    stamp: 'NOISE CUT',
    emoji: '✂️',
    color: '#55534D',
    bgTint: 'rgba(28, 28, 28, 0.02)',
    shortcutKey: '4',
  },
};

/**
 * Fixed 2D branching coordinates (percentages 0..100) matching vigie_switchboard.html:
 * 0: Origin -> 1: Link 1 -> 2: Link 2 -> { 3: Noise (right), 4: Escalation (left) -> 5: Debunk (bottom) }
 */
export const GRAPH_POSITIONS: readonly GraphPoint[] = [
  { x: 50, y: 12 }, // 0: Origin
  { x: 50, y: 31 }, // 1: Link 1
  { x: 50, y: 50 }, // 2: Link 2
  { x: 77, y: 69 }, // 3: Link 3 (branches right — noise!)
  { x: 25, y: 69 }, // 4: Link 4 (branches left — escalation!)
  { x: 50, y: 88 }, // 5: Link 5 (bottom — debunk!)
];

export const SHIFTS: ShiftData[] = [
  {
    id: 1,
    caseNum: 42,
    title: 'THE COMMUTER TRAIN SURCHARGE',
    originLabel: 'Transit Notice',
    reachNum: 18.4,
    reachReaders: 18400,
    reachText:
      'Demo figure: about 18,400 simulated readers can now see where this story started.',
    cards: [
      {
        index: 0,
        parentNodeIdx: 0,
        nodeLabel: 'Local News',
        beatNote: 'Verified faithful summary attached to the original Transit Notice.',
        postA: {
          icon: '🏛️',
          source: 'Regional Transit Authority',
          time: '08:15',
          text: 'Starting this autumn, 4 pilot regional train stations will test contactless bank-card tap-in at ticket gates. Standard ticket prices remain unchanged.',
        },
        postB: {
          icon: '📰',
          source: '@LilleTransitNews',
          time: '09:40',
          text: 'Four regional stations are testing contactless tap-to-pay bank cards this fall. Officials confirm regular fares are not changing.',
        },
        idealAction: 'SAME_STORY',
        bullseyeWords: [],
        crowdPulse: { SAME_STORY: 86, TWISTED_IT: 7, CALLS_IT_OUT: 4, UNRELATED: 3 },
      },
      {
        index: 1,
        parentNodeIdx: 1,
        nodeLabel: 'Viral Claim',
        beatNote:
          'Mutation point pinned! Optional card tap-in was twisted into a mandatory surcharge.',
        postA: {
          icon: '📰',
          source: '@LilleTransitNews',
          time: '09:40',
          text: 'Four regional stations are testing contactless tap-to-pay bank cards this fall. Officials confirm regular fares are not changing.',
        },
        postB: {
          icon: '🚨',
          source: '@AlerteUsagers',
          time: '11:20',
          text: 'BREAKING: Regional trains are rolling out a mandatory biometric card surcharge on every commuter starting next month!',
        },
        idealAction: 'TWISTED_IT',
        bullseyeWords: ['mandatory', 'surcharge', 'biometric'],
        bullseyeWordsFr: ['obligatoire', 'surtaxe', 'biométrique'],
        crowdPulse: { TWISTED_IT: 91, SAME_STORY: 4, CALLS_IT_OUT: 3, UNRELATED: 2 },
      },
      {
        index: 2,
        parentNodeIdx: 2,
        nodeLabel: 'Weather Noise',
        beatNote:
          'Side branch pruned! Unrelated Lille rain alert kept out of the official rumor chain.',
        postA: {
          icon: '🚨',
          source: '@AlerteUsagers',
          time: '11:20',
          text: 'BREAKING: Regional trains are rolling out a mandatory biometric card surcharge on every commuter starting next month!',
        },
        postB: {
          icon: '🌧️',
          source: '@MeteoNordLive',
          time: '12:05',
          text: 'Heavy rain near Lille caused 20-minute delays on two morning commuter lines today. Expect wet platforms until 14:00.',
        },
        idealAction: 'UNRELATED',
        bullseyeWords: [],
        crowdPulse: { UNRELATED: 89, SAME_STORY: 5, TWISTED_IT: 4, CALLS_IT_OUT: 2 },
      },
      {
        index: 3,
        parentNodeIdx: 2,
        nodeLabel: 'Cash Ban',
        beatNote:
          'Second escalation mapped! The surcharge story turned into a nationwide cash-ban claim.',
        postA: {
          icon: '🚨',
          source: '@AlerteUsagers',
          time: '11:20',
          text: 'BREAKING: Regional trains are rolling out a mandatory biometric card surcharge on every commuter starting next month!',
        },
        postB: {
          icon: '🔥',
          source: '@InfoChocFR',
          time: '13:10',
          text: 'It gets worse: they are officially banning paper tickets and cash across all French train stations by December!',
        },
        idealAction: 'TWISTED_IT',
        bullseyeWords: ['banning', 'paper', 'cash'],
        bullseyeWordsFr: ['interdisent', 'papier', 'espèces'],
        crowdPulse: { TWISTED_IT: 88, SAME_STORY: 6, CALLS_IT_OUT: 3, UNRELATED: 3 },
      },
      {
        index: 4,
        parentNodeIdx: 4,
        nodeLabel: 'Fact-Check',
        beatNote:
          'Full trail mapped! A post pushing back now links all the way to the origin.',
        postA: {
          icon: '🔥',
          source: '@InfoChocFR',
          time: '13:10',
          text: 'It gets worse: they are officially banning paper tickets and cash across all French train stations by December!',
        },
        postB: {
          icon: '✅',
          source: '@Claire_Journaliste',
          time: '14:45',
          text: 'False. The official notice only adds optional card tap-in at 4 pilot stations. Paper tickets, cash, and fares are completely untouched.',
        },
        idealAction: 'CALLS_IT_OUT',
        bullseyeWords: [],
        crowdPulse: { CALLS_IT_OUT: 93, TWISTED_IT: 4, SAME_STORY: 2, UNRELATED: 1 },
      },
    ],
  },
  {
    id: 2,
    caseNum: 43,
    title: 'THE CANCELLED SUMMIT RUMOR',
    originLabel: 'Press Release',
    reachNum: 24.2,
    reachReaders: 24200,
    reachText:
      'Demo figure: about 24,200 simulated readers can now see where this story started.',
    cards: [
      {
        index: 0,
        parentNodeIdx: 0,
        nodeLabel: 'Regional Wire',
        beatNote: 'Faithful regional pickup linked back to the original press release.',
        postA: {
          icon: '🏛️',
          source: 'Diplomatic Press Office',
          time: '07:30',
          text: "Our delegation has requested a routine scheduling review of tomorrow's bilateral working group agenda.",
        },
        postB: {
          icon: '🌐',
          source: '@EuroWireDesk',
          time: '08:20',
          text: "A delegation says it has asked for a routine scheduling review of tomorrow's bilateral working group.",
        },
        idealAction: 'SAME_STORY',
        bullseyeWords: [],
        crowdPulse: { SAME_STORY: 85, TWISTED_IT: 7, CALLS_IT_OUT: 5, UNRELATED: 3 },
      },
      {
        index: 1,
        parentNodeIdx: 1,
        nodeLabel: 'Cancel Claim',
        beatNote:
          'Mutation point pinned! A routine scheduling review was twisted into an abrupt summit collapse.',
        postA: {
          icon: '🌐',
          source: '@EuroWireDesk',
          time: '08:20',
          text: "A delegation says it has asked for a routine scheduling review of tomorrow's bilateral working group.",
        },
        postB: {
          icon: '🚨',
          source: '@FlashGeopol',
          time: '09:55',
          text: 'CONFIRMED: Emergency summit abruptly cancelled tonight amid total diplomatic collapse!',
        },
        idealAction: 'TWISTED_IT',
        bullseyeWords: ['CONFIRMED:', 'cancelled', 'collapse!'],
        bullseyeWordsFr: ['CONFIRMÉ', 'annulé', 'débâcle'],
        crowdPulse: { TWISTED_IT: 92, SAME_STORY: 3, CALLS_IT_OUT: 3, UNRELATED: 2 },
      },
      {
        index: 2,
        parentNodeIdx: 2,
        nodeLabel: 'Sports Noise',
        beatNote:
          'Noise branch snipped! Unrelated Lyon football tweet removed from the case graph.',
        postA: {
          icon: '🚨',
          source: '@FlashGeopol',
          time: '09:55',
          text: 'CONFIRMED: Emergency summit abruptly cancelled tonight amid total diplomatic collapse!',
        },
        postB: {
          icon: '⚽',
          source: '@StadeLyonFan',
          time: '10:30',
          text: "Tickets for Sunday's derby match in Lyon are officially sold out in under twelve minutes!",
        },
        idealAction: 'UNRELATED',
        bullseyeWords: [],
        crowdPulse: { UNRELATED: 95, SAME_STORY: 2, TWISTED_IT: 2, CALLS_IT_OUT: 1 },
      },
      {
        index: 3,
        parentNodeIdx: 2,
        nodeLabel: 'Border Closure',
        beatNote:
          'Panic escalation pinned! The cancellation claim spawned an emergency border-closure claim.',
        postA: {
          icon: '🚨',
          source: '@FlashGeopol',
          time: '09:55',
          text: 'CONFIRMED: Emergency summit abruptly cancelled tonight amid total diplomatic collapse!',
        },
        postB: {
          icon: '🗺️',
          source: '@RumeurDirect',
          time: '11:40',
          text: 'Emergency border closure order just leaked — cross-border flights could be grounded before midnight!',
        },
        idealAction: 'TWISTED_IT',
        bullseyeWords: ['border', 'closure', 'grounded'],
        bullseyeWordsFr: ['fermeture', 'frontières', 'cloués'],
        crowdPulse: { TWISTED_IT: 90, SAME_STORY: 5, CALLS_IT_OUT: 3, UNRELATED: 2 },
      },
      {
        index: 4,
        parentNodeIdx: 4,
        nodeLabel: 'Fact-Check',
        beatNote:
          'Case graph complete! The fact-check callout restores the original press release.',
        postA: {
          icon: '🗺️',
          source: '@RumeurDirect',
          time: '11:40',
          text: 'Emergency border closure order just leaked — cross-border flights could be grounded before midnight!',
        },
        postB: {
          icon: '✅',
          source: '@VerifEurope',
          time: '12:25',
          text: 'No summit was cancelled and no borders are closing. The rumor began from a routine scheduling press release.',
        },
        idealAction: 'CALLS_IT_OUT',
        bullseyeWords: [],
        crowdPulse: { CALLS_IT_OUT: 94, TWISTED_IT: 3, SAME_STORY: 2, UNRELATED: 1 },
      },
    ],
  },
];

/** Pre-unlocked Archive Case #41 for the Operator ID Card Case Archive. */
export const ARCHIVE_CASE_41: ArchiveCase = {
  caseNum: 41,
  title: 'THE HOSPITAL WING CLOSURE',
  originLabel: 'City Council PDF',
  reachNum: 14.8,
  reachReaders: 14800,
  reachText: 'Demo figure: about 14,800 simulated readers saw the mapped trail once separate groups agreed.',
  nodes: [
    {
      label: 'City Council PDF',
      icon: '🏛️',
      action: 'ORIGIN',
      parent: -1,
      source: 'Lyon Municipal Health Bulletin',
      time: '08:00',
      text: 'East wing outpatient reception will relocate to the newly renovated Building B next Monday for 6 weeks of HVAC upgrades. All emergency and inpatient services continue uninterrupted.',
    },
    {
      label: 'Local Paper',
      icon: '📰',
      action: 'SAME_STORY',
      parent: 0,
      source: '@RhoneSanteLocal',
      time: '09:15',
      text: 'Heads up for patients: East wing outpatient check-in moves temporarily to Building B during six weeks of air-conditioning work. ER stays fully open.',
    },
    {
      label: 'Viral Panic',
      icon: '🚨',
      action: 'TWISTED_IT',
      parent: 1,
      source: '@UrgenceInfos69',
      time: '10:40',
      text: 'SHOCKING: City hospital is secretly shutting down its entire east wing next week with zero replacement beds!',
      bullseyeWords: ['secretly', 'shutting', 'zero'],
      bullseyeWordsFr: ['secret', 'ferme', 'aucun'],
    },
    {
      label: 'Parking Tweet',
      icon: '🚗',
      action: 'UNRELATED',
      parent: 2,
      source: '@TraficLyonEst',
      time: '11:05',
      text: 'Delivery van blocking the right lane near Part-Dieu parking entrance — expect a 10-minute slowdown.',
    },
    {
      label: 'Closure Claim',
      icon: '🔥',
      action: 'TWISTED_IT',
      parent: 2,
      source: '@AlerteQuartier',
      time: '12:15',
      text: 'Confirmed by a friend: the whole emergency room is permanently closing this Friday and ambulances are being turned away!',
      bullseyeWords: ['permanently', 'closing', 'turned'],
      bullseyeWordsFr: ['définitivement', 'ferment', 'refoulées'],
    },
    {
      label: 'Doctor Callout',
      icon: '✅',
      action: 'CALLS_IT_OUT',
      parent: 4,
      source: '@Dr_Moreau_CHU',
      time: '13:30',
      text: 'Completely false. Our ER is 100% open 24/7. Only the outpatient front desk is moving across the courtyard for 6 weeks of ventilation upgrades.',
    },
  ],
};

/* ============================================================================
   PURE GAMEPLAY & ANALYTICS HELPERS
   ============================================================================ */

export function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function tokenizePostText(text: string, bullseyeWords: string[]): WordToken[] {
  const cleanTargets = new Set(bullseyeWords.map(normalizeWord).filter(Boolean));
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((raw, index) => {
      const normalized = normalizeWord(raw);
      return {
        index,
        raw,
        normalized,
        isBullseye: normalized.length > 0 && cleanTargets.has(normalized),
      };
    });
}

export function checkBullseyeMatch(
  highlightedWords: string[],
  bullseyeWords: string[],
): boolean {
  if (bullseyeWords.length === 0 || highlightedWords.length === 0) return false;
  const cleanTargets = new Set(bullseyeWords.map(normalizeWord).filter(Boolean));
  return highlightedWords.some((w) => cleanTargets.has(normalizeWord(w)));
}

export function getCityInfo(cityIdx: number): CityInfo {
  const safeIdx = ((cityIdx % CITIES.length) + CITIES.length) % CITIES.length;
  return CITY_COORDS[CITIES[safeIdx]];
}

export function getDeskInk(inkId: DeskInkId): DeskInk {
  return DESK_INKS.find((ink) => ink.id === inkId) ?? DESK_INKS[0];
}

export function getRadarCities(myCity: CityId, cardIndex: number): CityId[] {
  const otherCities = CITIES.filter((c) => c !== myCity);
  return [
    myCity,
    otherCities[cardIndex % otherCities.length],
    otherCities[(cardIndex + 2) % otherCities.length],
  ];
}

export function evaluateCardAction(
  card: ShiftCard,
  action: StampAction,
  highlightedWords: string[],
  currentClarity: number,
  currentCombo: number,
  currentFuses: number,
  myCity: CityId,
): {
  result: CardResult;
  nextClarity: number;
  nextCombo: number;
  nextFuses: number;
} {
  const isMatch = action === card.idealAction;
  const hitBullseye =
    action === 'TWISTED_IT' && checkBullseyeMatch(highlightedWords, bullseyeFor(card));

  let clarityGain: number;
  let nextClarity: number;
  let nextCombo: number;
  let nextFuses: number;
  let blewFuse: boolean;

  if (isMatch) {
    blewFuse = false;
    clarityGain = 18 + (hitBullseye ? 5 : 0);
    nextClarity = Math.min(100, currentClarity + clarityGain);
    nextCombo = Math.min(5, currentCombo + 1);
    nextFuses = currentFuses;
  } else {
    blewFuse = true;
    clarityGain = 6;
    nextClarity = Math.min(100, currentClarity + 6);
    nextCombo = 1;
    nextFuses = Math.max(0, currentFuses - 1);
  }

  const result: CardResult = {
    cardIndex: card.index,
    action,
    isMatch,
    hitBullseye,
    blewFuse,
    clarityGain,
    comboAfter: nextCombo,
    highlightedWords: [...highlightedWords],
    radarCities: getRadarCities(myCity, card.index),
  };

  return { result, nextClarity, nextCombo, nextFuses };
}

/**
 * Exact normal-distribution top-X% calculation from vigie_switchboard.html
 * (mean = 66, std = 15).
 */
export function calcTopPct(scorePct: number): number {
  const z = (scorePct - BELL_CURVE_MEAN) / BELL_CURVE_STD;
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  let p =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  if (z > 0) p = 1 - p;
  return Math.max(1, Math.min(99, Math.round((1 - p) * 100)));
}

export function buildBellCurve(scorePct: number, buckets = 35): BellCurveDistribution {
  const clampedScore = Math.max(0, Math.min(100, Math.round(scorePct)));
  const topPct = calcTopPct(clampedScore);
  const playerIndex = Math.min(
    buckets - 1,
    Math.max(0, Math.round((clampedScore / 100) * (buckets - 1))),
  );

  const points: BellCurvePoint[] = [];
  for (let i = 0; i < buckets; i++) {
    const xVal = (i / (buckets - 1)) * 100;
    const density = Math.exp(
      -0.5 * Math.pow((xVal - BELL_CURVE_MEAN) / BELL_CURVE_STD, 2),
    );
    points.push({
      index: i,
      scorePct: Math.round(xVal),
      density,
      isPlayer: i === playerIndex,
      isAbovePlayer: i > playerIndex,
    });
  }

  return {
    mean: BELL_CURVE_MEAN,
    std: BELL_CURVE_STD,
    playerScore: clampedScore,
    topPct,
    playerIndex,
    points,
  };
}

export function getShiftRankBadge(score: number, fuses: number): ShiftRankBadge {
  if (score >= 92 && fuses >= 2) {
    return { rank: 'S', label: 'CHIEF ANALYST', color: '#0E7C55', bgColor: '#E3F1EA' };
  }
  if (score >= 78) {
    return { rank: 'A', label: 'SENIOR OPERATOR', color: '#1C1C1C', bgColor: '#ECE9E1' };
  }
  if (score >= 58) {
    return { rank: 'B', label: 'FIELD OPERATOR', color: '#1C1C1C', bgColor: '#EFEBE0' };
  }
  return { rank: 'C', label: 'ROOKIE DESK', color: '#55534D', bgColor: '#F1EEE6' };
}

export function getOperatorArchetype(
  bullseyes: number,
  fuses: number,
  score: number,
  results: CardResult[],
): OperatorArchetype {
  if (bullseyes >= 2) {
    return {
      id: 'twist_sniper',
      emoji: '🎯',
      label: 'TWIST SNIPER',
      fullLabel: '🎯 TWIST SNIPER',
    };
  }
  if (fuses === 3 && score >= 85) {
    return {
      id: 'zero_fuse',
      emoji: '⚡',
      label: 'ZERO-FUSE PRO',
      fullLabel: '⚡ ZERO-FUSE PRO',
    };
  }
  if (results.some((r) => r.action === 'UNRELATED' && r.isMatch)) {
    return {
      id: 'noise_cutter',
      emoji: '✂️',
      label: 'NOISE CUTTER',
      fullLabel: '✂️ NOISE CUTTER',
    };
  }
  return {
    id: 'signal_scout',
    emoji: '📡',
    label: 'SIGNAL SCOUT',
    fullLabel: '📡 SIGNAL SCOUT',
  };
}

export function getOperatorRankInfo(xp: number): OperatorRankInfo {
  if (xp >= 750) {
    return { title: 'DESK CHIEF', next: 'MAX RANK', pct: 100, cap: 750, minXp: 750 };
  }
  if (xp >= 550) {
    return {
      title: 'TWIST SNIPER',
      next: 'DESK CHIEF',
      pct: Math.round(((xp - 550) / 200) * 100),
      cap: 750,
      minXp: 550,
    };
  }
  if (xp >= 420) {
    return {
      title: 'WIRE OPERATOR',
      next: 'TWIST SNIPER',
      pct: Math.round(((xp - 420) / 130) * 100),
      cap: 550,
      minXp: 420,
    };
  }
  return {
    title: 'SIGNAL SCOUT',
    next: 'WIRE OPERATOR',
    pct: Math.round((xp / 420) * 100),
    cap: 420,
    minXp: 0,
  };
}

export function buildShareReceipt(
  shift: ShiftData,
  city: CityId,
  rank: ShiftRank,
  score: number,
  topPct: number,
  maxCombo: number,
  archetype: OperatorArchetype,
  results: CardResult[],
): string {
  const emojis = results.map((r) => ACTION_META[r.action].emoji).join(' ');
  return [
    tr('VIGIE SWITCHBOARD · Case #{c} ({city})', { c: shift.caseNum, city }),
    tr('Rank {r} · {s}% Clarity · ahead of {p}% of simulated players', { r: rank, s: score, p: 100 - topPct }),
    emojis,
    tr('Max Combo: x{m} · {a}', { m: maxCombo, a: tr(archetype.fullLabel) }),
  ].join('\n');
}

export function buildShiftGraphLayout(
  shift: ShiftData,
  results: Array<CardResult | undefined>,
  completedCount: number,
): CaseGraphLayout {
  const originPost = shift.cards[0].postA;
  const nodes: GraphNodeItem[] = [
    {
      nodeIdx: 0,
      parentNodeIdx: -1,
      unlocked: true,
      action: 'ORIGIN',
      icon: originPost.icon,
      label: shift.originLabel,
      pos: GRAPH_POSITIONS[0],
      post: originPost,
      beatNote: 'Starting source of this rumor trail.',
    },
  ];

  const edges: GraphEdgeItem[] = [];

  shift.cards.forEach((card, i) => {
    const res = results[i];
    const unlocked = i < completedCount && Boolean(res);
    const action: StampAction = res ? res.action : card.idealAction;
    const nodeIdx = i + 1;
    const fromPos = GRAPH_POSITIONS[card.parentNodeIdx];
    const toPos = GRAPH_POSITIONS[nodeIdx];

    nodes.push({
      nodeIdx,
      parentNodeIdx: card.parentNodeIdx,
      unlocked,
      action,
      icon: card.postB.icon,
      label: card.nodeLabel,
      pos: toPos,
      post: card.postB,
      highlightedWords: res?.highlightedWords,
      bullseyeWords: bullseyeFor(card),
      isMatch: res?.isMatch,
      hitBullseye: res?.hitBullseye,
      beatNote: card.beatNote,
    });

    edges.push({
      id: `edge-${card.parentNodeIdx}-${nodeIdx}`,
      fromNodeIdx: card.parentNodeIdx,
      toNodeIdx: nodeIdx,
      from: fromPos,
      to: toPos,
      mid: { x: (fromPos.x + toPos.x) / 2, y: (fromPos.y + toPos.y) / 2 },
      action,
      unlocked,
    });
  });

  return {
    caseNum: shift.caseNum,
    title: shift.title,
    originLabel: shift.originLabel,
    nodes,
    edges,
  };
}

export function buildArchiveGraphLayout(archive: ArchiveCase): CaseGraphLayout {
  const nodes: GraphNodeItem[] = archive.nodes.map((n, idx) => ({
    nodeIdx: idx,
    parentNodeIdx: n.parent,
    unlocked: true,
    action: n.action,
    icon: n.icon,
    label: n.label,
    pos: GRAPH_POSITIONS[idx] ?? GRAPH_POSITIONS[GRAPH_POSITIONS.length - 1],
    post: {
      icon: n.icon,
      source: n.source,
      time: n.time,
      text: n.text,
    },
    bullseyeWords: bullseyeFor(n),
  }));

  const edges: GraphEdgeItem[] = [];
  archive.nodes.forEach((n, idx) => {
    if (idx === 0 || n.action === 'ORIGIN' || n.parent < 0) return;
    const fromPos = GRAPH_POSITIONS[n.parent];
    const toPos = GRAPH_POSITIONS[idx];
    edges.push({
      id: `archive-${archive.caseNum}-edge-${n.parent}-${idx}`,
      fromNodeIdx: n.parent,
      toNodeIdx: idx,
      from: fromPos,
      to: toPos,
      mid: { x: (fromPos.x + toPos.x) / 2, y: (fromPos.y + toPos.y) / 2 },
      action: n.action,
      unlocked: true,
    });
  });

  return {
    caseNum: archive.caseNum,
    title: archive.title,
    originLabel: archive.originLabel,
    nodes,
    edges,
  };
}

export function buildInspectableNode(
  shift: ShiftData,
  nodeIdx: number,
  results: Array<CardResult | undefined>,
): InspectableNode | null {
  if (nodeIdx === 0) {
    const post = shift.cards[0].postA;
    return {
      nodeIdx: 0,
      badge: tr('01 · ORIGIN'),
      badgeColor: '#1C1C1C',
      source: post.source,
      icon: post.icon,
      time: post.time,
      text: tr(post.text),
      metaText: tr('Starting source of this rumor trail.'),
      action: 'ORIGIN',
    };
  }

  const cardIdx = nodeIdx - 1;
  const card = shift.cards[cardIdx];
  const res = results[cardIdx];
  if (!card || !res) return null;

  const meta = ACTION_META[res.action];
  let metaText = tr('{e} Stamped: {l}', { e: meta.emoji, l: tr(meta.label).toUpperCase() });
  if (res.highlightedWords.length > 0) {
    metaText += tr(' · Twisted words: {w}', { w: res.highlightedWords.map((w) => tr('“{w}”', { w })).join(', ') });
  }

  return {
    nodeIdx,
    badge: `${String(nodeIdx + 1).padStart(2, '0')} · ${tr(meta.stamp)}`,
    badgeColor: meta.color,
    source: card.postB.source,
    icon: card.postB.icon,
    time: card.postB.time,
    text: tr(card.postB.text),
    metaText,
    action: res.action,
    highlightedWords: res.highlightedWords,
    bullseyeWords: bullseyeFor(card),
  };
}

export function buildArchiveInspectableNode(
  archive: ArchiveCase,
  nodeIdx: number,
): InspectableNode | null {
  const node = archive.nodes[nodeIdx];
  if (!node) return null;

  if (node.action === 'ORIGIN') {
    return {
      nodeIdx,
      badge: tr('01 · ORIGIN'),
      badgeColor: '#1C1C1C',
      source: node.source,
      icon: node.icon,
      time: node.time,
      text: tr(node.text),
      metaText: tr('Archived starting source of this rumor trail.'),
      action: 'ORIGIN',
    };
  }

  const meta = ACTION_META[node.action];
  return {
    nodeIdx,
    badge: `${String(nodeIdx + 1).padStart(2, '0')} · ${tr(meta.stamp)}`,
    badgeColor: meta.color,
    source: node.source,
    icon: node.icon,
    time: node.time,
    text: tr(node.text),
    metaText: tr('{e} Archived stamp: {l}', { e: meta.emoji, l: tr(meta.label).toUpperCase() }),
    action: node.action,
    bullseyeWords: bullseyeFor(node),
  };
}

export function applyCompletedShiftToProfile(
  profile: OperatorProfile,
  shift: ShiftData,
  results: CardResult[],
  score: number,
  maxCombo: number,
  bullseyes: number,
  fusesRemaining: number,
): {
  profile: OperatorProfile;
  summary: ShiftSummaryData;
  isFirstCompletion: boolean;
} {
  const roundedScore = Math.round(score);
  const topPct = calcTopPct(roundedScore);
  const rankBadge = getShiftRankBadge(roundedScore, fusesRemaining);
  const archetype = getOperatorArchetype(bullseyes, fusesRemaining, roundedScore, results);
  const city = getCityInfo(profile.cityIdx).id;
  const shareReceipt = buildShareReceipt(
    shift,
    city,
    rankBadge.rank,
    roundedScore,
    topPct,
    maxCombo,
    archetype,
    results,
  );

  const isFirstCompletion = !profile.completedShifts[shift.caseNum];

  const nextStamps = { ...profile.stamps };
  const newlyUnlockedStamps: UnlockableStampKey[] = [];
  const unlockStamp = (key: UnlockableStampKey) => {
    if (!nextStamps[key]) {
      nextStamps[key] = true;
      newlyUnlockedStamps.push(key);
    }
  };

  if (bullseyes >= 1) unlockStamp('twistSniper');
  if (results.some((r) => r.action === 'UNRELATED' && r.isMatch)) unlockStamp('noiseCutter');
  if (fusesRemaining === 3) unlockStamp('zeroFuse');
  if (shift.caseNum === 42) unlockStamp('transitWatch');
  if (shift.caseNum === 43) unlockStamp('worldDesk');

  const nextUnlockedInks = [...profile.unlockedInks];
  const newlyUnlockedInks: DeskInkId[] = [];
  const unlockInk = (inkId: DeskInkId) => {
    if (!nextUnlockedInks.includes(inkId)) {
      nextUnlockedInks.push(inkId);
      newlyUnlockedInks.push(inkId);
    }
  };

  if (rankBadge.rank === 'S' || rankBadge.rank === 'A') {
    unlockInk('gold');
  }
  if (fusesRemaining === 3) {
    unlockInk('emerald');
  }

  const nextPunchDays = [...profile.punchDays];
  let nextStreakDays = profile.streakDays;
  const nextTeletype = [...profile.teletype];

  if (bullseyes > 0) {
    nextTeletype.unshift(
      `🎯 Bull's-Eye! Your highlight on Case #${shift.caseNum} matched the #1 twisted word.`,
    );
  }

  let nextRumorsUnmasked = profile.rumorsUnmasked;
  let nextPeopleReachedK = profile.peopleReachedK;
  let nextCasesLive = profile.casesLive;
  let nextXp = profile.xp;
  let nextAvgTopPct = profile.avgTopPct;

  if (isFirstCompletion) {
    nextRumorsUnmasked += 1;
    nextPeopleReachedK = Math.round((profile.peopleReachedK + shift.reachNum) * 10) / 10;
    nextCasesLive += 1;
    nextXp += 140 + (rankBadge.rank === 'S' ? 40 : rankBadge.rank === 'A' ? 20 : 0);
    if (nextPunchDays[13] === 'TODAY') {
      nextPunchDays[13] = rankBadge.rank;
      nextStreakDays += 1;
    }
    nextAvgTopPct = Math.max(1, Math.round((profile.avgTopPct + topPct) / 2));
    nextTeletype.unshift(
      `✓ Case #${shift.caseNum} (${shift.title}): separate groups agreed, so its links count (demo).`,
    );
  }

  const updatedProfile: OperatorProfile = {
    ...profile,
    xp: nextXp,
    rumorsUnmasked: nextRumorsUnmasked,
    peopleReachedK: nextPeopleReachedK,
    casesLive: nextCasesLive,
    streakDays: nextStreakDays,
    avgTopPct: nextAvgTopPct,
    unlockedInks: nextUnlockedInks,
    stamps: nextStamps,
    punchDays: nextPunchDays,
    teletype: nextTeletype.slice(0, 12),
    completedShifts: {
      ...profile.completedShifts,
      [shift.caseNum]: {
        rank: rankBadge.rank,
        score: roundedScore,
        topPct,
        maxCombo,
        bullseyes,
        fusesRemaining,
        completedAt: new Date().toISOString(),
        results: results.map((r) => ({
          ...r,
          highlightedWords: [...r.highlightedWords],
          radarCities: [...r.radarCities],
        })),
      },
    },
  };

  const summary: ShiftSummaryData = {
    shiftId: shift.id,
    caseNum: shift.caseNum,
    title: shift.title,
    score: roundedScore,
    topPct,
    rank: rankBadge.rank,
    rankBadge,
    archetype,
    maxCombo,
    bullseyes,
    fusesRemaining,
    readersHelped: shift.reachReaders,
    reachText: shift.reachText,
    results,
    shareReceipt,
    newlyUnlockedStamps,
    newlyUnlockedInks,
  };

  return { profile: updatedProfile, summary, isFirstCompletion };
}
