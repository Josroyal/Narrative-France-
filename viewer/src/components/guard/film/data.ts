/* Every figure the Guard film shows, derived at runtime from the three data files.
   Nothing here is typed in by hand: if a piece is missing, deriveFilmData throws. */
import type { AiAtlasData } from '../../../aifield/types';
import type { VigieEvent, VigieRun } from '../../../vigie/types';
import { assetUrl } from '../../../assetUrl';

export interface FilmDot {
  id: string;
  bot: boolean;
  group: string;
}

export interface FilmGroup {
  id: string;
  label: string;
  size: number;
  botShare: number;
}

export interface FilmData {
  atlasCases: number;
  atlasLinks: number;
  atlasGray: number;
  grayLow: number;
  grayHigh: number;
  naiveThreshold: number;
  entryVouchers: string[];
  entryInvites: number;
  dots: FilmDot[];
  groups: FilmGroup[];
  botParent: Record<string, string>;
  botHome: string;
  decoyRejectors: number;
  decoyTitle: string;
  penalty: number;
  consensus: { communityLabel: string; surveyLabel: string }[];
  lyonVoices: number;
  seed: number;
}

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Guard film: missing ${what}`);
  return value;
}

function releaseOf(run: VigieRun, signalId: string) {
  const ev = run.events.find((e) => e.type === 'signal_released' && e.payload.signal_id === signalId);
  return ev && ev.type === 'signal_released' ? ev : undefined;
}

export function deriveFilmData(run: VigieRun, naive: VigieRun, atlas: AiAtlasData): FilmData {
  /* AI atlas (real data) */
  const thresholds = need(atlas.meta?.triageThresholds, 'atlas triage thresholds');
  const atlasLinks = need(atlas.signals, 'atlas links').length;
  const atlasGray = atlas.signals.filter((s) => s.triageBand === 'GRAY_ZONE_SWITCHBOARD').length;

  /* naive run: counting votes labels the hoax after N confirmations */
  const naiveRelease = need(releaseOf(naive, 'sig_redteam'), "naive run's red-team release");

  /* bots: the 200-member coordinated cluster */
  const botCluster = need(
    [...run.clusters].sort((a, b) => b.member_count - a.member_count)[0],
    'coordinated attacker cluster',
  );
  const bots = new Set(botCluster.members);

  /* invites: who let the bots in */
  const vouchers = new Set<string>();
  const direct = new Map<string, string>();
  const botEdges = new Map<string, string[]>();
  for (const [u, v] of run.vouch_edges) {
    const ub = bots.has(u);
    const vb = bots.has(v);
    if (ub && vb) {
      botEdges.set(u, [...(botEdges.get(u) ?? []), v]);
      botEdges.set(v, [...(botEdges.get(v) ?? []), u]);
    } else if (ub !== vb) {
      const person = ub ? v : u;
      const bot = ub ? u : v;
      vouchers.add(person);
      if (!direct.has(bot) || person < (direct.get(bot) as string)) direct.set(bot, person);
    }
  }
  const botParent: Record<string, string> = {};
  const queue = [...direct.keys()].sort();
  for (const b of queue) botParent[b] = direct.get(b) as string;
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const nb of [...(botEdges.get(cur) ?? [])].sort()) {
      if (!(nb in botParent)) {
        botParent[nb] = botParent[cur];
        queue.push(nb);
      }
    }
  }

  /* survey (profile) groups */
  const clusters = need(run.survey_clusters, 'survey clusters');
  const dots: FilmDot[] = [...run.sentinels]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((s) => ({ id: s.id, bot: bots.has(s.id), group: need(s.survey_cluster, `survey cluster of ${s.id}`) }));
  const groups: FilmGroup[] = clusters.map((c) => {
    const members = dots.filter((d) => d.group === c.id);
    return { id: c.id, label: c.label, size: c.size, botShare: members.filter((d) => d.bot).length / Math.max(1, members.length) };
  });
  const botCounts = new Map<string, number>();
  for (const d of dots) if (d.bot) botCounts.set(d.group, (botCounts.get(d.group) ?? 0) + 1);
  const homeId = [...botCounts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0];
  const botHome = need(clusters.find((c) => c.id === homeId), "bots' home cluster").label;

  /* the decoy */
  const rejected = run.events.filter((e) => e.type === 'canary_rejected');
  const decoyId = need(rejected[0]?.type === 'canary_rejected' ? rejected[0].payload.signal_id : undefined, 'decoy rejections');
  const decoyTitle = need(run.signals.find((s) => s.id === decoyId), 'decoy signal').title;

  /* the real consensus on the water twist, in the order the groups first stamped it */
  const twist = need(releaseOf(run, 'sig_water_twist'), 'water twist release').payload;
  const groupLabels = need(twist.independence_group_labels, 'independence group labels');
  const surveyLabels = need(twist.survey_cluster_labels, 'survey cluster labels');
  const commOf = new Map<string, string>();
  for (const c of run.communities) for (const m of c.members) commOf.set(m, c.label);
  const firstAt = (label: string) =>
    Math.min(
      ...run.events
        .filter((e: VigieEvent) => e.type === 'confirmation' && e.payload.signal_id === 'sig_water_twist')
        .filter((e) => e.type === 'confirmation' && commOf.get(e.payload.sentinel_id) === label)
        .map((e) => e.t_ms),
    );
  const consensus = groupLabels
    .map((communityLabel, i) => ({ communityLabel, surveyLabel: surveyLabels[i] }))
    .sort((a, b) => firstAt(a.communityLabel) - firstAt(b.communityLabel));

  return {
    atlasCases: need(atlas.meta.totalCases, 'atlas case count'),
    atlasLinks,
    atlasGray,
    grayLow: thresholds.grayLow,
    grayHigh: thresholds.grayHigh,
    naiveThreshold: naiveRelease.payload.raw_confirmations,
    entryVouchers: [...vouchers].sort(),
    entryInvites: direct.size,
    dots,
    groups,
    botParent,
    botHome,
    decoyRejectors: rejected.length,
    decoyTitle,
    penalty: need(run.meta.config?.weights?.canary_penalty, 'canary penalty'),
    consensus,
    lyonVoices: need(run.meta.config?.scenario?.coreg_cluster_size, 'Lyon co-reporting group size'),
    seed: need(run.meta.seed, 'simulation seed'),
  };
}

export async function loadFilmData(): Promise<FilmData> {
  const get = async <T,>(url: string): Promise<T> => {
    const r = await fetch(assetUrl(url));
    if (!r.ok) throw new Error(`Guard film: ${url} returned ${r.status}`);
    return (await r.json()) as T;
  };
  const [run, naive, atlas] = await Promise.all([
    get<VigieRun>('/vigie/demo_run.json'),
    get<VigieRun>('/vigie/demo_run_naive.json'),
    get<AiAtlasData>('/ai/ai_atlas.json'),
  ]);
  const data = deriveFilmData(run, naive, atlas);
  if (import.meta.env.DEV) {
    const { dots, groups, botParent, consensus, entryVouchers, ...scalars } = data;
    console.table({
      ...scalars,
      entryVouchers: entryVouchers.length,
      dots: dots.length,
      bots: dots.filter((d) => d.bot).length,
      groups: groups.length,
      botsWithParent: Object.keys(botParent).length,
      consensus: consensus.map((c) => c.communityLabel).join(' → '),
    });
  }
  return data;
}
