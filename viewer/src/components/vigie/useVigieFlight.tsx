import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { Vigie, type VigieMood } from '../mascot/Vigie';
import { arcPoint, perchFor, type Pt } from './perch';
import { quietAutoTours } from './tourState';
import { useT } from '../../i18n/i18n';

/** What a move sends Vigie to: an element, a selector resolved once the screen has reacted, or nothing. */
export type VigieTarget = Element | string | null;

export interface VigieMove {
  id: string;
  label: string;
  /** what Vigie says once it arrives */
  line: string;
  mood: VigieMood;
  /** does the screen action and names what Vigie should fly to */
  run: () => VigieTarget;
  /** called when Vigie comes home after this move (e.g. to restore a setting the move changed) */
  onHome?: () => void;
  /** the chip only acts; Vigie stays home */
  stay?: boolean;
}

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FLY = 0.7;

/** Wait for the screen to render what a move opened: up to 1s, measured every frame. */
function resolveTarget(t: VigieTarget): Promise<Element | null> {
  if (typeof t !== 'string') return Promise.resolve(t);
  const start = performance.now();
  return new Promise((done) => {
    const look = () => {
      const el = document.querySelector(t);
      if (el && el.getBoundingClientRect().width > 0) return done(el);
      if (performance.now() - start > 1000) return done(null);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

/**
 * Vigie leaves its home, flies to what a move opened and perches beside it, then flies back.
 * Only one flight at a time; Back, Esc and the screen's own close events bring it home.
 */
export function useVigieFlight({ homeEl, disabled = false }: { homeEl: () => Element | null; disabled?: boolean }) {
  const tx = useT();
  const [away, setAway] = useState<VigieMove | null>(null);
  const [target, setTarget] = useState<Element | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const pos = useRef<Pt>({ x: 0, y: 0 });
  const phase = useRef<'idle' | 'out' | 'perch' | 'back'>('idle');
  const anim = useRef<gsap.core.Tween | null>(null);
  const awayRef = useRef<VigieMove | null>(null);
  const startRef = useRef<Pt | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const backRef = useRef<HTMLButtonElement>(null);
  awayRef.current = away;

  const place = (p: Pt) => {
    pos.current = p;
    if (flyRef.current) flyRef.current.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
  };
  const homePoint = (): Pt => {
    const r = homeEl()?.getBoundingClientRect();
    return r ? { x: r.left, y: r.top } : pos.current;
  };
  const perchPoint = (el: Element): Pt => {
    const box = flyRef.current?.getBoundingClientRect();
    return perchFor(el.getBoundingClientRect(), { w: box?.width ?? 300, h: box?.height ?? 90 }, { w: window.innerWidth, h: window.innerHeight });
  };

  const finishHome = useCallback(() => {
    phase.current = 'idle';
    const m = awayRef.current;
    setAway(null);
    setTarget(null);
    m?.onHome?.();
  }, []);

  const home = useCallback(() => {
    if (!awayRef.current || phase.current === 'back') return;
    anim.current?.kill();
    phase.current = 'back';
    const from = { ...pos.current };
    const homeRect = homeEl()?.getBoundingClientRect();
    if (reduce() || !homeRect || homeRect.width === 0) {
      // reduced motion, or the dock is hidden (a sheet covers it): fade out instead of flying
      gsap.to(flyRef.current, { opacity: 0, duration: 0.15, onComplete: finishHome });
      return;
    }
    const k = { t: 0 };
    anim.current = gsap.to(k, {
      t: 1,
      duration: FLY * 0.85,
      ease: 'power3.inOut',
      onUpdate: () => place(arcPoint(from, homePoint(), k.t)),
      onComplete: finishHome,
    });
  }, [finishHome]);

  const fly = useCallback(
    (move: VigieMove) => {
      if (disabled) return;
      const go = async () => {
        // take off from where Vigie is now: the move may hide or move the dock
        const r = homeEl()?.getBoundingClientRect();
        startRef.current = r && r.width ? { x: r.left, y: r.top } : null;
        quietAutoTours(2500);
        const t = move.run();
        if (move.stay) return;
        const el = await resolveTarget(t);
        if (!el) {
          setNotice('I couldn’t open that one.');
          window.clearTimeout(noticeTimer.current);
          noticeTimer.current = window.setTimeout(() => setNotice(null), 3000);
          return;
        }
        setTarget(el);
        setAway(move);
        phase.current = 'out';
      };
      // one flight at a time: moves are only offered while Vigie is home
      if (awayRef.current) return;
      void go();
    },
    [disabled]
  );

  // the outbound flight starts once the flying Vigie is mounted (its size decides the perch)
  useLayoutEffect(() => {
    if (!away || !target || phase.current !== 'out') return;
    const from = startRef.current ?? perchPoint(target);
    place(from);
    if (reduce() || !startRef.current) {
      gsap.fromTo(flyRef.current, { opacity: 0 }, { opacity: 1, duration: 0.15 });
      place(perchPoint(target));
      phase.current = 'perch';
      return;
    }
    const k = { t: 0 };
    anim.current = gsap.to(k, {
      t: 1,
      duration: FLY,
      ease: 'power3.out',
      onUpdate: () => place(arcPoint(from, perchPoint(target), k.t)),
      onComplete: () => {
        phase.current = 'perch';
        backRef.current?.focus({ preventScroll: true });
      },
    });
  }, [away, target]);

  // while perched, follow the target (camera moves, resizes); Esc brings Vigie home
  useEffect(() => {
    if (!away || !target) return;
    let raf = 0;
    const follow = () => {
      if (phase.current === 'perch') {
        if (!target.isConnected) return home();
        place(perchPoint(target));
      }
      raf = requestAnimationFrame(follow);
    };
    raf = requestAnimationFrame(follow);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && home();
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
    };
  }, [away, target, home]);

  // a tour opened: Vigie belongs to the tour now
  useEffect(() => {
    if (disabled && awayRef.current) home();
  }, [disabled, home]);

  useEffect(
    () => () => {
      anim.current?.kill();
      window.clearTimeout(noticeTimer.current);
    },
    []
  );

  const layer: ReactNode =
    away && target
      ? createPortal(
          <div ref={flyRef} className={`vf-fly mood-${away.mood}`} role="status" aria-live="polite">
            <Vigie mood={away.mood} size={72} watch={target} />
            <div className="vf-say">
              <p>{tx(away.line)}</p>
              <button ref={backRef} type="button" onClick={home}>
                {tx('‹ Back')}
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return { fly, home, away, notice, layer };
}
