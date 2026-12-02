/* The Guard film's world: every shot drawn once, as a place on one large canvas.
   Elements carry stable ids; the timeline (timeline.ts) moves the camera and animates them. */
import type { FilmData } from './data';
import { PLACES, WORLD, type Pt } from './camera';

/* invented source texts (French, as the script fixes them); each edit pair shares an index */
const NOTICE_PARTS: (string | [number, string])[] = [
  'Travaux sur canalisation – coupure d’eau ',
  [0, 'rue des Lilas'],
  ', Lyon 3e, ',
  [1, 'mardi de 9 h à 17 h'],
  '. À la remise en eau, ',
  [2, 'laissez couler l’eau une minute'],
  '.',
];
const MESSAGE_PARTS: (string | [number, string])[] = [
  'URGENT – Ne buvez pas l’eau du robinet ',
  [0, 'à Lyon'],
  ' ',
  [1, 'jusqu’à vendredi'],
  '. ',
  [2, 'Contamination détectée'],
  '. Partagez.',
];

function Parts({ parts, side }: { parts: (string | [number, string])[]; side: 'a' | 'b' }) {
  return (
    <>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          <span key={i}>{p}</span>
        ) : (
          <span key={i} className={`gw-edit gw-edit-${side}`} data-pair={p[0]}>
            {p[1]}
          </span>
        ),
      )}
    </>
  );
}

export const MESSAGE_TEXT = MESSAGE_PARTS.map((p) => (typeof p === 'string' ? p : p[1])).join('');

/* ── crowd layout ── */
export interface Cell {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface DotLayout {
  field: Pt[];
  group: Pt[];
  cells: Cell[];
  vouchers: Pt[];
  door: Pt;
  home: Pt;
}

const hash = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

const CROWD = { x: PLACES.field.x + 40, y: PLACES.field.y + 60, w: PLACES.field.w - 80, h: 800 };
export const SPIKE = { x: PLACES.field.x + 40, y: PLACES.field.y + 900, w: PLACES.field.w - 80, h: 200 };

export function layoutDots(data: FilmData): DotLayout {
  const cols = 4;
  const cw = CROWD.w / cols;
  const ch = CROWD.h / 2;
  const cells: Cell[] = data.groups.map((g, i) => ({
    id: g.id,
    label: g.label,
    x: CROWD.x + (i % cols) * cw,
    y: CROWD.y + Math.floor(i / cols) * ch,
    w: cw,
    h: ch,
  }));
  const cellOf = new Map(cells.map((c) => [c.id, c]));
  const seen = new Map<string, number>();
  const group: Pt[] = data.dots.map((d) => {
    const c = cellOf.get(d.group) as Cell;
    const k = seen.get(d.group) ?? 0;
    seen.set(d.group, k + 1);
    const r = 13 * Math.sqrt(k + 0.5);
    const a = k * 2.39996;
    return { x: c.x + c.w / 2 + r * Math.cos(a), y: c.y + c.h / 2 + 34 + r * Math.sin(a) };
  });
  const field: Pt[] = data.dots.map((_, i) => ({
    x: CROWD.x + 30 + hash(i, 1) * (CROWD.w - 60),
    y: CROWD.y + 30 + hash(i, 2) * (CROWD.h - 60),
  }));
  const index = new Map(data.dots.map((d, i) => [d.id, i]));
  const vouchers = data.entryVouchers.map((id) => group[index.get(id) as number]);
  const door = {
    x: vouchers.reduce((s, p) => s + p.x, 0) / Math.max(1, vouchers.length),
    y: vouchers.reduce((s, p) => s + p.y, 0) / Math.max(1, vouchers.length),
  };
  const homeCell = cells.find((c) => c.label === data.botHome) as Cell;
  return { field, group, cells, vouchers, door, home: { x: homeCell.x + homeCell.w / 2, y: homeCell.y + homeCell.h / 2 + 34 } };
}

/* ── the world ── */
export function World({ data, layout }: { data: FilmData; layout: DotLayout }) {
  const index = new Map(data.dots.map((d, i) => [d.id, i]));
  const P = PLACES;
  const at = (b: { x: number; y: number; w?: number; h?: number }) => ({ left: b.x, top: b.y, width: b.w, height: b.h });
  const bottles = (n: number) => Array.from({ length: n }, (_, i) => <span key={i} className="gw-bottle" />);
  const msgEnd = { x: P.chat.x + 500, y: P.chat.y + 420 };
  const noticeStart = { x: P.notice.x, y: P.notice.y + 200 };
  const consensusCells = data.consensus.map((c) => layout.cells.find((cell) => cell.label === c.surveyLabel));

  return (
    <div className="gw-world" style={{ width: WORLD.w, height: WORLD.h }}>
      <svg className="gw-svg" width={WORLD.w} height={WORLD.h} viewBox={`0 0 ${WORLD.w} ${WORLD.h}`} aria-hidden="true">
        <path
          id="gw-link"
          d={`M ${msgEnd.x} ${msgEnd.y} C ${msgEnd.x + 400} ${msgEnd.y - 640}, ${noticeStart.x - 500} ${noticeStart.y - 560}, ${noticeStart.x} ${noticeStart.y}`}
          pathLength={1}
        />
        <g id="gw-cells">
          {layout.cells.map((c) => (
            <rect key={c.id} className="gw-cell" data-id={c.id} x={c.x + 8} y={c.y + 8} width={c.w - 16} height={c.h - 16} rx={22} />
          ))}
        </g>
        <g id="gw-threads">
          {data.dots.map((d, i) => {
            if (!d.bot) return null;
            const from = layout.group[i];
            const to = layout.group[index.get(data.botParent[d.id]) as number] ?? layout.door;
            return <path key={d.id} d={`M ${from.x} ${from.y} L ${to.x} ${to.y}`} pathLength={1} />;
          })}
        </g>
        <g id="gw-spike">
          <line x1={SPIKE.x} y1={SPIKE.y + SPIKE.h} x2={SPIKE.x + SPIKE.w} y2={SPIKE.y + SPIKE.h} className="gw-axis" />
          {Array.from({ length: 40 }, (_, i) => {
            const isSpike = i === 26;
            const h = isSpike ? SPIKE.h - 20 : 6 + hash(i, 5) * 22;
            return (
              <rect
                key={i}
                className={isSpike ? 'gw-bar spike' : 'gw-bar'}
                x={SPIKE.x + i * (SPIKE.w / 40) + 4}
                y={SPIKE.y + SPIKE.h - h}
                width={SPIKE.w / 40 - 8}
                height={h}
              />
            );
          })}
          <text x={SPIKE.x} y={SPIKE.y - 14} className="gw-axis-label">Votes over time</text>
        </g>
        <g id="gw-dots">
          {data.dots.map((d, i) => (
            <circle key={d.id} data-id={d.id} className={d.bot ? 'bot' : 'person'} cx={layout.field[i].x} cy={layout.field[i].y} r={7} />
          ))}
        </g>
        <circle id="gw-voice" cx={layout.door.x} cy={layout.door.y} r={18} />
        {consensusCells[0] && <circle id="gw-lyon-voice" cx={consensusCells[0].x + consensusCells[0].w / 2} cy={consensusCells[0].y + consensusCells[0].h / 2 + 34} r={18} />}
      </svg>

      <div id="gw-groups">
        {layout.cells.map((c) => (
          <span key={c.id} className="gw-glabel" data-id={c.id} style={{ left: c.x + c.w / 2, top: c.y + 26 }}>
            {c.label}
          </span>
        ))}
      </div>

      {/* 1 · the public post, the counter, the aisle */}
      <div className="gw-phone" style={at({ x: P.chat.x, y: P.chat.y, w: 520, h: 1000 })}>
        <div className="gw-phone-head">Post on X</div>
        <div className="gw-bubble" id="gw-msg">
          <small>Compte X #1 · public post</small>
          <p lang="fr">{MESSAGE_TEXT}</p>
        </div>
        <span className="gw-tag">Invented post</span>
      </div>
      <div className="gw-counter" id="gw-counter" style={at({ x: P.chat.x + 560, y: P.chat.y + 260, w: 200 })}>
        <small>Votes</small>
        <b id="gw-count">0</b>
      </div>
      <span className="gw-label" id="gw-label" style={{ left: P.chat.x + 300, top: P.chat.y + 700 }}>
        Repeats an official notice
      </span>
      <div className="gw-aisle" id="gw-shelf" style={at(P.aisle)}>
        <small>Water aisle</small>
        <div className="gw-shelves">{bottles(24)}</div>
      </div>

      {/* 2 · the notice and the AI's confidence bar */}
      <div className="gw-card gw-notice" id="gw-notice" style={at({ x: P.notice.x, y: P.notice.y, w: P.notice.w })}>
        <span className="gw-tag">Invented notice · web page</span>
        <p lang="fr">{NOTICE_PARTS.map((p) => (typeof p === 'string' ? p : p[1])).join('')}</p>
      </div>
      <div className="gw-bar" id="gw-bar" style={at({ x: P.notice.x, y: P.notice.y + 470, w: P.notice.w })}>
        <small>How sure the AI is that these two are linked</small>
        <div className="gw-zones">
          <span style={{ flexBasis: `${data.grayLow * 100}%` }}>Dropped</span>
          <span className="gray" style={{ flexBasis: `${(data.grayHigh - data.grayLow) * 100}%` }}>
            Unsure · people decide
          </span>
          <span style={{ flexBasis: `${(1 - data.grayHigh) * 100}%` }}>Automatic</span>
        </div>
        <i id="gw-marker" style={{ left: `${((data.grayLow + data.grayHigh) / 2) * 100}%` }} />
      </div>

      {/* 3 · the stamp slip */}
      <div className="gw-slip" id="gw-slip" style={at({ x: P.slip.x, y: P.slip.y, w: P.slip.w })}>
        <div className="gw-card a">
          <span className="gw-who">Notice</span>
          <p lang="fr">
            <Parts parts={NOTICE_PARTS} side="a" />
          </p>
        </div>
        <div className="gw-card b">
          <span className="gw-who">Post on X</span>
          <p lang="fr">
            <Parts parts={MESSAGE_PARTS} side="b" />
          </p>
        </div>
        <div className="gw-keys" id="gw-keys">
          <span className="gw-key" id="gw-key-same">Same story</span>
          <span className="gw-key" id="gw-key-twisted">Twisted</span>
          <span className="gw-key">Calls it out</span>
          <span className="gw-key">Unrelated</span>
        </div>
        <span className="gw-nokey">No true / false key</span>
      </div>

      {/* 6 · the decoy stream */}
      <div className="gw-stream" id="gw-stream" style={at({ x: P.stream.x, y: P.stream.y, w: P.stream.w })}>
        <div className="gw-stream-track">
          {Array.from({ length: 7 }, (_, i) =>
            i === 3 ? (
              <div key={i} className="gw-sslip decoy" id="gw-decoy">
                <p lang="fr">{data.decoyTitle}</p>
                <span className="gw-sstamp">Same story</span>
                <span className="gw-snips">✂ Unrelated × {data.decoyRejectors}</span>
              </div>
            ) : (
              <div key={i} className="gw-sslip">
                <i />
                <i className="short" />
                <span className="gw-sstamp">Same story</span>
              </div>
            ),
          )}
        </div>
      </div>
      <div className="gw-weight" id="gw-weight" style={at({ x: P.stream.x, y: P.stream.y + 960, w: P.stream.w })}>
        <small>Weight of each fake account</small>
        <div className="gw-weight-bar">
          <i id="gw-weight-fill" />
        </div>
        <b id="gw-weight-num">1</b>
      </div>

      {/* 7 · the link */}
      <div className="gw-linkplace" id="gw-linkplace" style={at(P.link)}>
        <div className="gw-cons-row">
          {data.consensus.map((c, i) => (
            <span key={c.communityLabel} className="gw-cons" id={`gw-cons-${i}`}>
              <b>{c.surveyLabel}</b>
              <small>{c.communityLabel}</small>
            </span>
          ))}
        </div>
        <div className="gw-mini a">
          <span className="gw-who">Notice</span>
          <p lang="fr">Coupure d’eau rue des Lilas, mardi 9 h–17 h</p>
        </div>
        <div className="gw-twist">
          <i id="gw-twist-line" />
          <i id="gw-twist-red" />
          <span id="gw-twist-label">Twisted</span>
        </div>
        <div className="gw-mini b">
          <span className="gw-who">Post on X</span>
          <p lang="fr">Ne buvez pas l’eau du robinet à Lyon jusqu’à vendredi</p>
        </div>
      </div>

      {/* 8 · two mornings */}
      <div className="gw-split" style={at(P.split)}>
        <div className="gw-half" id="gw-split-left">
          <h3>Counting votes</h3>
          <div className="gw-held">
            <span className="gw-label inline" id="gw-out-label">Repeats an official notice</span>
          </div>
          <div className="gw-shelves mini" id="gw-out-shelf">{bottles(24)}</div>
          <p className="gw-out" id="gw-out-left">The rumour is labelled official, and people empty the shelves.</p>
        </div>
        <div className="gw-half" id="gw-split-right">
          <h3>Vigie guard</h3>
          <div className="gw-held">
            <span className="gw-chip" id="gw-out-held">Held</span>
            <span className="gw-chip red" id="gw-out-twisted">Twisted</span>
          </div>
          <div className="gw-shelves mini">{bottles(24)}</div>
          <p className="gw-out" id="gw-out-right">The rumour is held, and readers see exactly how it was twisted.</p>
        </div>
      </div>
    </div>
  );
}
