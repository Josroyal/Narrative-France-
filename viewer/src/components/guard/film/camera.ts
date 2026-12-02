/* The Guard film's camera: one world layer, transformed from a fixed 0 0 origin. */

export type Pt = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };

export const WORLD = { w: 4200, h: 3600 };

export type PlaceId = 'chat' | 'aisle' | 'notice' | 'slip' | 'field' | 'stream' | 'link' | 'split' | 'end';

/* Where each shot lives in the world (world units). */
export const PLACES: Record<PlaceId, Box> = {
  chat: { x: 200, y: 200, w: 760, h: 1000 },
  aisle: { x: 1000, y: 350, w: 560, h: 700 },
  notice: { x: 1800, y: 250, w: 900, h: 700 },
  stream: { x: 2950, y: 200, w: 900, h: 1100 },
  field: { x: 200, y: 1500, w: 1500, h: 1150 },
  slip: { x: 1800, y: 1400, w: 900, h: 800 },
  link: { x: 2950, y: 1450, w: 900, h: 800 },
  split: { x: 1000, y: 2800, w: 2200, h: 650 },
  end: { x: 0, y: 0, w: WORLD.w, h: WORLD.h },
};

export function union(...boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const btm = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: btm - y };
}

/** Transform that puts world point p at screen point `screen` with zoom `zoom`. */
export function cam(p: Pt, zoom: number, screen: Pt): { x: number; y: number; scale: number } {
  return { x: screen.x - p.x * zoom, y: screen.y - p.y * zoom, scale: zoom };
}

/** Zoom and screen anchor that frame `box` below the caption band (the top `top` share of the screen). */
export function fit(box: Box, vw: number, vh: number, pad = 0.12, top = 0.2): { zoom: number; screen: Pt } {
  const availW = vw * (1 - 2 * pad);
  const availH = vh * (1 - top) * (1 - pad);
  const zoom = Math.min(availW / box.w, availH / box.h);
  return { zoom, screen: { x: vw / 2, y: vh * top + (vh * (1 - top)) / 2 } };
}

/** The camera transform framing a box. */
export function frame(box: Box, vw: number, vh: number, opts: { pad?: number; top?: number; zoom?: number } = {}) {
  const f = fit(box, vw, vh, opts.pad, opts.top);
  const zoom = opts.zoom ?? f.zoom;
  return cam({ x: box.x + box.w / 2, y: box.y + box.h / 2 }, zoom, f.screen);
}
