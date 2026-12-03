import { useEffect, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';

/**
 * Vigie: the observatory's guide. A story drawn as a Bleu France speech bubble, with an outline of
 * itself slightly off behind it: the retelling that never quite lines up with the original.
 * It is a small GSAP rig (body, echo, eyes, brows, tick) that acts out a mood and keeps an eye on
 * the pointer. Red only ever means the context was cut; green only means a Community Note.
 */
export type VigieMood = 'curious' | 'twisted' | 'following' | 'noted' | 'inviting' | 'sad';

const BLEU = '#000091';
const CUT = '#E1000F';
const NOTE = '#0E7C55';
const BUBBLE = 'M 32 8 A 22 22 0 1 1 19.8 48.3 L 9 56 L 13.4 43.5 A 22 22 0 0 1 32 8 Z';

interface VigieProps {
  mood: VigieMood;
  size?: number;
  /** 'light' draws it white on dark surfaces. */
  tone?: 'bleu' | 'light';
  /** Glance around when the pointer has been still for a while (big instances only). */
  idle?: boolean;
  /** Look at this element instead of the pointer. */
  watch?: Element | null;
  className?: string;
}

export function Vigie({ mood, size = 64, tone = 'bleu', idle = false, watch = null, className = '' }: VigieProps) {
  const ref = useRef<SVGSVGElement>(null);
  const api = useRef<{ act: (m: VigieMood) => void; lookAt: (x: number, y: number) => void; glance: () => void } | null>(null);
  const watchRef = useRef(watch);
  watchRef.current = watch;
  const fill = tone === 'light' ? '#fff' : BLEU;
  const face = tone === 'light' ? BLEU : '#fff';

  useLayoutEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const q = <T extends Element>(s: string) => svg.querySelector(s) as T;
    const body = q('.vg-body');
    const echo = q('.vg-echo');
    const echoPath = q('.vg-echo path');
    const eyes = q('.vg-eyes');
    const pills = Array.from(svg.querySelectorAll('.vg-pill'));
    const arcs = Array.from(svg.querySelectorAll('.vg-arc'));
    const brows = q('.vg-brows');
    const browL = q('.vg-brow.l');
    const browR = q('.vg-brow.r');
    const tick = q('.vg-tick');
    // every tween takes over the properties it touches, so moods never fight each other
    const to = (t: gsap.TweenTarget, v: gsap.TweenVars) => gsap.to(t, { overwrite: 'auto', ...v });
    const fromTo = (t: gsap.TweenTarget, a: gsap.TweenVars, v: gsap.TweenVars) => gsap.fromTo(t, a, { overwrite: 'auto', ...v });
    let happy = false;
    let wobble: gsap.core.Tween | null = null;

    const ctx = gsap.context(() => {
      gsap.set(body, { transformOrigin: '50% 90%' });
      gsap.set(echo, { x: 5, y: 4, transformOrigin: '50% 50%' });
      gsap.set(pills, { transformOrigin: '50% 50%' });
      gsap.set(tick, { opacity: 0, scale: 0.6, transformOrigin: '50% 50%' });

      const blink = () => {
        if (!happy && !reduce) to(pills, { scaleY: 0.1, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.in' });
        gsap.delayedCall(2.2 + Math.random() * 3, blink);
      };
      gsap.delayedCall(1.2 + Math.random(), blink);
    });

    const hop = (settle: number) => {
      if (reduce) return;
      gsap
        .timeline()
        .to(body, { scaleY: 0.9, scaleX: 1.06, duration: 0.09 })
        .to(body, { y: -8, scaleY: 1.06, scaleX: 0.96, duration: 0.18, ease: 'power2.out' })
        .to(body, { y: 0, scaleY: 1, scaleX: 1, duration: settle, ease: 'bounce.out' });
    };
    const reset = () => {
      happy = false;
      wobble?.kill();
      wobble = null;
      to(echoPath, { stroke: fill, duration: 0.2 });
      to(pills, { scaleX: 1, scaleY: 1, opacity: 1, duration: 0.25, ease: 'power3.out' });
      to(arcs, { opacity: 0, duration: 0.15 });
      to(brows, { opacity: 0, duration: 0.15 });
      to(tick, { opacity: 0, scale: 0.6, duration: 0.15 });
      to(body, { y: 0, duration: 0.3 });
    };
    const d = (t: number) => (reduce ? 0 : t);
    const act = (m: VigieMood) => {
      reset();
      if (m === 'curious') {
        to(body, { rotation: -7, duration: d(0.5), ease: 'back.out(2)' });
        to(echo, { x: 5, y: 4, rotation: -4, duration: d(0.6), ease: 'power3.out' });
        to(pills[0], { scaleY: 1.15, duration: d(0.3) });
        hop(0.6);
      } else if (m === 'twisted') {
        // wide eyes, brows up, and the retelling tears off in red and shivers
        to(pills, { scaleX: 1.5, scaleY: 1.2, duration: d(0.18), ease: 'back.out(3)' });
        to(brows, { opacity: 1, duration: 0.15 });
        fromTo(browL, { rotation: 0 }, { rotation: -16, y: -2, svgOrigin: '25 20', duration: d(0.2) });
        fromTo(browR, { rotation: 0 }, { rotation: 16, y: -2, svgOrigin: '39 20', duration: d(0.2) });
        to(body, { rotation: 4, duration: d(0.25), ease: 'power3.out' });
        if (!reduce) fromTo(body, { scaleY: 0.86, scaleX: 1.1 }, { scaleY: 1, scaleX: 1, duration: 0.6, ease: 'elastic.out(1.1, 0.4)' });
        to(echoPath, { stroke: CUT, duration: 0.15 });
        to(echo, { x: 12, y: 8, rotation: 10, duration: d(0.35), ease: 'power4.out' });
        if (!reduce) wobble = to(echo, { rotation: 13, x: 13.5, duration: 0.09, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: 0.35 });
      } else if (m === 'following') {
        // squints and leans in; the retelling trails behind
        to(pills, { scaleY: 0.45, scaleX: 1.15, duration: d(0.25) });
        to(body, { rotation: 9, duration: d(0.4), ease: 'power3.out' });
        to(echo, { x: -7, y: 3, rotation: 6, duration: d(0.5), ease: 'power3.out' });
      } else if (m === 'noted') {
        // happy eyes, the retelling snaps back into place, a green tick
        happy = true;
        to(pills, { opacity: 0, duration: 0.12 });
        to(arcs, { opacity: 1, duration: 0.15, delay: 0.05 });
        to(body, { rotation: 0, duration: d(0.4) });
        to(echo, { x: 0, y: 0, rotation: 0, duration: d(0.7), ease: 'elastic.out(1, 0.45)' });
        to(tick, { opacity: 1, scale: 1, duration: d(0.4), delay: d(0.25), ease: 'back.out(3)' });
        hop(0.35);
      } else if (m === 'sad') {
        // worried brows, eyes down, slumped: something is missing
        to(pills, { scaleY: 0.75, duration: d(0.3) });
        to(eyes, { y: 2.5, duration: d(0.4) });
        to(brows, { opacity: 1, duration: 0.2 });
        fromTo(browL, { rotation: 0 }, { rotation: -24, y: 1, svgOrigin: '28.5 21', duration: d(0.35) });
        fromTo(browR, { rotation: 0 }, { rotation: 24, y: 1, svgOrigin: '35.5 21', duration: d(0.35) });
        to(body, { rotation: 6, y: 3, duration: d(0.6), ease: 'power2.out' });
        to(echo, { x: 3, y: 7, rotation: 3, duration: d(0.7), ease: 'power2.out' });
      } else {
        // inviting: a little bounce, as if to say "this way"
        to(body, { rotation: -4, duration: d(0.4) });
        to(echo, { x: 5, y: 4, rotation: 0, duration: d(0.5) });
        to(pills[1], { scaleY: 1.15, duration: d(0.3) });
        if (!reduce) to(body, { y: -5, duration: 0.28, yoyo: true, repeat: 3, ease: 'power2.out' });
      }
    };
    const gaze = (x: number, y: number) => to(eyes, { x, y, duration: 0.35, ease: 'power3.out' });
    const lookAt = (px: number, py: number) => {
      const r = svg.getBoundingClientRect();
      const dx = px - (r.left + r.width * 0.45);
      const dy = py - (r.top + r.height * 0.47);
      const dist = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, dist / 260);
      gaze((dx / dist) * 4 * k, (dy / dist) * 3 * k);
    };
    const glance = () => {
      if (reduce) return;
      gaze(-4, 0);
      gsap.delayedCall(0.7, () => void gaze(4, -1));
      gsap.delayedCall(1.4, () => void gaze(0, 0));
    };
    api.current = { act, lookAt, glance };
    return () => {
      wobble?.kill();
      ctx.revert();
      gsap.killTweensOf([body, echo, echoPath, eyes, brows, browL, browR, tick, ...pills, ...arcs]);
      api.current = null;
    };
  }, [fill]);

  useEffect(() => {
    api.current?.act(mood);
  }, [mood, fill]);

  // when told to watch something that moves on its own (a story travelling a route), keep looking at it
  useEffect(() => {
    if (!watch) return;
    const id = window.setInterval(() => {
      const b = watch.getBoundingClientRect();
      api.current?.lookAt(b.left + b.width / 2, b.top + b.height / 2);
    }, 120);
    return () => window.clearInterval(id);
  }, [watch]);

  // eyes follow the pointer, or the element it has been told to watch
  useEffect(() => {
    let still: number | undefined;
    const arm = () => {
      if (!idle) return;
      window.clearTimeout(still);
      still = window.setTimeout(function again() {
        api.current?.glance();
        still = window.setTimeout(again, 6000);
      }, 4000);
    };
    const move = (e: PointerEvent) => {
      arm();
      const w = watchRef.current;
      if (w) {
        const b = w.getBoundingClientRect();
        api.current?.lookAt(b.left + b.width / 2, b.top + b.height / 2);
      } else api.current?.lookAt(e.clientX, e.clientY);
    };
    window.addEventListener('pointermove', move, { passive: true });
    arm();
    return () => {
      window.removeEventListener('pointermove', move);
      window.clearTimeout(still);
    };
  }, [idle]);

  return (
    <svg ref={ref} className={`vg ${className}`} width={size} height={size * 0.9} viewBox="0 0 72 64" overflow="visible" aria-hidden="true">
      <g className="vg-echo">
        <path d={BUBBLE} fill="none" stroke={fill} strokeWidth="2.6" strokeLinejoin="round" />
      </g>
      <g className="vg-body">
        <path d={BUBBLE} fill={fill} />
        <g className="vg-brows" opacity="0">
          <path className="vg-brow l" d="M 21.5 19.5 L 28.5 21" stroke={face} strokeWidth="2.4" strokeLinecap="round" />
          <path className="vg-brow r" d="M 42.5 19.5 L 35.5 21" stroke={face} strokeWidth="2.4" strokeLinecap="round" />
        </g>
        <g className="vg-eyes">
          {[26.5, 37.5].map((x) => (
            <g key={x} transform={`translate(${x} 30)`}>
              <rect className="vg-pill" x="-2.5" y="-5.5" width="5" height="11" rx="2.5" fill={face} />
              <path className="vg-arc" d="M -3.5 1.5 Q 0 -3.5 3.5 1.5" stroke={face} strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0" />
            </g>
          ))}
        </g>
        <g className="vg-tick">
          <circle cx="50" cy="48" r="7.5" fill={NOTE} stroke="#fff" strokeWidth="2.5" />
          <path d="M 46.6 48 l 2.4 2.5 l 4.6 -5" stroke="#fff" strokeWidth="2.3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
    </svg>
  );
}
