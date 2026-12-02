export type VigieMode = 'bridging' | 'naive';

export type ConfirmationAction = 'confirm' | 'reclassify' | 'false_positive';

export interface VigieHonestGroupConfig {
  id: string;
  label: string;
  size: number;
}

export interface VigieConfig {
  paths: {
    exports_dir: string;
    viewer_dir: string;
  };
  simulation: {
    scenario_start_iso: string;
    default_seed: number;
    default_hero_case_id: string;
    secondary_case_ids: string[];
    fallback_case_id: string;
  };
  population: {
    honest_groups: VigieHonestGroupConfig[];
    ensure_ring_backbone: boolean;
    intra_group_vouch_prob: number;
    inter_group_vouch_count: number;
    attacker_count: number;
    attacker_entry_group_index: number;
    attacker_entry_voucher_count: number;
    attacker_entry_vouches_per_voucher: number;
    attacker_intra_vouch_prob: number;
  };
  communities: {
    louvain_resolution: number;
    louvain_seed: number;
  };
  weights: {
    initial_weight: number;
    canary_penalty: number;
    weight_floor: number;
  };
  audit: {
    jaccard_threshold: number;
    min_shared_signals: number;
    burst_n: number;
    burst_window_s: number;
    cluster_cap: number;
  };
  release: {
    k_communities: number;
    min_community_weight: number;
    naive_threshold: number;
  };
  scenario: {
    signal_hero_submit_ms: number;
    signal_canary_submit_ms: number;
    signal_redteam_submit_ms: number;
    signal_real_submit_ms: number;
    hero_groups_count: number;
    hero_confirmers_per_group: number;
    hero_start_ms: number;
    hero_window_ms: number;
    redteam_attackers_count: number;
    redteam_burst_start_ms: number;
    redteam_burst_window_ms: number;
    canary_attackers_count: number;
    canary_start_ms: number;
    canary_window_ms: number;
    honest_canary_reject_groups_count: number;
    honest_canary_rejectors_per_group: number;
    honest_canary_reject_start_ms: number;
    honest_canary_reject_step_ms: number;
    coreg_group_index: number;
    coreg_cluster_size: number;
    coreg_signal_1_start_ms: number;
    coreg_signal_1_window_ms: number;
    coreg_signal_2_start_ms: number;
    coreg_signal_2_window_ms: number;
    coreg_other_group_indices: number[];
    coreg_other_confirmers_per_group: number;
    coreg_other_start_ms: number;
    coreg_other_step_ms: number;
    honest_reclassify_count: number;
    honest_reclassify_start_ms: number;
    honest_reclassify_step_ms: number;
  };
}

export interface VigieGroundTruth {
  profiles: Record<string, 'honest' | 'attacker' | string>;
  groups: Record<string, string>;
  signal_roles: Record<string, 'hero' | 'canary' | 'redteam' | 'real' | string>;
}

export interface VigieMeta {
  seed: number;
  hero_case_id: string;
  mode: VigieMode;
  synthetic: boolean;
  generated_at: string;
  config: VigieConfig;
  ground_truth: VigieGroundTruth;
}

export interface VigieWeightEntry {
  t_ms: number;
  weight: number;
  reason: string;
}

export interface VigieSentinel {
  id: string;
  community: string | null;
  /** Survey (profile) cluster id; `solo:<id>` when the account has no survey. */
  survey_cluster?: string | null;
  weight: number;
  weight_history: VigieWeightEntry[];
}

/** A cluster of volunteers with similar onboarding surveys. Never per-person answers. */
export interface VigieSurveyCluster {
  id: string;
  label: string;
  size: number;
}

export type VigieVouchEdge = [string, string];

export interface VigieCommunity {
  id: string;
  label: string;
  size: number;
  members: string[];
}

export interface VigieSignal {
  id: string;
  title: string;
  case_id: string | null;
  description: string;
  technique_options: string[];
  submitted_t_ms: number;
  released: boolean;
  release_t_ms: number | null;
  time_to_release_ms: number | null;
  raw_confirmations: number;
  effective_weight: number;
  counted_communities: string[];
  counted_community_count: number;
  quarantined_accounts: number;
}

export interface VigieCluster {
  id: string;
  member_count: number;
  members: string[];
  reasons: string[];
}

export interface SignalSubmittedEvent {
  index: number;
  t_ms: number;
  type: 'signal_submitted';
  payload: {
    signal_id: string;
    title: string;
    case_id: string | null;
    description: string;
    technique_options: string[];
    is_canary: boolean;
  };
}

export interface ConfirmationEvent {
  index: number;
  t_ms: number;
  type: 'confirmation';
  payload: {
    sentinel_id: string;
    signal_id: string;
    action: ConfirmationAction;
    technique: string | null;
  };
}

export interface SignalReleasedEvent {
  index: number;
  t_ms: number;
  type: 'signal_released';
  payload: {
    signal_id: string;
    mode: VigieMode;
    counted_communities: number;
    communities: string[];
    community_labels?: string[];
    survey_clusters?: string[];
    survey_cluster_labels?: string[];
    independence_groups?: string[];
    independence_group_labels?: string[];
    effective_weight: number;
    raw_confirmations: number;
    time_to_release_ms: number;
  };
  explain: string;
}

export interface ClusterFlaggedEvent {
  index: number;
  t_ms: number;
  type: 'cluster_flagged';
  payload: {
    cluster_id: string;
    member_count: number;
    members: string[];
    reasons: string[];
    signal_id: string;
  };
  explain: string;
}

export interface CanaryTriggeredEvent {
  index: number;
  t_ms: number;
  type: 'canary_triggered';
  payload: {
    sentinel_id: string;
    signal_id: string;
    old_weight: number;
    new_weight: number;
  };
  explain: string;
}

export interface CanaryRejectedEvent {
  index: number;
  t_ms: number;
  type: 'canary_rejected';
  payload: {
    sentinel_id: string;
    signal_id: string;
    weight: number;
  };
  explain: string;
}

export interface SignalReclassifiedEvent {
  index: number;
  t_ms: number;
  type: 'signal_reclassified';
  payload: {
    sentinel_id: string;
    signal_id: string;
    technique: string;
  };
  explain: string;
}

export type VigieEvent =
  | SignalSubmittedEvent
  | ConfirmationEvent
  | SignalReleasedEvent
  | ClusterFlaggedEvent
  | CanaryTriggeredEvent
  | CanaryRejectedEvent
  | SignalReclassifiedEvent;

export interface VigieSignalSnapshotMetric {
  raw_confirmations: number;
  counted_communities: number;
  effective_weight: number;
  released: boolean;
  quarantined_accounts: number;
}

export interface VigieSnapshot {
  event_index: number;
  t_ms: number;
  signals: Record<string, VigieSignalSnapshotMetric>;
}

export interface VigieRun {
  meta: VigieMeta;
  sentinels: VigieSentinel[];
  vouch_edges: VigieVouchEdge[];
  communities: VigieCommunity[];
  survey_clusters?: VigieSurveyCluster[];
  signals: VigieSignal[];
  clusters: VigieCluster[];
  events: VigieEvent[];
  snapshots: VigieSnapshot[];
}

// Replay-indexed UI view structures (derived strictly from VigieRun, never recomputing engine logic)

export type VigieChapterId = 'corroborate' | 'attack' | 'canary' | 'local';

export interface VigieChapter {
  id: VigieChapterId;
  label: string;
  startMs: number;
  endMs: number;
}

export interface ActiveClusterState {
  key: string;
  displayLabel: string;
  members: string[];
  reasons: string[];
  signalId: string;
  flaggedAtMs: number;
}

export interface ScrubberMarker {
  t_ms: number;
  type: VigieEvent['type'];
  label: string;
  color: string;
}

export interface FoldedSnapshot {
  event_index: number;
  t_ms: number;
  signals: Record<string, VigieSignalSnapshotMetric>;
}

export interface ClusterTimelineEntry {
  t_ms: number;
  event_index: number;
  clusters: ActiveClusterState[];
}

export interface SentinelPulse {
  sentinelId: string;
  signalId: string;
  action: ConfirmationAction;
  progress: number; // 0..1 within pulse window
}

export interface IndexedVigieRun {
  run: VigieRun;
  durationMs: number;
  attackChapterEndMs: number;
  chapters: VigieChapter[];
  canaryIds: Set<string>;
  visibleSignals: VigieSignal[];
  signalById: Map<string, VigieSignal>;
  communityById: Map<string, VigieCommunity>;
  foldedSnapshots: FoldedSnapshot[];
  clusterTimeline: ClusterTimelineEntry[];
  confirmationEvents: ConfirmationEvent[];
  explainEvents: VigieEvent[];
  scrubberMarkers: ScrubberMarker[];
}

export interface ReplayFrameState {
  tMs: number;
  signalMetrics: Record<string, VigieSignalSnapshotMetric>;
  activeClusters: ActiveClusterState[];
  sentinelWeights: Map<string, number>;
  sentinelDisplayOpacity: Map<string, number>;
  sentinelActivity: Map<string, { action: ConfirmationAction; signalId: string; tMs: number }>;
  pulsingSentinels: Map<string, SentinelPulse>;
  explainItems: VigieEvent[];
  currentEvent: VigieEvent | null;
  lastSentinelActionEvent: ConfirmationEvent | null;
  releasedCommunitiesBySignal: Map<string, { communities: string[]; communityLabels?: string[] }>;
  latestTechniqueBySignal: Map<string, string>;
}
