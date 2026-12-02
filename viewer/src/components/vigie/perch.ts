export type Pt = { x: number; y: number };

/**
 * Where a perched Vigie (with its bubble) sits next to a target: just right of it, or to its left
 * when that would leave the screen; always 12px inside the viewport.
 */
export function perchFor(target: DOMRect, size: { w: number; h: number }, vp: { w: number; h: number }): Pt {
  const gap = 8;
  const margin = 12;
  let x = target.right + gap;
  if (x + size.w > vp.w - margin) x = target.left - gap - size.w;
  // centred on small targets (a pin, a row), aligned with the top of tall ones (a sheet, a card)
  let y = target.height < size.h ? target.top + target.height / 2 - size.h / 2 : target.top + 8;
  x = Math.max(margin, Math.min(x, vp.w - size.w - margin));
  y = Math.max(margin, Math.min(y, vp.h - size.h - margin));
  return { x, y };
}

/** A point on the arc between two places: a gentle hop, never a straight slide. */
export function arcPoint(a: Pt, b: Pt, t: number): Pt {
  const lift = Math.min(120, 40 + Math.hypot(b.x - a.x, b.y - a.y) * 0.12);
  const c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - lift };
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}
