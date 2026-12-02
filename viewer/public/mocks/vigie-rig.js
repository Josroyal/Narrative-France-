import { gsap } from '/vendor/gsap.module.js';
// Shared Vigie rig for the mock pages (the app's version is src/components/mascot/Vigie.tsx).
const R = '#E1000F', G = '#0E7C55';
const BUBBLE = 'M 32 8 A 22 22 0 1 1 19.8 48.3 L 9 56 L 13.4 43.5 A 22 22 0 0 1 32 8 Z';
gsap.defaults({ overwrite: 'auto' });
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export { gsap };

// One rig: echo outline (the retelling), body, two eyes (pill, round and happy-arc forms), brows, tick.
export function makeRig(el, tone = 'bleu') {
  const B = tone === 'light' ? '#fff' : '#000091', W = tone === 'light' ? '#000091' : '#fff';
  el.innerHTML = `<svg viewBox="0 0 72 64" width="100%" height="100%" overflow="visible">
    <g class="echo"><path d="${BUBBLE}" fill="none" stroke="${B}" stroke-width="2.6" stroke-linejoin="round"/></g>
    <g class="body">
      <path d="${BUBBLE}" fill="${B}"/>
      <g class="brows" opacity="0">
        <path class="brow l" d="M 21.5 19.5 L 28.5 21" stroke="${W}" stroke-width="2.4" stroke-linecap="round"/>
        <path class="brow r" d="M 42.5 19.5 L 35.5 21" stroke="${W}" stroke-width="2.4" stroke-linecap="round"/>
      </g>
      <g class="eyes">
        <g class="eye l"><rect class="pill" x="-2.5" y="-5.5" width="5" height="11" rx="2.5" fill="${W}"/><path class="arc" d="M -3.5 1.5 Q 0 -3.5 3.5 1.5" stroke="${W}" stroke-width="2.6" fill="none" stroke-linecap="round" opacity="0"/></g>
        <g class="eye r"><rect class="pill" x="-2.5" y="-5.5" width="5" height="11" rx="2.5" fill="${W}"/><path class="arc" d="M -3.5 1.5 Q 0 -3.5 3.5 1.5" stroke="${W}" stroke-width="2.6" fill="none" stroke-linecap="round" opacity="0"/></g>
      </g>
      <g class="tick" opacity="0"><circle cx="50" cy="48" r="7.5" fill="${G}" stroke="#fff" stroke-width="2.5"/><path d="M 46.6 48 l 2.4 2.5 l 4.6 -5" stroke="#fff" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>
    </g>
  </svg>`;
  const q = (s) => el.querySelector(s);
  const svg = q('svg'), body = q('.body'), echo = q('.echo'), echoPath = q('.echo path');
  const eyes = q('.eyes'), eyeL = q('.eye.l'), eyeR = q('.eye.r');
  const pills = el.querySelectorAll('.pill'), arcs = el.querySelectorAll('.arc');
  const brows = q('.brows'), browL = q('.brow.l'), browR = q('.brow.r'), tick = q('.tick');
  gsap.set(body, { transformOrigin: '32px 52px' });
  gsap.set(echo, { x: 5, y: 4, transformOrigin: '32px 30px' });
  gsap.set(eyeL, { x: 26.5, y: 30 });
  gsap.set(eyeR, { x: 37.5, y: 30 });
  gsap.set([...pills], { transformOrigin: '0px 0px' });
  const look = { x: 0, y: 0 };
  let gazeLock = null;
  const gazeTo = (dx, dy) => gsap.to(eyes, { x: dx, y: dy, duration: 0.35, ease: 'power3.out', overwrite: 'auto' });

  // Blink on its own, every few seconds, unless the eyes are closed in a happy arc.
  let happy = false;
  const blink = () => {
    if (!happy && !reduce) gsap.to([...pills], { scaleY: 0.1, duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.in' });
    gsap.delayedCall(2.2 + Math.random() * 3, blink);
  };
  gsap.delayedCall(1.5, blink);

  const mood = {};
  let wobble;
  function reset() {
    happy = false; wobble?.kill();
    gsap.killTweensOf([echo, echoPath, body, brows, browL, browR, tick, ...pills, ...arcs]);
    gsap.to(echoPath, { stroke: B, duration: 0.2 });
    gsap.to([...pills], { scaleX: 1, scaleY: 1, opacity: 1, duration: 0.25, ease: 'power3.out' });
    gsap.to([...arcs], { opacity: 0, duration: 0.15 });
    gsap.to(brows, { opacity: 0, duration: 0.15 });
    gsap.to(tick, { opacity: 0, scale: 0.6, transformOrigin: '50px 48px', duration: 0.15 });
  }
  // Curious: head tilt, one eye a little taller, a small hop.
  mood.curious = () => {
    reset();
    gsap.to(body, { rotation: -7, duration: 0.5, ease: 'back.out(2)' });
    gsap.to(echo, { x: 5, y: 4, rotation: -4, duration: 0.6, ease: 'power3.out' });
    gsap.to(pills[0], { scaleY: 1.15, duration: 0.3 });
    hop(0.6);
  };
  // Twisted: eyes go wide and round, brows shoot up, the retelling tears off in red and shivers.
  mood.twisted = () => {
    reset();
    gsap.to([...pills], { scaleX: 1.5, scaleY: 1.2, duration: 0.18, ease: 'back.out(3)' });
    gsap.to(brows, { opacity: 1, duration: 0.15 });
    gsap.fromTo(browL, { rotation: 0 }, { rotation: -16, y: -2, svgOrigin: '25 20', duration: 0.2 });
    gsap.fromTo(browR, { rotation: 0 }, { rotation: 16, y: -2, svgOrigin: '39 20', duration: 0.2 });
    gsap.to(body, { rotation: 4, duration: 0.25, ease: 'power3.out' });
    gsap.fromTo(body, { scaleY: 0.86, scaleX: 1.1 }, { scaleY: 1, scaleX: 1, duration: 0.6, ease: 'elastic.out(1.1, 0.4)' });
    gsap.to(echoPath, { stroke: R, duration: 0.15 });
    gsap.to(echo, { x: 12, y: 8, rotation: 10, duration: 0.35, ease: 'power4.out' });
    if (!reduce) wobble = gsap.to(echo, { rotation: 13, x: 13.5, duration: 0.09, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: 0.35 });
  };
  // Following: squints and leans in, the retelling trails behind like motion.
  mood.following = () => {
    reset();
    gsap.to([...pills], { scaleY: 0.45, scaleX: 1.15, duration: 0.25 });
    gsap.to(body, { rotation: 9, duration: 0.4, ease: 'power3.out' });
    gsap.to(echo, { x: -7, y: 3, rotation: 6, duration: 0.5, ease: 'power3.out' });
  };
  // Noted: eyes close in a happy arc, the retelling snaps back into place, a green tick pops.
  mood.noted = () => {
    reset(); happy = true;
    gsap.to([...pills], { opacity: 0, duration: 0.12 });
    gsap.to([...arcs], { opacity: 1, duration: 0.15, delay: 0.05 });
    gsap.to(body, { rotation: 0, duration: 0.4 });
    gsap.to(echo, { x: 0, y: 0, rotation: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)' });
    gsap.to(tick, { opacity: 1, scale: 1, duration: 0.4, delay: 0.25, ease: 'back.out(3)' });
    hop(0.35);
  };
  // Inviting: looks at the button and bounces, as if to say "this way".
  mood.inviting = () => {
    reset();
    gsap.to(body, { rotation: -4, duration: 0.4 });
    gsap.to(echo, { x: 5, y: 4, rotation: 0, duration: 0.5 });
    gsap.to(pills[1], { scaleY: 1.15, duration: 0.3 });
    if (!reduce) gsap.to(body, { y: -5, duration: 0.28, yoyo: true, repeat: 3, ease: 'power2.out' });
  };
  function hop(d) {
    if (reduce) return;
    gsap.timeline()
      .to(body, { scaleY: 0.9, scaleX: 1.06, duration: 0.09 })
      .to(body, { y: -8, scaleY: 1.06, scaleX: 0.96, duration: 0.18, ease: 'power2.out' })
      .to(body, { y: 0, scaleY: 1, scaleX: 1, duration: d, ease: 'bounce.out' });
  }
  // Eyes follow a point on screen, within a small range so they stay inside the face.
  function lookAt(px, py) {
    const r = svg.getBoundingClientRect();
    const cx = r.left + r.width * 0.45, cy = r.top + r.height * 0.47;
    const dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 260);
    gazeTo((dx / d) * 4 * k, (dy / d) * 3 * k);
  }
  return { mood, lookAt, setLock: (fn) => { gazeLock = fn; }, get lock() { return gazeLock; }, body, echo, pills, gazeTo };
}

