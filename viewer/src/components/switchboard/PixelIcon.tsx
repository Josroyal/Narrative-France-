import { Fragment } from 'react';

/**
 * Switchboard's own 8-bit icons, drawn on an 8×8 grid, replacing system emoji so the game
 * keeps its pixel look. X = the text colour, R = Rouge (twisted only), G = green (calls it out only).
 * Pass `mono` to draw every pixel in the text colour (for icons sitting on a red or green key).
 */
const S: Record<string, string[]> = {
  link: ['..XXX...', '.X...X..', '.X...X..', '.X..XXX.', '..XXX..X', '...X...X', '...X...X', '....XXX.'],
  pen: ['......RR', '.....RRR', '....RRR.', '...RRR..', '..RRR...', '.RRR....', '.XR.....', 'X.......'],
  shield: ['.GGGGGG.', 'GGGGGGGG', 'GGGGGG.G', 'G.GGG.GG', 'GG.G.GGG', '.GG.GGG.', '..GGGG..', '...GG...'],
  scissors: ['X.....X.', '.X...X..', '..X.X...', '...X....', '..X.X...', 'XXX.XXX.', 'X.X.X.X.', 'XXX.XXX.'],
  bolt: ['....XXX.', '...XXX..', '..XXX...', '.XXXXXX.', '...XXX..', '..XXX...', '.XX.....', 'X.......'],
  target: ['..XXXX..', '.X....X.', 'X..XX..X', 'X.XRRX.X', 'X.XRRX.X', 'X..XX..X', '.X....X.', '..XXXX..'],
  antenna: ['..X..X..', '.X.XX.X.', 'X..XX..X', '...XX...', '...XX...', '..X..X..', '.X....X.', 'X......X'],
  fire: ['...R....', '...RR...', '..RRR.R.', '..RRRRR.', '.RR..RR.', '.R....R.', '.RR..RR.', '..RRRR..'],
  siren: ['X..XX..X', '.X.XX.X.', '..XRRX..', '.XRRRRX.', '.XR.RRX.', '.XRRRRX.', 'XXXXXXXX', 'XXXXXXXX'],
  clipboard: ['..XXXX..', 'XXX..XXX', 'X......X', 'X.XXXX.X', 'X......X', 'X.XXXX.X', 'X......X', 'XXXXXXXX'],
  idcard: ['........', 'XXXXXXXX', 'X......X', 'X.XX.XXX', 'X.XX...X', 'X.XX.XXX', 'X......X', 'XXXXXXXX'],
  lock: ['..XXXX..', '.X....X.', '.X....X.', 'XXXXXXXX', 'XXX..XXX', 'XXX..XXX', 'XXXXXXXX', 'XXXXXXXX'],
  building: ['...XX...', '.XXXXXX.', 'XXXXXXXX', '.X.XX.X.', '.X.XX.X.', '.X.XX.X.', 'XXXXXXXX', 'XXXXXXXX'],
  news: ['XXXXXXX.', 'X.....XX', 'X.XXX.XX', 'X.....XX', 'X.XXX.XX', 'X.XXX.XX', 'X.....X.', 'XXXXXXX.'],
  check: ['GGGGGGGG', 'GGGGGG.G', 'GGGGG..G', 'G.GG..GG', 'G....GGG', 'GG..GGGG', 'GGGGGGGG', 'GGGGGGGG'],
  knobs: ['X..X..X.', 'X..X.XXX', 'X.XXX.X.', 'X..X..X.', 'XXX...X.', 'X..X..X.', 'X..X..X.', '........'],
  folder: ['XXX.....', 'X..XXXXX', 'X......X', 'XXXXXXXX', 'X......X', 'X......X', 'X......X', 'XXXXXXXX'],
  pin: ['..XXXX..', '.XXXXXX.', '.XX..XX.', '.XX..XX.', '.XXXXXX.', '..XXXX..', '...XX...', '...X....'],
  train: ['.XXXXXX.', 'X..XX..X', 'X..XX..X', 'XXXXXXXX', 'XXXXXXXX', 'X.XXXX.X', '.X....X.', 'X......X'],
  ball: ['..XXXX..', '.X.XX.X.', 'X.XXXX.X', 'XX.XX.XX', 'XX....XX', 'X.X..X.X', '.XX..XX.', '..XXXX..'],
  globe: ['..XXXX..', '.X.X..X.', 'X.XX.X.X', 'XXXX..XX', 'X.XXX..X', 'X..XX.XX', '.X..X.X.', '..XXXX..'],
  map: ['XXXXXXXX', 'X.X.X..X', 'X.X.X.XX', 'X.X.X..X', 'XX..X..X', 'X.X.X..X', 'X.X.X..X', 'XXXXXXXX'],
  chart: ['......X.', '......X.', '...X..X.', '...X..X.', 'X..X..X.', 'X..X..X.', 'X..X..X.', 'XXXXXXXX'],
  sparkle: ['...X....', '...X....', '.XXXXX..', '...X....', '...X..X.', '.....XXX', '......X.', '........'],
  hand: ['...X....', '..X.X...', '..X.X...', '..X.XXX.', '.XX....X', 'X.X....X', 'X......X', '.XXXXXX.'],
  radio: ['.....X..', '....X...', 'XXXXXXXX', 'X.XX...X', 'X.XX.X.X', 'X.XX...X', 'X......X', 'XXXXXXXX'],
  monitor: ['XXXXXXXX', 'X......X', 'X......X', 'X......X', 'X......X', 'XXXXXXXX', '...XX...', '.XXXXXX.'],
  speaker: ['...X....', '..XX..X.', 'XXXX.X.X', 'XXXX.X.X', 'XXXX.X.X', '..XX..X.', '...X....', '........'],
  mute: ['...X....', '..XX....', 'XXXX.X.X', 'XXXX..X.', 'XXXX.X.X', '..XX....', '...X....', '........'],
  search: ['.XXXX...', 'X....X..', 'X....X..', 'X....X..', '.XXXXX..', '.....XX.', '......XX', '.......X'],
  book: ['XXX..XXX', 'X..XX..X', 'X...X..X', 'X...X..X', 'X...X..X', 'X..XX..X', 'XXX..XXX', '...XX...'],
  clock: ['..XXXX..', '.X..X.X.', 'X...X..X', 'X...XX.X', 'X......X', 'X......X', '.X....X.', '..XXXX..'],
  laptop: ['.XXXXXX.', '.X....X.', '.X....X.', '.X....X.', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', '........'],
  hospital: ['XXXXXXXX', 'X..XX..X', 'X.XXXX.X', 'X..XX..X', 'X......X', 'X.X..X.X', 'X.X..X.X', 'XXXXXXXX'],
  cap: ['...XX...', '.XXXXXX.', 'XXXXXXXX', '.XXXXXX.', '..XXXX.X', '..X..X.X', '..XXXX.X', '........'],
  rain: ['..XXX...', '.X...XX.', 'X......X', 'X......X', '.XXXXXX.', '..X.X.X.', '.X.X.X..', '........'],
  headphones: ['..XXXX..', '.X....X.', 'X......X', 'X......X', 'XXX..XXX', 'XXX..XXX', 'XXX..XXX', '........'],
  glasses: ['........', 'X......X', 'XXXXXXXX', 'X..XX..X', 'X..X...X', '.XX..XX.', '........', '........'],
  owl: ['X......X', 'XX....XX', 'XXXXXXXX', 'X..XX..X', 'X..XX..X', 'XXXXXXXX', '.XXXXXX.', '..X..X..'],
  car: ['........', '..XXXX..', '.X....X.', 'XXXXXXXX', 'XXXXXXXX', 'X.XXXX.X', '.X....X.', '........'],
  keyboard: ['........', 'XXXXXXXX', 'X.X.X.XX', 'XXXXXXXX', 'X.X...XX', 'XXXXXXXX', '........', '........'],
  warning: ['...XX...', '..XXXX..', '..X..X..', '.XX..XX.', '.XX..XX.', 'XXXXXXXX', 'XXX..XXX', 'XXXXXXXX'],
};

const EMOJI: Record<string, string> = {
  '🔗': 'link', '🖍': 'pen', '🖋': 'pen', '🛡': 'shield', '✂': 'scissors', '⚡': 'bolt', '🎯': 'target',
  '📡': 'antenna', '🔥': 'fire', '🚨': 'siren', '📋': 'clipboard', '🪪': 'idcard', '🔒': 'lock',
  '🏛': 'building', '📰': 'news', '🗞': 'news', '✅': 'check', '🎛': 'knobs', '🗂': 'folder', '📍': 'pin',
  '🚆': 'train', '⚽': 'ball', '🌐': 'globe', '🌍': 'globe', '🗺': 'map', '📊': 'chart', '✨': 'sparkle',
  '👆': 'hand', '📻': 'radio', '📺': 'monitor', '🔊': 'speaker', '🔇': 'mute', '🔍': 'search', '📖': 'book',
  '🕒': 'clock', '💻': 'laptop', '🏥': 'hospital', '🎓': 'cap', '🌦': 'rain', '🌧': 'rain', '🎧': 'headphones',
  '👓': 'glasses', '🦉': 'owl', '🚗': 'car', '⌨': 'keyboard', '⚠': 'warning',
};
const COLOR: Record<string, string> = { R: '#E1000F', G: '#0E7C55' };

export function PixelIcon({ g, name, mono = false, className = '' }: { g?: string; name?: string; mono?: boolean; className?: string }) {
  const key = name ?? EMOJI[(g ?? '').replace(/️/g, '')];
  const rows = key ? S[key] : undefined;
  if (!rows) return <>{g}</>;
  const cells: JSX.Element[] = [];
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c === '.') return;
      cells.push(<rect key={`${x}.${y}`} x={x} y={y} width={1} height={1} fill={mono ? 'currentColor' : COLOR[c] ?? 'currentColor'} />);
    }),
  );
  return (
    <svg className={`pixel-icon ${className}`} viewBox="0 0 8 8" width="1em" height="1em" shapeRendering="crispEdges" aria-hidden="true">
      {cells}
    </svg>
  );
}

const SPLIT = new RegExp(`(${Object.keys(EMOJI).map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\uFE0F?`, 'u');

/** Renders a label, drawing any known emoji in it as a pixel icon. */
export function PixelText({ text, mono = false }: { text: string | number | null | undefined; mono?: boolean }) {
  if (text == null) return null;
  const parts = String(text).split(SPLIT);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? <PixelIcon key={i} g={p} mono={mono} /> : <Fragment key={i}>{p}</Fragment>,
      )}
    </>
  );
}
