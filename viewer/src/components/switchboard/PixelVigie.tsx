import { useEffect, useRef, useState } from 'react';

/**
 * Vigie, the observatory's guide, as an 8-bit desk buddy for Switchboard: the same speech bubble,
 * drawn on a 16×15 pixel grid, moving only in whole pixels and stepped frames. Its "retelling"
 * outline is the game's hard offset shadow. It reacts to what the player stamped, never to
 * whether a post is true. Red only appears for "twisted", green only for "calls it out".
 */
export type VigieReaction = 'idle' | 'same' | 'twisted' | 'calls' | 'unrelated' | 'focus' | 'cheer' | 'wave' | 'peek' | 'look' | 'shrug';

const MASK = [
  '.....XXXXXX.....',
  '...XXXXXXXXXX...',
  '..XXXXXXXXXXXX..',
  '.XXXXXXXXXXXXXX.',
  '.XXXXXXXXXXXXXX.',
  'XXXXXXXXXXXXXXXX',
  'XXXXXXXXXXXXXXXX',
  'XXXXXXXXXXXXXXXX',
  'XXXXXXXXXXXXXXXX',
  '.XXXXXXXXXXXXXX.',
  '.XXXXXXXXXXXXXX.',
  '..XXXXXXXXXXXX..',
  '.XXXXXXXXXXXX...',
  '.XX..XXXXXX.....',
  'XX..............',
];
type Face = 'open' | 'blink' | 'wide' | 'happy' | 'squint' | 'away' | 'wink' | 'right' | 'down';
const FACE: Record<Face, { eyes: number[][]; brows?: number[][] }> = {
  open: { eyes: [[5, 5], [5, 6], [5, 7], [6, 5], [6, 6], [6, 7], [9, 5], [9, 6], [9, 7], [10, 5], [10, 6], [10, 7]] },
  blink: { eyes: [[5, 7], [6, 7], [9, 7], [10, 7]] },
  wide: {
    eyes: [[4, 5], [5, 5], [6, 5], [4, 6], [5, 6], [6, 6], [4, 7], [5, 7], [6, 7], [9, 5], [10, 5], [11, 5], [9, 6], [10, 6], [11, 6], [9, 7], [10, 7], [11, 7]],
    brows: [[3, 3], [4, 3], [11, 3], [12, 3], [5, 2], [10, 2]],
  },
  happy: { eyes: [[4, 7], [5, 6], [6, 6], [7, 7], [8, 7], [9, 6], [10, 6], [11, 7]] },
  squint: { eyes: [[5, 6], [6, 6], [9, 6], [10, 6]] },
  away: { eyes: [[4, 5], [4, 6], [4, 7], [5, 5], [5, 6], [5, 7], [8, 5], [8, 6], [8, 7], [9, 5], [9, 6], [9, 7]] },
  right: { eyes: [[6, 5], [6, 6], [6, 7], [7, 5], [7, 6], [7, 7], [10, 5], [10, 6], [10, 7], [11, 5], [11, 6], [11, 7]] },
  down: { eyes: [[5, 7], [5, 8], [6, 7], [6, 8], [9, 7], [9, 8], [10, 7], [10, 8]] },
  wink: { eyes: [[5, 5], [5, 6], [5, 7], [6, 5], [6, 6], [6, 7], [9, 7], [10, 7], [11, 6]] },
};
const BLEU = '#000091';
const SHADOW = '#1C1C1C';
const RED = '#E1000F';
const GREEN = '#0E7C55';
const SPARK = '#1C1C1C';

interface Pose {
  face: Face;
  dx: number;
  dy: number;
  shadow: string;
  x: number;
  y: number;
  tick: boolean;
  spark: number;
  sc: null | 'open' | 'shut';
  thread: null | { cut: boolean; drop: number };
}
const BASE: Pose = { face: 'open', dx: 1, dy: 1, shadow: SHADOW, x: 0, y: 0, tick: false, spark: 0, sc: null, thread: null };
type Frame = [Partial<Pose>, number];

const SCENES: Record<VigieReaction, Frame[]> = {
  idle: [[{ ...BASE }, 0]],
  wave: [[{ ...BASE, y: -1 }, 110], [{ y: 0 }, 110], [{ y: -1 }, 110], [{ y: 0 }, 0]],
  focus: [[{ ...BASE, face: 'squint' }, 0]],
  // leaning over the keys while the player hovers a stamp
  peek: [[{ ...BASE, face: 'down', y: 1 }, 0]],
  // nobody is stamping: glance around the desk
  look: [[{ ...BASE, face: 'away', x: -1 }, 500], [{ face: 'open', x: 0 }, 250], [{ face: 'right', x: 1 }, 500], [{ face: 'open', x: 0 }, 200], [{ face: 'blink' }, 90], [{ face: 'open' }, 0]],
  // most players stamped it differently: a small shrug, no judgement
  shrug: [[{ ...BASE, face: 'away', y: -1 }, 160], [{ y: 0 }, 160], [{ face: 'right', y: -1 }, 160], [{ y: 0 }, 300], [{ face: 'open' }, 0]],
  same: [[{ ...BASE, y: 1 }, 110], [{ y: 0 }, 110], [{ y: 1 }, 110], [{ y: 0 }, 400], [{ face: 'blink' }, 90], [{ face: 'open' }, 0]],
  twisted: [
    [{ ...BASE, face: 'wide', dx: 2, dy: 2, shadow: RED }, 120],
    [{ dx: 3 }, 80], [{ dx: 2 }, 80], [{ dx: 3 }, 80], [{ dx: 2 }, 80], [{ dx: 3 }, 80], [{ dx: 2 }, 900],
    [{ face: 'open', dx: 1, dy: 1, shadow: SHADOW }, 0],
  ],
  calls: [[{ ...BASE, face: 'happy', y: -1 }, 100], [{ y: -2, dx: 0, dy: 0 }, 120], [{ y: -1 }, 100], [{ y: 0, tick: true }, 1400], [{ face: 'open', tick: false, dx: 1, dy: 1 }, 0]],
  unrelated: [
    [{ ...BASE, face: 'squint', sc: 'open', thread: { cut: false, drop: 0 } }, 300],
    [{ sc: 'shut' }, 120], [{ sc: 'open' }, 160],
    [{ sc: 'shut', thread: { cut: true, drop: 0 } }, 160],
    [{ sc: 'open', thread: { cut: true, drop: 1 } }, 90], [{ thread: { cut: true, drop: 2 } }, 90], [{ thread: { cut: true, drop: 3 } }, 90], [{ thread: { cut: true, drop: 5 } }, 200],
    [{ sc: null, face: 'away', x: -1 }, 400], [{ face: 'open', x: 0, thread: null }, 0],
  ],
  cheer: [[{ ...BASE, face: 'happy', y: -2, spark: 1, dx: 0, dy: 0 }, 130], [{ y: 0, spark: 2 }, 130], [{ y: -2, spark: 3 }, 130], [{ y: 0, spark: 4 }, 130], [{ y: -1, spark: 5 }, 130], [{ y: 0, spark: 0, face: 'happy' }, 0]],
};
const SC = {
  open: { blade: [[0, 0], [1, 1], [2, 2], [6, 0], [5, 1], [4, 2]], handle: [[1, 4], [2, 4], [1, 5], [2, 5], [4, 4], [5, 4], [4, 5], [5, 5]] },
  shut: { blade: [[3, 0], [3, 1], [3, 2]], handle: [[2, 4], [2, 5], [1, 5], [4, 4], [4, 5], [5, 5]] },
};

export function PixelVigie({
  reaction,
  nonce = 0,
  size = 48,
  compact = false,
  say,
  className = '',
}: {
  /** One reaction, or several played one after the other. */
  reaction: VigieReaction | VigieReaction[];
  nonce?: number | string;
  size?: number;
  compact?: boolean;
  /** A short line shown in a pixel speech bubble for a few seconds. */
  say?: string;
  className?: string;
}) {
  const [pose, setPose] = useState<Pose>(BASE);
  const timer = useRef<number>();
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // play the reaction as stepped frames; with reduced motion, jump to its last pose
  const seq = Array.isArray(reaction) ? reaction : [reaction];
  const seqKey = seq.join('>');
  useEffect(() => {
    const frames = seqKey.split('>').flatMap((r) => SCENES[r as VigieReaction]);
    window.clearTimeout(timer.current);
    if (reduce) {
      const settled = frames.reduce<Pose>((p, [patch]) => ({ ...p, ...patch }), BASE);
      setPose({ ...settled, sc: null, thread: null, spark: 0 });
      return;
    }
    let i = 0;
    const next = () => {
      if (i >= frames.length) return;
      const [patch, ms] = frames[i++];
      setPose((p) => ({ ...p, ...patch }));
      if (i < frames.length) timer.current = window.setTimeout(next, ms);
    };
    next();
    return () => window.clearTimeout(timer.current);
  }, [seqKey, nonce, reduce]);

  // the speech bubble shows for a few seconds each time the line changes
  const [bubble, setBubble] = useState<string | null>(null);
  useEffect(() => {
    if (!say) return setBubble(null);
    setBubble(say);
    const id = window.setTimeout(() => setBubble(null), 3200);
    return () => window.clearTimeout(id);
  }, [say, nonce]);

  // a two-frame blink every few seconds while the eyes are open
  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => {
      setPose((p) => (p.face === 'open' ? { ...p, face: 'blink' } : p));
      window.setTimeout(() => setPose((p) => (p.face === 'blink' ? { ...p, face: 'open' } : p)), 110);
    }, 3400);
    return () => window.clearInterval(id);
  }, [reduce]);

  const px = (x: number, y: number, c: string, k: string) => <rect key={k} x={x} y={y} width={1} height={1} fill={c} />;
  const cells: JSX.Element[] = [];
  const { x: ox, y: oy } = pose;
  if (pose.thread)
    for (let x = 15; x <= 27; x++) {
      if (pose.thread.cut && x === 20) continue;
      const right = pose.thread.cut && x > 20;
      if (right && pose.thread.drop > 4) continue;
      if (x % 2) cells.push(px(x, 7 + (right ? pose.thread.drop : 0), '#9A968D', `t${x}`));
    }
  if (pose.dx || pose.dy)
    MASK.forEach((row, y) => [...row].forEach((c, x) => c === 'X' && cells.push(px(x + pose.dx + ox, y + pose.dy + oy, pose.shadow, `s${x}.${y}`))));
  MASK.forEach((row, y) => [...row].forEach((c, x) => c === 'X' && cells.push(px(x + ox, y + oy, BLEU, `b${x}.${y}`))));
  const f = FACE[pose.face];
  f.eyes.forEach(([x, y]) => cells.push(px(x + ox, y + oy, '#FFFFFF', `e${x}.${y}`)));
  (f.brows ?? []).forEach(([x, y]) => cells.push(px(x + ox, y + oy, '#FFFFFF', `w${x}.${y}`)));
  if (pose.tick) [[13, 11], [14, 12], [15, 11], [16, 10], [17, 9]].forEach(([x, y]) => cells.push(px(x + ox, y + oy, GREEN, `k${x}.${y}`)));
  if (pose.spark) [[-1, -1], [16, -2], [17, 3], [-2, 5]].forEach(([x, y], i) => (pose.spark + i) % 2 && cells.push(px(x, y, SPARK, `p${i}`)));
  if (pose.sc) {
    const s = SC[pose.sc];
    s.blade.forEach(([x, y]) => cells.push(px(17 + x, 4 + y, '#1C1C1C', `c${x}.${y}`)));
    cells.push(px(20, 7, '#1C1C1C', 'cp'));
    s.handle.forEach(([x, y]) => cells.push(px(17 + x, 7 + y, '#55534D', `h${x}.${y}`)));
  }
  // the canvas leaves room on the right for the scissors (unless compact), so Vigie never jumps in size
  return (
    <span className={`pixel-vigie-wrap ${className}`}>
      {bubble && (
        <span key={bubble} className="pixel-vigie-say" role="status">
          {bubble}
        </span>
      )}
    <svg
      className="pixel-vigie"
      width={compact ? size : size * 1.5}
      height={size}
      viewBox={compact ? '-2 -3 20 20' : '-2 -3 30 20'}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {cells}
    </svg>
    </span>
  );
}
