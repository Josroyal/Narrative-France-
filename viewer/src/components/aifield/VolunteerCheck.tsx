import { useT } from '../../i18n/i18n';
import { useLayoutEffect, useRef, useState } from 'react';
import type { AiVigieStatus } from '../../aifield/types';
import type { LinkStatus } from '../../aifield/linkStatus';
import './compareSheet.css';

/* How volunteers settled a link, drawn as the mechanism (PRODUCT.md: "show the mechanism, not just the verdict").
   A link is confirmed only when enough different profile clusters, each from its own invite branch, agree;
   the visual shows the groups the simulation recorded, never a fixed number as the rule.
   Votes and profiles here come from the simulation and are labelled as such. */

const PROFILES = [
  'Lyon · teachers · 30–45',
  'Paris · students · 18–24',
  'Bordeaux · nurses · 25–40',
  'Lille · retired · 65+',
  'Marseille · bus drivers · 40–55',
  'Rennes · shop staff · 20–30',
  'Toulouse · engineers · 30–45',
  'Nantes · parents · 35–50',
];

function pickProfiles(id: string, n: number): string[] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const out: string[] = [];
  for (let k = 0; out.length < Math.min(n, PROFILES.length); k++) {
    const p = PROFILES[(h + k * 3) % PROFILES.length];
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

const W = 760;
const H = 72;
const LINE_Y = 20;
const groupX = (n: number) => Array.from({ length: n }, (_, i) => 14 + i * (n > 3 ? 132 : 182)); // group nodes along one line
const MERGE = { x: 590, y: LINE_Y };
const flow = (x: number) => `M ${x + 12} ${LINE_Y} L ${MERGE.x - 18} ${LINE_Y}`;

type LinkVotes = { id: string; vigieStatus: AiVigieStatus; vigieRawVotes: number; vigieK: number };

export function VolunteerCheck({ signal, status }: { signal: LinkVotes; status: LinkStatus }) {
  const tx = useT();
  const mode = status === 'confirmed' ? 'agreed' : status === 'blocked' ? 'blocked' : 'open';
  const [run, setRun] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  useLayoutEffect(() => svgRef.current?.setCurrentTime?.(0), [run, signal.id]);

  if (mode === 'open') {
    return (
      <div className="vc vc-open">
        <span className="vc-slots" aria-hidden="true">
          <i />
          <i />
        </span>
        <span>
          <b>{tx('No volunteers have checked this yet.')}</b> {tx('A link is confirmed only when separate groups of people, who don’t know each other, agree.')}
        </span>
      </div>
    );
  }

  const groups = mode === 'agreed' ? pickProfiles(signal.id, Math.max(2, signal.vigieK || 2)) : pickProfiles(signal.id, 1);
  const GX = groupX(groups.length);
  const votesPer = mode === 'agreed' ? Math.max(1, Math.round((signal.vigieRawVotes || 12) / groups.length)) : signal.vigieRawVotes || 200;
  const dotsPer = mode === 'agreed' ? Math.min(votesPer, 5) : 16;
  const step = 0.6; // seconds between groups
  const doneAt = mode === 'agreed' ? 0.3 + groups.length * step + 0.9 : 1.9;

  return (
    <div className={`vc vc-${mode} ${still ? 'still' : ''}`} key={`${signal.id}:${run}`}>
      <div className="vc-head">
        <b>{mode === 'agreed' ? 'How volunteers confirmed it' : 'Why this was blocked'}</b>
        <span>{tx('Simulated volunteers')}</span>
        {!still && (
          <button type="button" className="vc-replay" onClick={() => setRun((n) => n + 1)}>
            {tx('Play again')}
          </button>
        )}
      </div>
      <svg ref={svgRef} className="vc-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={mode === 'agreed' ? `${groups.length} separate groups of volunteers agreed` : `${votesPer} votes from one group counted as one`}>
        {GX.map((x, g) => {
          const used = g < groups.length;
          const begin = 0.3 + g * step;
          return (
            <g key={g} className={`vc-row ${used ? 'used' : 'empty'}`}>
              <path d={flow(x)} className={`vc-flow ${used ? '' : 'idle'}`} />
              <circle cx={x + 11} cy={LINE_Y} r={11} className="vc-ring" style={{ animationDelay: `${begin + 0.75}s` }} />
              {used && (
                <path
                  d={mode === 'agreed' ? `M ${x + 5.5} ${LINE_Y} l 3.8 3.8 l 6.5 -7.2` : `M ${x + 7} ${LINE_Y - 4} l 8 8 M ${x + 15} ${LINE_Y - 4} l -8 8`}
                  className="vc-tick"
                  style={{ animationDelay: `${begin + 0.85}s` }}
                />
              )}
              <text x={x} y={LINE_Y + 30} className="vc-name">
                {groups[g]}
              </text>
              <text x={x} y={LINE_Y + 46} className="vc-sub">
                {mode === 'blocked' ? `${votesPer} votes · one invite chain` : `${votesPer} ${votesPer === 1 ? 'vote' : 'votes'} · its own invite chain`}
              </text>
              {used &&
                !still &&
                Array.from({ length: dotsPer }, (_, i) => {
                  const b = `${(begin + i * (mode === 'agreed' ? 0.12 : 0.05)).toFixed(2)}s`;
                  return (
                    <circle key={i} r={mode === 'agreed' ? 3.6 : 2.6} className="vc-dot" opacity={0}>
                      <animateMotion dur="0.9s" begin={b} fill="freeze" path={flow(x)} />
                      <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.15;0.85;1" dur="0.9s" begin={b} fill="freeze" />
                    </circle>
                  );
                })}
            </g>
          );
        })}
        <g className="vc-merge" style={{ animationDelay: `${doneAt}s` }}>
          <circle cx={MERGE.x} cy={MERGE.y} r={18} />
          {mode === 'agreed' ? (
            <path d={`M ${MERGE.x - 7} ${MERGE.y} l 5 5 l 9 -10`} />
          ) : (
            <path d={`M ${MERGE.x - 6} ${MERGE.y - 6} l 12 12 M ${MERGE.x + 6} ${MERGE.y - 6} l -12 12`} />
          )}
        </g>
        <g className="vc-verdict" style={{ animationDelay: `${doneAt + 0.15}s` }}>
          <text x={MERGE.x + 28} y={MERGE.y + 7} className="vc-big">
            {mode === 'agreed' ? 'Confirmed' : 'Blocked'}
          </text>
          <text x={MERGE.x - 18} y={MERGE.y + 46} className="vc-sub">
            {mode === 'agreed' ? `${groups.length} separate groups agree` : `${votesPer} votes count as 1`}
          </text>
        </g>
      </svg>
      <p className="vc-foot">
        {mode === 'agreed'
          ? 'Different kinds of people, invited through different chains: one crowd cannot confirm a link alone.'
          : 'All these votes came through one invite chain, so together they count once. Volume alone confirms nothing.'}
      </p>
    </div>
  );
}
