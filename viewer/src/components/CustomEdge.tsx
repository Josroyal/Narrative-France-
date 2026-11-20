import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from '@xyflow/react';
import type { EdgeType, GraphEdgeData } from '../types';

const EDGE_COLORS: Record<EdgeType, string> = {
  QUOTES: '#E62E2D',
  FORWARDED: '#E62E2D',
  REPLIES_TO: '#64748B',
  CITES_SOURCE: '#2997FF',
  NOTE_CITES: '#2997FF',
  CLUSTER: '#475569',
  INFERRED: '#64748B',
};

const FORTY_EIGHT_HOURS_MS = 48 * 3_600_000;

function formatDeltaBadge(ms: number | null): string | null {
  if (ms === null || ms <= FORTY_EIGHT_HOURS_MS) return null;
  const days = Math.round(ms / 86_400_000);
  return `+${days}d`;
}

export function CustomEdge(props: EdgeProps) {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, style } = props;
  const edge = (data || {}) as unknown as GraphEdgeData;

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.35,
  });

  const color = EDGE_COLORS[edge.type] || '#64748B';
  const isLongDelay = edge.delta_t_ms !== null && edge.delta_t_ms > FORTY_EIGHT_HOURS_MS;
  const isDashed =
    edge.type === 'NOTE_CITES' ||
    edge.type === 'CITES_SOURCE' ||
    edge.type === 'INFERRED' ||
    isLongDelay;
  const strokeWidth =
    edge.type === 'CLUSTER' || edge.type === 'INFERRED'
      ? 1.5
      : Math.min(3.5, Math.max(2, edge.weight || 2.2));

  const deltaBadge = formatDeltaBadge(edge.delta_t_ms);
  const pillText = [edge.label, deltaBadge].filter(Boolean).join(' · ');

  return (
    <>
      <BaseEdge
        path={edgePath}
        style={{
          stroke: color,
          strokeWidth,
          strokeDasharray: isDashed ? '6 5' : undefined,
          opacity: edge.type === 'CLUSTER' ? 0.55 : 0.9,
          ...style,
        }}
      />
      {pillText && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'none',
            }}
            className="px-2 py-0.5 rounded-full bg-[#0A0C10]/95 border border-white/12 font-mono-label text-[10px] font-medium text-[#CBD5E1] shadow"
          >
            {pillText}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const edgeTypes = {
  custom: CustomEdge,
};
