import { useT } from '../../i18n/i18n';
import { useEffect, useRef, useState } from 'react';
import { Vigie, type VigieMood } from '../mascot/Vigie';
import { useAnyTourOpen } from './tourState';
import { useVigieFlight, type VigieMove } from './useVigieFlight';
import './vigie.css';

export type { VigieMove } from './useVigieFlight';

/** Up to three plain actions Vigie offers on this screen. */
export function VigieChips({ moves, onPick }: { moves: VigieMove[]; onPick: (m: VigieMove) => void }) {
  const tx = useT();
  if (!moves.length) return null;
  return (
    <div className="vd-chips" role="group" aria-label={tx('What Narro can show you')}>
      {moves.slice(0, 3).map((m) => (
        <button key={m.id} type="button" className="vd-chip" onClick={() => onPick(m)}>
          {tx(m.label)} <span aria-hidden="true">›</span>
        </button>
      ))}
    </div>
  );
}

function useNarrow() {
  const q = '(max-width: 959px)';
  const [narrow, setNarrow] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

interface VigieDockProps {
  /** remembers per screen whether the chips are open */
  id: string;
  line: string;
  mood: VigieMood;
  watch?: Element | null;
  moves: VigieMove[];
  /** a sheet covers the canvas: Vigie and its line only */
  compact?: boolean;
  className?: string;
  /** sits in a header row: Vigie, its line and the moves on one line */
  inline?: boolean;
  /** keeps its place but shows nothing (e.g. while Vigie rides a replay elsewhere) */
  resting?: boolean;
  /** the moves are the screen's own controls: always shown, and clicking Vigie does not fold them away */
  pinned?: boolean;
  /** hands the screen a way to send Vigie home on its own events (close, reset, lens change), or out on a move of its own */
  onReady?: (api: { home: () => void; fly: (move: VigieMove) => void }) => void;
}

/**
 * Vigie's home on a screen: Vigie, what it is telling you, and the moves it can show you.
 * Picking a move flies Vigie to the result; a dashed footprint keeps its place while it is away.
 */
export function VigieDock({ id, line, mood, watch = null, moves, compact = false, inline = false, resting = false, pinned = false, className = '', onReady }: VigieDockProps) {
  const tx = useT();
  const tourOpen = useAnyTourOpen();
  const narrow = useNarrow();
  const homeRef = useRef<HTMLDivElement>(null);
  const key = `vigie-chips:${id}`;
  const [open, setOpen] = useState(() => (localStorage.getItem(key) ?? (narrow ? '0' : '1')) === '1');
  useEffect(() => setOpen((localStorage.getItem(key) ?? (narrow ? '0' : '1')) === '1'), [key, narrow]);
  const toggle = () =>
    setOpen((v) => {
      localStorage.setItem(key, v ? '0' : '1');
      return !v;
    });

  const { fly, home, away, notice, layer } = useVigieFlight({ homeEl: () => homeRef.current, disabled: tourOpen });
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  useEffect(() => {
    onReadyRef.current?.({ home, fly });
  }, [home, fly]);
  // keyboard users land back on Vigie when it comes home
  const meRef = useRef<HTMLButtonElement>(null);
  const wasAway = useRef(false);
  useEffect(() => {
    if (wasAway.current && !away && (document.activeElement === document.body || !document.activeElement)) meRef.current?.focus({ preventScroll: true });
    wasAway.current = Boolean(away);
  }, [away]);

  const small = compact || narrow;
  const showChips = (open || pinned) && !compact && moves.length > 0;

  return (
    <div className={`vd ${small ? 'small' : ''} ${inline ? 'inline' : ''} ${resting ? 'resting' : ''} ${className}`} hidden={tourOpen}>
      <div ref={homeRef} className={`vd-home ${away ? 'away' : ''}`}>
        {away ? (
          <span className="vd-footprint" aria-hidden="true" />
        ) : (
          <>
            <button
              ref={meRef}
              type="button"
              className="vd-me"
              aria-expanded={showChips}
              aria-label={tx(showChips ? 'Hide what Narro can show you' : 'Ask Narro what to look at')}
              onClick={pinned ? undefined : toggle}
              disabled={compact}
            >
              <Vigie mood={mood} watch={watch} size={small ? 44 : inline ? 52 : 72} />
            </button>
            <div className="vd-say">
              <p key={notice ?? line} role="status">
                {tx(notice ?? line)}
              </p>
              {showChips && <VigieChips moves={moves} onPick={fly} />}
              {!showChips && !compact && narrow && moves.length > 0 && (
                <button type="button" className="vd-ask" onClick={toggle}>
                  {tx('Ask Narro')}
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {layer}
    </div>
  );
}
