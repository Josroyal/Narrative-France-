import { useT } from '../../i18n/i18n';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Vigie } from '../mascot/Vigie';
import { autoToursQuiet, markTourOpen } from '../vigie/tourState';
import './tour.css';

export interface TourStep {
  /** CSS selector of the element to spotlight; none centres the card. */
  target?: string;
  title: string;
  body: string;
}

type Rect = { top: number; left: number; width: number; height: number };
const CARD_W = 340;
const CARD_H = 190;
const seenKey = (id: string) => `tour-seen:${id}`;

/**
 * A short first-visit tour: it opens once per view, then stays behind a
 * "How to read this" button. Returns that button and the tour layer.
 */
export function useTour(id: string, steps: TourStep[], ready = true) {
  const tx = useT();
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    if (!ready || localStorage.getItem(seenKey(id))) return;
    // let the view settle first; a view Vigie just flew to keeps its tour for the next visit
    const t = window.setTimeout(() => !autoToursQuiet() && setStep(0), 900);
    return () => window.clearTimeout(t);
  }, [id, ready]);

  const close = useCallback(() => {
    localStorage.setItem(seenKey(id), '1');
    setStep(null);
  }, [id]);

  // while a tour is open the docked Vigie steps aside
  const isOpen = step != null;
  useEffect(() => {
    if (!isOpen) return;
    markTourOpen(true);
    return () => markTourOpen(false);
  }, [isOpen]);

  // the part of the view this tour explains went away (story closed, sheet closed): put it away for now
  useEffect(() => {
    if (!ready) setStep(null);
  }, [ready]);

  const button = (
    <button type="button" className="tour-help" onClick={() => setStep(0)}>
      {tx('How to read this')}
    </button>
  );
  const layer = step == null ? null : createPortal(<TourLayer steps={steps} step={step} onStep={setStep} onClose={close} />, document.body);
  return { button, layer, start: () => setStep(0) };
}

function TourLayer({ steps, step, onStep, onClose }: { steps: TourStep[]; step: number; onStep: (n: number) => void; onClose: () => void }) {
  const tx = useT();
  const s = steps[step];
  const [rect, setRect] = useState<Rect | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const last = step === steps.length - 1;

  useLayoutEffect(() => {
    const measure = () => {
      const el = s.target ? document.querySelector(s.target) : null;
      const r = el?.getBoundingClientRect();
      const next = r && r.width ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
      setRect((prev) =>
        prev && next && Math.abs(prev.top - next.top) + Math.abs(prev.left - next.left) + Math.abs(prev.width - next.width) + Math.abs(prev.height - next.height) < 1
          ? prev
          : next
      );
    };
    measure();
    // targets can still be moving (map intro, zoom), so keep following them
    const t = window.setInterval(measure, 250);
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('resize', measure);
    };
  }, [s.target]);

  useEffect(() => {
    nextRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, onClose]);

  // the card sits under the target, above it when there is no room, or inside it when the target fills the screen
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let top = vh / 2 - CARD_H / 2;
  let left = vw / 2 - CARD_W / 2;
  if (rect) {
    const pad = 8;
    if (rect.height > vh * 0.5) {
      top = rect.top + 24;
      left = rect.left + 24;
    } else if (rect.top + rect.height + pad + CARD_H < vh) {
      top = rect.top + rect.height + pad + 6;
      left = rect.left;
    } else {
      top = rect.top - pad - 6 - CARD_H;
      left = rect.left;
    }
    left = Math.max(12, Math.min(left, vw - CARD_W - 12));
    top = Math.max(12, top);
  }

  return (
    <div className="tour-root">
      {rect ? (
        <div className="tour-spot" style={{ top: rect.top - 8, left: rect.left - 8, width: rect.width + 16, height: rect.height + 16 }} />
      ) : (
        <div className="tour-dim" />
      )}
      <div className="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" style={{ top, left, width: CARD_W }}>
        <div className="tour-card-head">
          <Vigie mood={last ? 'noted' : 'inviting'} size={40} />
          <h2 id="tour-title">{tx(s.title)}</h2>
        </div>
        <p>{tx(s.body)}</p>
        <div className="tour-card-foot">
          <span className="tour-count">
            {step + 1} {tx('of')} {steps.length}
          </span>
          {!last && (
            <button type="button" className="tour-skip" onClick={onClose}>
              {tx('Skip')}
            </button>
          )}
          <button ref={nextRef} type="button" className="tour-next" onClick={() => (last ? onClose() : onStep(step + 1))}>
            {tx(last ? 'Got it' : 'Next')}
          </button>
        </div>
      </div>
    </div>
  );
}
