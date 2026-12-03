/**
 * Layout of the AI lens's category map: a pure function of what is open.
 *
 * Each category is a bubble. Closed, its stories float around it; open, it becomes an outlined area
 * whose stories sit where Vigie finds them alike (`mapX/mapY` from the atlas). An opened story splits
 * into the AI's groups (`subclusters[].mx/my`), each holding its posts (`gx/gy`). Live categories
 * share the middle of the map; categories still being collected wait on both flanks.
 *
 * World units. `s` is world units per screen pixel at the whole-map fit: pins, titles and closed
 * bubbles keep one size on screen, so the room they need in the layout scales with `s`.
 */

export interface MapStory {
  id: string;
  /** posts on the map (the atlas's posts for this case) */
  postCount: number;
  mapX: number;
  mapY: number;
  subs: { id: string; size: number; mx: number; my: number }[];
  posts: { id: string; sub: string; mx: number; my: number; gx: number; gy: number }[];
}

export interface MapCategory {
  id: string;
  live: boolean;
  stories: MapStory[];
}

export interface MapState {
  open: string[];
  story: string | null;
}

export interface CatTarget { x: number; y: number; R: number; t: number; hit: number }
export interface StoryTarget { x: number; y: number; r: number; bo: number; lo: number; so: number }
export interface DotTarget { x: number; y: number; o: number }
export interface SubTarget { x: number; y: number; r: number; o: number }

export interface MapTargets {
  cats: Map<string, CatTarget>;
  stories: Map<string, StoryTarget>;
  posts: Map<string, DotTarget>;
  subs: Map<string, SubTarget>;
}

export const STORY_R = (n: number) => 5.4 * Math.sqrt(n); // a closed story: its area grows with its posts
export const SUB_R = (n: number) => 8.2 * Math.sqrt(n) + 14; // an AI group inside an opened story
export const LIVE_R = (n: number) => 54 + 9 * Math.sqrt(n); // a closed category bubble
export const SAMPLE_R = 36; // a category still being collected
export const ORBIT = 30; // gap between a closed bubble and its floating stories
export const PIN = 15; // photo pin radius (screen pixels)
export const LABEL = 24; // room above a story for its title (screen pixels)

type P2 = [number, number];

/** push circles apart until they clear; an optional pull toward the origin keeps the group compact */
export function relax(P: P2[], R: number[], gap: number, iters: number, pullY = 0, pullX = pullY): P2[] {
  for (let it = 0; it < iters; it++) {
    let moved = false;
    for (let i = 0; i < P.length; i++)
      for (let j = i + 1; j < P.length; j++) {
        let dx = P[j][0] - P[i][0];
        let dy = P[j][1] - P[i][1];
        let d = Math.hypot(dx, dy);
        if (d < 1e-6) {
          dx = Math.cos(i + j);
          dy = Math.sin(i + j);
          d = 1;
        }
        const need = R[i] + R[j] + gap;
        if (d < need) {
          const k = (need - d) / d / 2;
          P[i][0] -= dx * k;
          P[i][1] -= dy * k;
          P[j][0] += dx * k;
          P[j][1] += dy * k;
          moved = true;
        }
      }
    if (pullY || pullX)
      for (const p of P) {
        p[0] *= 1 - pullX;
        p[1] *= 1 - pullY;
      }
    else if (!moved) break;
  }
  return P;
}

/** centre circles on their smallest enclosing circle (approximately); returns its radius */
export function recentre(P: P2[], R: number[]): number {
  const far = (x: number, y: number) => Math.max(...P.map((p, i) => Math.hypot(p[0] - x, p[1] - y) + R[i]));
  let cx = (Math.min(...P.map((p, i) => p[0] - R[i])) + Math.max(...P.map((p, i) => p[0] + R[i]))) / 2;
  let cy = (Math.min(...P.map((p, i) => p[1] - R[i])) + Math.max(...P.map((p, i) => p[1] + R[i]))) / 2;
  let best = far(cx, cy);
  for (let step = best / 4; step > 0.5; step /= 2) {
    for (let improved = true; improved; ) {
      improved = false;
      for (let a = 0; a < 8; a++) {
        const nx = cx + Math.cos((a * Math.PI) / 4) * step;
        const ny = cy + Math.sin((a * Math.PI) / 4) * step;
        const f = far(nx, ny);
        if (f < best - 1e-6) {
          best = f;
          cx = nx;
          cy = ny;
          improved = true;
        }
      }
    }
  }
  for (const p of P) {
    p[0] -= cx;
    p[1] -= cy;
  }
  return far(0, 0);
}

function openStoryLayout(st: MapStory, s: number) {
  const rr = st.subs.map((u) => SUB_R(u.size));
  const scale = Math.max(...rr, 1) * 0.7;
  const P = relax(
    st.subs.map((u): P2 => [u.mx * scale, u.my * scale]),
    rr.map((r) => r + 10 * s),
    22 * s,
    300
  );
  const R = (P.length ? recentre(P, rr) : STORY_R(st.postCount)) + 16 * s;
  return { R, subs: P.map((p, i) => ({ x: p[0], y: p[1], r: rr[i] })) };
}

export function layoutCategoryMap(cats: MapCategory[], state: MapState, s: number, aspect: number, portrait = false): MapTargets {
  const T: MapTargets = { cats: new Map(), stories: new Map(), posts: new Map(), subs: new Map() };
  for (const c of cats) {
    if (!c.live) {
      T.cats.set(c.id, { x: 0, y: 0, R: SAMPLE_R * s, t: 0, hit: (SAMPLE_R + 8) * s });
      continue;
    }
    if (!state.open.includes(c.id)) {
      const R = LIVE_R(c.stories.length) * s;
      const n = c.stories.length;
      c.stories.forEach((st, k) => {
        const a = -Math.PI / 2 + (k * 2 * Math.PI) / n + (n === 3 ? Math.PI / 3 : 0);
        T.stories.set(st.id, { x: Math.cos(a) * (R + ORBIT * s), y: Math.sin(a) * (R + ORBIT * s), r: 0, bo: 0, lo: 0, so: 0 });
        for (const p of st.posts) T.posts.set(p.id, { x: 0, y: 0, o: 0 });
        for (const u of st.subs) T.subs.set(u.id, { x: 0, y: 0, r: 0, o: 0 });
      });
      T.cats.set(c.id, { x: 0, y: 0, R, t: 0, hit: R + (ORBIT + PIN + 12) * s });
      continue;
    }
    // open: stories where Vigie places them, pushed apart until they and their titles clear
    const inner = c.stories.map((st) =>
      st.id === state.story ? { open: true, ...openStoryLayout(st, s) } : { open: false, R: STORY_R(st.postCount), subs: [] as { x: number; y: number; r: number }[] }
    );
    const spread = c.stories.length > 3 ? 210 : 110;
    const reff = inner.map((q) => q.R + (LABEL / 2 + 8) * s);
    const P = c.stories.map((st): P2 => [st.mapX * spread, st.mapY * spread]);
    for (let round = 0; round < 4; round++) {
      relax(P, reff, 12 * s, 60, 0.02);
      relax(P, reff, 12 * s, 400);
    }
    const R = recentre(P, reff) + 24 * s;
    c.stories.forEach((st, k) => {
      const q = inner[k];
      T.stories.set(st.id, { x: P[k][0], y: P[k][1] + (LABEL / 2) * s, r: q.R, bo: 1, lo: 1, so: q.open ? 1 : 0 });
      const subPos = new Map(st.subs.map((u, i) => [u.id, q.open ? q.subs[i] : null]));
      for (const u of st.subs) {
        const sp = subPos.get(u.id);
        T.subs.set(u.id, sp ? { ...sp, o: 1 } : { x: 0, y: 0, r: q.R * 0.5, o: 0 });
      }
      for (const p of st.posts) {
        const sp = subPos.get(p.sub);
        T.posts.set(
          p.id,
          sp
            ? { x: sp.x + p.gx * sp.r * 0.8, y: sp.y + p.gy * sp.r * 0.8, o: 0.8 }
            : { x: p.mx * q.R * 0.84, y: p.my * q.R * 0.84, o: 0.36 }
        );
      }
    });
    T.cats.set(c.id, { x: 0, y: 0, R, t: 1, hit: R + 20 * s });
  }

  // live categories share the middle; the pull keeps their group about as wide as the screen.
  // `portrait` builds the same arrangement sideways and turns it a quarter, for tall screens.
  const wide = portrait ? 1 / aspect : aspect;
  const live = cats.filter((c) => c.live);
  const empty = cats.filter((c) => !c.live);
  const PL = live.map((_, k): P2 => [(k - (live.length - 1) / 2) * 300 * s, (k % 2 ? 1 : -1) * 30 * s]);
  const HL = live.map((c) => T.cats.get(c.id)!.hit);
  for (let round = 0; round < 8; round++) {
    relax(PL, HL, 40 * s, 120, 0.06, 0.06 / wide);
    relax(PL, HL, 40 * s, 400);
  }
  live.forEach((c, k) => Object.assign(T.cats.get(c.id)!, { x: PL[k][0], y: PL[k][1] }));

  // categories still being collected wait on both flanks, in staggered columns no taller than the live group
  const x0 = live.length ? Math.min(...PL.map((p, k) => p[0] - HL[k])) : 0;
  const x1 = live.length ? Math.max(...PL.map((p, k) => p[0] + HL[k])) : 0;
  const y0 = live.length ? Math.min(...PL.map((p, k) => p[1] - HL[k])) : 0;
  const y1 = live.length ? Math.max(...PL.map((p, k) => p[1] + HL[k])) : 0;
  const er = (SAMPLE_R + 8) * s;
  const step = 2 * er + 14 * s;
  const rows = Math.max(2, Math.floor((y1 - y0) / step));
  const half = Math.ceil(empty.length / 2);
  empty.forEach((c, k) => {
    const left = k < half;
    const j = left ? k : k - half;
    const n = left ? half : empty.length - half;
    const col = Math.floor(j / rows);
    const row = j % rows;
    const inCol = Math.min(rows, n - col * rows);
    const dx = 36 * s + er + col * step * 0.88;
    const t = T.cats.get(c.id)!;
    t.x = left ? x0 - dx : x1 + dx;
    t.y = (y0 + y1) / 2 + (row - (inCol - 1) / 2) * step + (col % 2 ? step / 2 : 0);
  });
  if (portrait) for (const t of T.cats.values()) [t.x, t.y] = [t.y, t.x];
  return T;
}

export interface Box { x0: number; y0: number; x1: number; y1: number }

/** the world box to frame: one opened story, or every category */
export function boxOf(T: MapTargets, cats: MapCategory[], story: { id: string; cat: string } | null): Box {
  if (story) {
    const st = T.stories.get(story.id)!;
    const ct = T.cats.get(story.cat)!;
    const x = ct.x + st.x;
    const y = ct.y + st.y;
    const r = st.r * 1.25;
    return { x0: x - r, x1: x + r, y0: y - r - 40, y1: y + r };
  }
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const c of cats) {
    const t = T.cats.get(c.id)!;
    b.x0 = Math.min(b.x0, t.x - t.hit);
    b.x1 = Math.max(b.x1, t.x + t.hit);
    b.y0 = Math.min(b.y0, t.y - t.hit - 10);
    b.y1 = Math.max(b.y1, t.y + t.hit);
  }
  return b;
}
