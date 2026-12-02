import { AVATARS, BEATS, CITIES, DESK_INKS } from './data';
import type {
  BeatId,
  CardResult,
  CityId,
  CompletedShiftRecord,
  DeskInkId,
  OperatorProfile,
  PunchDayValue,
  ShiftRank,
  StampAction,
  UnlockableStampKey,
} from './types';

export const STORAGE_KEY = 'vigie_switchboard_profile_v1';

const VALID_INKS = new Set<DeskInkId>(DESK_INKS.map((i) => i.id));
const VALID_BEATS = new Set<BeatId>(BEATS.map((b) => b.id));
const VALID_CITIES = new Set<CityId>(CITIES);
const VALID_ACTIONS = new Set<StampAction>([
  'SAME_STORY',
  'TWISTED_IT',
  'CALLS_IT_OUT',
  'UNRELATED',
]);
const VALID_RANKS = new Set<ShiftRank>(['S', 'A', 'B', 'C']);

export function createDefaultProfile(): OperatorProfile {
  return {
    callsign: 'OPERATOR-0492',
    badgeId: 'VG-0492',
    avatarIdx: 0,
    cityIdx: 0, // LYON
    inkId: 'red',
    unlockedInks: DESK_INKS.filter((ink) => ink.defaultUnlocked).map((ink) => ink.id),
    xp: 340,
    rumorsUnmasked: 10,
    peopleReachedK: 124.2,
    casesLive: 3,
    streakDays: 7,
    avgTopPct: 14,
    completedShifts: {},
    activeBeats: ['transit', 'tech', 'local'],
    stamps: {
      twistSniper: true,
      noiseCutter: true,
      zeroFuse: false,
      transitWatch: false,
      worldDesk: false,
    },
    punchDays: ['S', 'A', 'S', 'B', 'A', 'S', 'S', 'A', 'S', 'A', 'B', 'S', 'S', 'TODAY'],
    teletype: [
      '✓ Case #41 (Hospital Wing): separate groups agreed, so its links count (demo).',
      '✓ Your stamps agreed with 89% of simulated players (demo).',
    ],
    sfxEnabled: true,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeCardResult(raw: unknown, fallbackIdx: number): CardResult | null {
  if (!isRecord(raw)) return null;
  const action = raw.action;
  if (typeof action !== 'string' || !VALID_ACTIONS.has(action as StampAction)) {
    return null;
  }
  const highlightedWords = Array.isArray(raw.highlightedWords)
    ? raw.highlightedWords.filter((w): w is string => typeof w === 'string').slice(0, 3)
    : [];
  const radarCities = Array.isArray(raw.radarCities)
    ? raw.radarCities.filter(
        (c): c is CityId => typeof c === 'string' && VALID_CITIES.has(c as CityId),
      )
    : [];

  return {
    cardIndex: typeof raw.cardIndex === 'number' ? raw.cardIndex : fallbackIdx,
    action: action as StampAction,
    isMatch: Boolean(raw.isMatch),
    hitBullseye: Boolean(raw.hitBullseye),
    blewFuse: Boolean(raw.blewFuse),
    clarityGain: typeof raw.clarityGain === 'number' ? raw.clarityGain : 18,
    comboAfter: typeof raw.comboAfter === 'number' ? raw.comboAfter : 1,
    highlightedWords,
    radarCities,
  };
}

function sanitizeCompletedShift(raw: unknown): CompletedShiftRecord | null {
  if (!isRecord(raw)) return null;
  const rank = raw.rank;
  if (typeof rank !== 'string' || !VALID_RANKS.has(rank as ShiftRank)) return null;
  const rawResults = Array.isArray(raw.results) ? raw.results : [];
  const results = rawResults
    .map((item, idx) => sanitizeCardResult(item, idx))
    .filter((item): item is CardResult => item !== null);
  if (results.length === 0) return null;

  return {
    rank: rank as ShiftRank,
    score: typeof raw.score === 'number' ? Math.max(0, Math.min(100, Math.round(raw.score))) : 0,
    topPct: typeof raw.topPct === 'number' ? Math.max(1, Math.min(99, Math.round(raw.topPct))) : 50,
    maxCombo: typeof raw.maxCombo === 'number' ? Math.max(1, Math.min(5, Math.round(raw.maxCombo))) : 1,
    bullseyes: typeof raw.bullseyes === 'number' ? Math.max(0, Math.round(raw.bullseyes)) : 0,
    fusesRemaining:
      typeof raw.fusesRemaining === 'number'
        ? Math.max(0, Math.min(3, Math.round(raw.fusesRemaining)))
        : 3,
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt : new Date().toISOString(),
    results,
  };
}

function sanitizeProfile(raw: unknown): OperatorProfile {
  const defaults = createDefaultProfile();
  if (!isRecord(raw)) return defaults;

  const avatarIdx =
    typeof raw.avatarIdx === 'number' && Number.isInteger(raw.avatarIdx)
      ? ((raw.avatarIdx % AVATARS.length) + AVATARS.length) % AVATARS.length
      : defaults.avatarIdx;

  const cityIdx =
    typeof raw.cityIdx === 'number' && Number.isInteger(raw.cityIdx)
      ? ((raw.cityIdx % CITIES.length) + CITIES.length) % CITIES.length
      : defaults.cityIdx;

  const unlockedInksRaw = Array.isArray(raw.unlockedInks)
    ? raw.unlockedInks.filter(
        (id): id is DeskInkId => typeof id === 'string' && VALID_INKS.has(id as DeskInkId),
      )
    : [];
  const unlockedInksSet = new Set<DeskInkId>([...defaults.unlockedInks, ...unlockedInksRaw]);
  const unlockedInks = Array.from(unlockedInksSet);

  const inkCandidate =
    typeof raw.inkId === 'string' && VALID_INKS.has(raw.inkId as DeskInkId)
      ? (raw.inkId as DeskInkId)
      : defaults.inkId;
  const inkId = unlockedInksSet.has(inkCandidate) ? inkCandidate : defaults.inkId;

  const activeBeatsRaw = Array.isArray(raw.activeBeats)
    ? raw.activeBeats.filter(
        (id): id is BeatId => typeof id === 'string' && VALID_BEATS.has(id as BeatId),
      )
    : [];
  const activeBeats =
    activeBeatsRaw.length > 0 ? Array.from(new Set(activeBeatsRaw)) : defaults.activeBeats;

  const stamps: Record<UnlockableStampKey, boolean> = { ...defaults.stamps };
  if (isRecord(raw.stamps)) {
    const keys: UnlockableStampKey[] = [
      'twistSniper',
      'noiseCutter',
      'zeroFuse',
      'transitWatch',
      'worldDesk',
    ];
    for (const k of keys) {
      if (typeof raw.stamps[k] === 'boolean') {
        stamps[k] = raw.stamps[k] as boolean;
      }
    }
  }

  const punchDaysRaw = Array.isArray(raw.punchDays)
    ? raw.punchDays.filter(
        (v): v is PunchDayValue =>
          v === 'TODAY' || (typeof v === 'string' && VALID_RANKS.has(v as ShiftRank)),
      )
    : [];
  const punchDays = punchDaysRaw.length === 14 ? punchDaysRaw : defaults.punchDays;

  const teletypeRaw = Array.isArray(raw.teletype)
    ? raw.teletype.filter((line): line is string => typeof line === 'string' && line.trim().length > 0)
    : [];
  // log lines saved before the no-verdict copy pass are rewritten in today's wording
  const reword = (line: string) =>
    line
      .replace(/ hit 3-city consensus — live for journalists[.!]?/, ': separate groups agreed, so its links count (demo).')
      .replace(/^(✓ )?Your stamp matched (\d+)% of independent readers across France\./, '✓ Your stamps agreed with $2% of simulated players (demo).');
  const teletype = teletypeRaw.length > 0 ? teletypeRaw.slice(0, 12).map(reword) : defaults.teletype;

  const completedShifts: Partial<Record<number, CompletedShiftRecord>> = {};
  if (isRecord(raw.completedShifts)) {
    for (const [key, val] of Object.entries(raw.completedShifts)) {
      const caseNum = Number(key);
      if (!Number.isInteger(caseNum)) continue;
      const sanitized = sanitizeCompletedShift(val);
      if (sanitized) {
        completedShifts[caseNum] = sanitized;
      }
    }
  }

  return {
    callsign:
      typeof raw.callsign === 'string' && raw.callsign.trim().length > 0
        ? raw.callsign.trim().slice(0, 24)
        : defaults.callsign,
    badgeId:
      typeof raw.badgeId === 'string' && raw.badgeId.trim().length > 0
        ? raw.badgeId.trim().slice(0, 16)
        : defaults.badgeId,
    avatarIdx,
    cityIdx,
    inkId,
    unlockedInks,
    xp: typeof raw.xp === 'number' && Number.isFinite(raw.xp) ? Math.max(0, Math.round(raw.xp)) : defaults.xp,
    rumorsUnmasked:
      typeof raw.rumorsUnmasked === 'number' && Number.isFinite(raw.rumorsUnmasked)
        ? Math.max(0, Math.round(raw.rumorsUnmasked))
        : defaults.rumorsUnmasked,
    peopleReachedK:
      typeof raw.peopleReachedK === 'number' && Number.isFinite(raw.peopleReachedK)
        ? Math.max(0, Math.round(raw.peopleReachedK * 10) / 10)
        : defaults.peopleReachedK,
    casesLive:
      typeof raw.casesLive === 'number' && Number.isFinite(raw.casesLive)
        ? Math.max(0, Math.round(raw.casesLive))
        : defaults.casesLive,
    streakDays:
      typeof raw.streakDays === 'number' && Number.isFinite(raw.streakDays)
        ? Math.max(0, Math.round(raw.streakDays))
        : defaults.streakDays,
    avgTopPct:
      typeof raw.avgTopPct === 'number' && Number.isFinite(raw.avgTopPct)
        ? Math.max(1, Math.min(99, Math.round(raw.avgTopPct)))
        : defaults.avgTopPct,
    completedShifts,
    activeBeats,
    stamps,
    punchDays,
    teletype,
    sfxEnabled: typeof raw.sfxEnabled === 'boolean' ? raw.sfxEnabled : defaults.sfxEnabled,
  };
}

export function loadProfile(): OperatorProfile {
  if (typeof window === 'undefined') return createDefaultProfile();
  try {
    const serialized = window.localStorage.getItem(STORAGE_KEY);
    if (!serialized) return createDefaultProfile();
    const parsed: unknown = JSON.parse(serialized);
    return sanitizeProfile(parsed);
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: OperatorProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota or private-mode access errors.
  }
}

export function resetProfile(): OperatorProfile {
  const fresh = createDefaultProfile();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage access errors.
    }
  }
  return fresh;
}
