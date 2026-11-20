import type { Node } from '@xyflow/react';
import type { ClusterNodeData, GraphNodeData } from './types';

export interface Box {
  w: number;
  h: number;
}

export function estimateNodeBox(node: Node, expandedNodeId: string | null): Box {
  const isExpanded = node.id === expandedNodeId;
  const d = node.data as unknown as Partial<GraphNodeData & ClusterNodeData>;

  switch (node.type) {
    case 'source': {
      const hasImg = Boolean(d.image);
      if (isExpanded) return { w: 365, h: hasImg ? 420 : 285 };
      return { w: 295, h: hasImg ? 230 : 120 };
    }
    case 'post': {
      const hasImg = Boolean(d.image);
      if (isExpanded) return { w: 375, h: hasImg ? 450 : 300 };
      return { w: 300, h: 175 };
    }
    case 'note': {
      if (isExpanded) return { w: 390, h: 350 };
      return { w: 310, h: 210 };
    }
    case 'cluster': {
      if (d.expanded) return { w: 280, h: 92 };
      return { w: 210, h: 165 };
    }
    case 'mini': {
      if (isExpanded) return { w: 320, h: 210 };
      return { w: 228, h: 102 };
    }
    default:
      return { w: 200, h: 80 };
  }
}

/**
 * Performs one damped AABB repulsion + soft home-spring step.
 * Returns { nextNodes, maxMove } so the caller can stop the rAF loop once settled.
 */
export function stepRepulsion(
  nodes: Node[],
  homePositions: Map<string, { x: number; y: number }>,
  expandedNodeId: string | null,
  draggingNodeId: string | null,
  padding = 22
): { nextNodes: Node[]; maxMove: number } {
  const movableIndices: number[] = [];
  const boxes: Box[] = new Array(nodes.length);

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.type === 'stage') continue;
    movableIndices.push(i);
    boxes[i] = estimateNodeBox(n, expandedNodeId);
  }

  const dx = new Float64Array(nodes.length);
  const dy = new Float64Array(nodes.length);

  // 1. Soft spring back toward home position (keeps the editorial spine tidy after collapsing)
  const springK = 0.1;
  for (const i of movableIndices) {
    const n = nodes[i];
    if (n.id === draggingNodeId) continue;
    const home = homePositions.get(n.id);
    if (!home) continue;
    dx[i] += (home.x - n.position.x) * springK;
    dy[i] += (home.y - n.position.y) * springK;
  }

  // 2. Pairwise bounding-box repulsion
  for (let aIdx = 0; aIdx < movableIndices.length; aIdx++) {
    const i = movableIndices[aIdx];
    const ni = nodes[i];
    const bi = boxes[i];
    const cix = ni.position.x + bi.w / 2;
    const ciy = ni.position.y + bi.h / 2;

    for (let bIdx = aIdx + 1; bIdx < movableIndices.length; bIdx++) {
      const j = movableIndices[bIdx];
      const nj = nodes[j];
      const bj = boxes[j];
      const cjx = nj.position.x + bj.w / 2;
      const cjy = nj.position.y + bj.h / 2;

      const minDistX = (bi.w + bj.w) / 2 + padding;
      const minDistY = (bi.h + bj.h) / 2 + padding;
      const diffX = cjx - cix;
      const diffY = cjy - ciy;

      const overlapX = minDistX - Math.abs(diffX);
      const overlapY = minDistY - Math.abs(diffY);

      if (overlapX > 0 && overlapY > 0) {
        // Anchor weight: dragged or expanded node stays rock-steady while neighbors yield
        const iPinned = ni.id === draggingNodeId || ni.id === expandedNodeId;
        const jPinned = nj.id === draggingNodeId || nj.id === expandedNodeId;
        const wi = iPinned && !jPinned ? 0 : !iPinned && jPinned ? 1 : 0.5;
        const wj = 1 - wi;

        const strength = 0.36;
        if (overlapX < overlapY) {
          const dir = diffX >= 0 ? 1 : -1;
          const push = overlapX * strength;
          dx[i] -= dir * push * wi;
          dx[j] += dir * push * wj;
        } else {
          const dir = diffY >= 0 ? 1 : -1;
          const push = overlapY * strength;
          dy[i] -= dir * push * wi;
          dy[j] += dir * push * wj;
        }
      }
    }
  }

  let maxMove = 0;
  const nextNodes = nodes.map((n, i) => {
    if (n.type === 'stage' || n.id === draggingNodeId) return n;
    const mx = Math.max(-28, Math.min(28, dx[i]));
    const my = Math.max(-28, Math.min(28, dy[i]));
    const dist = Math.hypot(mx, my);
    if (dist > maxMove) maxMove = dist;
    if (dist < 0.08) return n;
    return {
      ...n,
      position: {
        x: n.position.x + mx,
        y: n.position.y + my,
      },
    };
  });

  return { nextNodes, maxMove };
}
