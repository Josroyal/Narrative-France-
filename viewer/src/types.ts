export type NodeKind = 'source' | 'post' | 'echo' | 'missing' | 'note' | 'cluster' | 'mini' | 'stage';
export type Platform = 'web' | 'telegram' | 'x';
export type Lane = 'press' | 'telegram' | 'x' | 'note';
export type EdgeType = 'QUOTES' | 'REPLIES_TO' | 'CITES_SOURCE' | 'NOTE_CITES' | 'FORWARDED' | 'INFERRED' | 'CLUSTER';

export interface NodeMetrics {
  likes: number;
  retweets: number;
  quotes: number;
  replies: number;
  views: number;
}

export interface GraphNodeData {
  id: string;
  kind: NodeKind;
  platform: Platform;
  lane: Lane;
  time_iso: string | null;
  created_ms?: number | null;
  title: string;
  text?: string;
  author: string;
  metrics: NodeMetrics;
  image: string | null;
  url: string | null;
  has_note: boolean;
  discovery_order: number;
  role: string;
  is_crimson?: boolean;
  dimmed?: boolean;
  expanded?: boolean;
}

export interface ClusterNodeData {
  id: string;
  parentId: string;
  parentAuthor: string;
  quotesCount: number;
  repliesCount: number;
  sharesCount: number;
  totalLikes: number;
  itemCount: number;
  expanded: boolean;
  onToggle?: (clusterId: string) => void;
  dimmed?: boolean;
}

export interface StageNodeData {
  step: string;
  label: string;
  sublabel: string;
  accent: 'cyan' | 'amber' | 'crimson' | 'telegram';
}

export interface GraphEdgeData {
  id: string;
  source: string;
  target: string;
  type: EdgeType;
  delta_t_ms: number | null;
  confidence: number;
  weight: number;
  label?: string;
}

export interface GraphEvent {
  t: number;
  op: 'add_node' | 'add_edge';
  id: string;
}

export interface CaseGraph {
  case: {
    id: string;
    title: string;
    note: {
      text: string;
      created_iso: string | null;
      first_shown_iso: string | null;
    };
  };
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  events: GraphEvent[];
}
