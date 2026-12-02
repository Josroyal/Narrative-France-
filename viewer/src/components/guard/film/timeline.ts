/* The Guard film's one timeline: 90 units = the script's 90 seconds.
   Camera moves are tweens of the world layer's transform; everything else animates in place. */
import gsap from 'gsap';
import type { FilmData } from './data';
import { FILM_UNITS } from './shots';
import { PLACES, frame, union, type Box } from './camera';
import { SPIKE, layoutDots } from './World';

const EASE_CAM = 'power3.inOut';

const hash01 = (i: number) => {
  const v = Math.sin(i * 91.345 + 3.7) * 43758.5453;
  return v - Math.floor(v);
};

export function buildFilmTimeline(root: HTMLElement, data: FilmData, vw: number, vh: number): gsap.core.Timeline {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll(sel)) as T[];
  const layout = layoutDots(data);
  const phone = vw < 600;
  const top = phone ? 0.33 : 0.25;
  const pad = phone ? 0.04 : 0.12;
  const shot = (box: Box, zoomMul = 1) => {
    const f = frame(box, vw, vh, { top, pad });
    if (zoomMul === 1) return f;
    return frame(box, vw, vh, { top, pad, zoom: f.scale * zoomMul });
  };

  const world = q('.gf-world');
  const dots = qa<SVGCircleElement>('#gw-dots circle');
  const idx = new Map(data.dots.map((d, i) => [d.id, i]));
  const botOrder = Object.keys(data.botParent);
  const directBots = botOrder.slice(0, data.entryInvites).map((id) => dots[idx.get(id) as number]);
  const laterBots = botOrder.slice(data.entryInvites).map((id) => dots[idx.get(id) as number]);
  const people = data.dots.map((d, i) => (d.bot ? null : dots[i])).filter(Boolean) as SVGCircleElement[];
  const voucherDots = data.entryVouchers.map((id) => dots[idx.get(id) as number]);
  const parentField = (id: string) => layout.field[idx.get(data.botParent[id]) as number];
  const homeId = layout.cells.find((c) => c.label === data.botHome)?.id ?? '';
  const numB = q('#gs-num b');
  const numL = q('#gs-num span');

  /* ── start-of-film state ── */
  gsap.set(world, { transformOrigin: '0 0', ...shot(union(PLACES.chat, PLACES.aisle)) });
  gsap.set('#gw-label', { opacity: 0, scale: 0.8 });
  gsap.set(qa('#gw-shelf .gw-bottle'), { opacity: 1, y: 0 });
  gsap.set('#gw-link', { attr: { 'stroke-dasharray': 1, 'stroke-dashoffset': 1 } });
  gsap.set(qa('#gw-threads path'), { attr: { 'stroke-dasharray': 1, 'stroke-dashoffset': 1 } });
  gsap.set('#gw-bar', { opacity: 0 });
  gsap.set('#gw-marker', { left: '97%' });
  gsap.set('#gs-real', { opacity: 0, y: 10 });
  gsap.set(qa('.gw-edit'), { backgroundSize: '0% 6px' });
  gsap.set(['#gw-key-twisted', '#gw-key-same'], { y: 0, boxShadow: '0 7px 0 0 #1C1C1C', backgroundColor: '#fff', color: '#1C1C1C' });
  gsap.set(people, { opacity: 0 });
  dots.forEach((c, i) => {
    const d = data.dots[i];
    const p = d.bot ? parentField(d.id) ?? layout.field[i] : layout.field[i];
    gsap.set(c, { attr: { cx: p.x, cy: p.y, r: 7 }, opacity: 0, strokeWidth: d.bot ? 2.4 : 0, stroke: '#1C1C1C', fill: d.bot ? '#fff' : '#1C1C1C' });
  });
  gsap.set(['.gw-phone', '#gw-counter', '#gw-shelf'], { opacity: 1 });
  gsap.set(qa('#gw-cells rect'), { opacity: 0, attr: { 'stroke-width': 3 }, stroke: '#DEDED9', fill: '#F6F6F3' });
  gsap.set(qa('#gw-groups .gw-glabel'), { opacity: 0, backgroundColor: '#fff', color: '#1C1C1C' });
  gsap.set(qa('#gw-threads path'), { opacity: 0.28 });
  gsap.set('#gw-spike', { opacity: 0 });
  gsap.set('#gw-voice', { opacity: 0, attr: { cx: layout.door.x, cy: layout.door.y, r: 18 } });
  gsap.set('#gw-lyon-voice', { opacity: 0 });
  gsap.set('.gw-stream-track', { y: 0 });
  gsap.set([...qa('.gw-sstamp'), '#gw-decoy .gw-snips', '#gw-weight'], { opacity: 0 });
  gsap.set('#gw-weight-fill', { scaleX: 1 });
  q('#gw-weight-num').textContent = '1';
  gsap.set(qa('.gw-cons'), { opacity: 0, y: 12 });
  gsap.set('#gw-twist-red', { scaleY: 0 });
  gsap.set('#gw-twist-label', { opacity: 0 });
  gsap.set(['#gw-split-left', '#gw-split-right', '#gw-out-label', '#gw-out-held', '#gw-out-twisted', '#gw-out-left', '#gw-out-right'], { opacity: 0 });
  gsap.set(qa('#gw-out-shelf .gw-bottle'), { opacity: 1, y: 0 });
  gsap.set('.gf-stage', { x: 0 });
  gsap.set(['#gw-cells', '#gw-dots', '#gw-groups', '#gw-slip', '#gw-threads'], { opacity: 1 });
  gsap.set('#gs-num', { opacity: 0, y: 20, scale: 1 });
  gsap.set(['.gf-veil', '.gf-end'], { opacity: 0 });
  numB.textContent = '0';
  numL.textContent = '';

  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.inOut', duration: 1 } });

  /* ── 1 · the ending (0–9) ── */
  const count = { v: 0 };
  tl.to(world, { ...shot(union(PLACES.chat, PLACES.aisle), 1.05), duration: 6.4, ease: 'none' }, 0)
    .to(count, {
      v: data.naiveThreshold,
      duration: 2.6,
      ease: 'power1.in',
      onUpdate: () => {
        q('#gw-count').textContent = String(Math.round(count.v));
      },
    }, 0.3)
    .to('#gw-label', { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(2.2)' }, 2.95)
    .to(qa('#gw-shelf .gw-bottle'), { opacity: 0, y: -14, duration: 0.4, stagger: { each: 0.1, from: 'random' }, ease: 'power2.in' }, 3.5)
    // rewind: everything runs back
    .to(qa('#gw-shelf .gw-bottle'), { opacity: 1, y: 0, duration: 0.3, stagger: { each: 0.04, from: 'end' }, ease: 'power2.out' }, 7.0)
    .to('#gw-label', { opacity: 0, scale: 0.8, duration: 0.3 }, 7.4)
    .to(count, {
      v: 0,
      duration: 1,
      ease: 'power2.in',
      onUpdate: () => {
        q('#gw-count').textContent = String(Math.round(count.v));
      },
    }, 7.4)
    .to(world, { ...shot(union(PLACES.chat, PLACES.aisle)), duration: 1.2, ease: 'power2.out' }, 7.4);

  /* ── 2 · the AI's doubt (9–20) ── */
  const chatToNotice: Box = { x: PLACES.chat.x, y: PLACES.chat.y - 60, w: PLACES.notice.x + PLACES.notice.w - PLACES.chat.x, h: 820 };
  tl.to(world, { ...shot(chatToNotice), duration: 2.4, ease: EASE_CAM }, 9)
    .to('#gw-link', { attr: { 'stroke-dashoffset': 0 }, duration: 2.4, ease: 'power2.inOut' }, 10.4)
    .set('#gw-link', { attr: { 'stroke-dasharray': '0.02 0.016' } }, 12.8)
    .to(world, { ...shot(PLACES.notice, 0.85), duration: 2, ease: EASE_CAM }, 13.4)
    .to('#gw-bar', { opacity: 1, duration: 0.6 }, 14.6)
    .to('#gw-marker', { left: `${((data.grayLow + data.grayHigh) / 2) * 100}%`, duration: 1.7, ease: 'power3.out' }, 15.2)
    .to('#gs-real', { opacity: 1, y: 0, duration: 0.5 }, 16.9)
    .to('#gs-real', { opacity: 0, y: 10, duration: 0.4 }, 19.4);

  /* ── 3 · a person sees it (20–28) ── */
  tl.to(world, { ...shot(PLACES.slip), duration: 2, ease: EASE_CAM }, 20);
  [0, 1, 2].forEach((pair, i) => {
    tl.to(qa(`.gw-edit[data-pair="${pair}"]`), { backgroundSize: '100% 6px', duration: 0.9, ease: 'power2.out' }, 22.2 + i * 1.2);
  });
  tl.to('#gw-key-twisted', { y: 6, boxShadow: '0 0px 0 0 #1C1C1C', backgroundColor: '#1C1C1C', color: '#fff', duration: 0.18, ease: 'power2.in' }, 26.2);

  /* ── 4 · the heist begins (28–36) ── */
  const keysBox: Box = { x: PLACES.slip.x - 40, y: PLACES.slip.y + 520, w: PLACES.slip.w + 80, h: 260 };
  tl.to(world, { ...shot(keysBox), duration: 1.4, ease: EASE_CAM }, 28)
    .to('#gw-key-twisted', { y: 0, boxShadow: '0 7px 0 0 #1C1C1C', backgroundColor: '#fff', color: '#1C1C1C', duration: 0.2 }, 28.8)
    .to('#gw-key-same', { backgroundColor: '#FFE58A', duration: 0.3 }, 29.2)
    .to(world, { ...shot(PLACES.field), duration: 2, ease: EASE_CAM }, 30)
    .to(people, { opacity: 1, duration: 0.8, stagger: { each: 0.002, from: 'random' } }, 30.6)
    .to(voucherDots, { stroke: '#FFE58A', strokeWidth: 7, duration: 0.3 }, 32)
    .to('#gs-num', { opacity: 1, y: 0, duration: 0.4 }, 32.5);
  const grown = { v: 0 };
  tl.to(grown, {
    v: botOrder.length,
    duration: 2.6,
    ease: 'power2.in',
    onUpdate: () => {
      numB.textContent = String(Math.round(grown.v));
      numL.textContent = 'fake accounts';
    },
  }, 32.6);
  directBots.forEach((c, i) => {
    const p = layout.field[idx.get(botOrder[i]) as number];
    tl.to(c, { opacity: 1, attr: { cx: p.x, cy: p.y }, duration: 0.7, ease: 'power2.out' }, 32.6 + i * 0.04);
  });
  laterBots.forEach((c, i) => {
    const p = layout.field[idx.get(botOrder[data.entryInvites + i]) as number];
    tl.to(c, { opacity: 1, attr: { cx: p.x, cy: p.y }, duration: 0.8, ease: 'power2.out' }, 33.3 + (i / laterBots.length) * 1.9);
  });

  /* the opening's props leave once the camera has moved on, so they never peek into later framings */
  tl.to(['.gw-phone', '#gw-counter', '#gw-shelf'], { opacity: 0, duration: 0.6 }, 20.4);

  /* ── 5 · look like everyone (36–50) ── */
  const groupPos = (i: number) => layout.group[i];
  const cellRects = qa<SVGRectElement>('#gw-cells rect');
  const labels = qa('#gw-groups .gw-glabel');
  tl.to(cellRects, { opacity: 1, duration: 0.8, stagger: 0.05 }, 36.2).to(labels, { opacity: 1, duration: 0.6, stagger: 0.06 }, 36.8);
  data.dots.forEach((d, i) => {
    if (d.bot) return;
    const p = groupPos(i);
    tl.to(dots[i], { attr: { cx: p.x, cy: p.y }, duration: 1.6, ease: 'power2.inOut' }, 36.2 + hash01(i) * 0.7);
  });
  data.dots.forEach((d, i) => {
    if (!d.bot) return;
    const p = groupPos(i);
    tl.to(dots[i], { attr: { cx: p.x, cy: p.y }, duration: 1.4, ease: 'power2.inOut' }, 38.6 + hash01(i) * 1.2);
  });
  tl.to(qa('#gw-threads path'), { attr: { 'stroke-dashoffset': 0 }, duration: 1.4, stagger: { each: 0.004, from: 'random' }, ease: 'power2.out' }, 43.2)
    .to('#gw-spike', { opacity: 1, duration: 0.4 }, 44.8)
    .fromTo('#gw-spike .spike', { attr: { y: SPIKE.y + SPIKE.h, height: 0 } }, { attr: { y: SPIKE.y + 20, height: SPIKE.h - 20 }, duration: 0.6, ease: 'power4.out', immediateRender: false }, 45.1);
  data.dots.forEach((d, i) => {
    if (!d.bot) return;
    tl.to(dots[i], { attr: { cx: layout.door.x, cy: layout.door.y }, duration: 1.2, ease: 'power3.in' }, 46.2 + hash01(i + 7) * 0.3);
  });
  const allBots = data.dots.map((d, i) => (d.bot ? dots[i] : null)).filter(Boolean) as SVGCircleElement[];
  tl.to(qa('#gw-threads path'), { opacity: 0, duration: 0.4 }, 47)
    .to(allBots, { opacity: 0, duration: 0.1 }, 47.7)
    .fromTo('#gw-voice', { opacity: 0, attr: { r: 8 } }, { opacity: 1, attr: { r: 22 }, duration: 0.3, ease: 'back.out(3)', immediateRender: false }, 47.7)
    .to('.gf-stage', { x: 7, duration: 0.05, yoyo: true, repeat: 5, ease: 'none' }, 47.7)
    .to('#gs-num', { scale: 0.6, opacity: 0, duration: 0.12 }, 47.7)
    .call(() => setNum(String(botOrder.length), 'fake accounts'), undefined, 47.84)
    .call(() => setNum('1', 'voice'), undefined, 47.85)
    .fromTo('#gs-num', { scale: 2.2, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'power4.in', immediateRender: false }, 47.86)
    .to('#gw-voice', { attr: { cx: layout.home.x, cy: layout.home.y }, duration: 0.8, ease: 'power2.inOut' }, 49.1)
    .to(`#gw-groups .gw-glabel[data-id="${homeId}"]`, { backgroundColor: '#1C1C1C', color: '#fff', duration: 0.3 }, 49.6);

  /* ── 6 · the decoy (50–58) ── */
  tl.to('#gs-num', { opacity: 0, y: 20, duration: 0.4 }, 50)
    .to(voucherDots, { stroke: '#1C1C1C', strokeWidth: 0, duration: 0.3 }, 50.2)
    .to(world, { ...shot(PLACES.stream), duration: 2, ease: EASE_CAM }, 50)
    .to('.gw-stream-track', { y: -330, duration: 3.4, ease: 'none' }, 50.4)
    .fromTo(qa('.gw-sstamp'), { opacity: 0, scale: 1.5 }, { opacity: 1, scale: 1, duration: 0.25, stagger: 0.32, ease: 'power4.in', immediateRender: false }, 50.9)
    .to('#gw-decoy .gw-snips', { opacity: 1, duration: 0.4 }, 53.4)
    .to('#gw-weight', { opacity: 1, duration: 0.4 }, 53.8)
    .to('#gw-weight-fill', { scaleX: data.penalty, duration: 1.6, ease: 'power3.in' }, 54.4);
  const weight = { v: 1 };
  tl.to(weight, {
    v: data.penalty,
    duration: 1.6,
    ease: 'power3.in',
    onUpdate: () => {
      q('#gw-weight-num').textContent = weight.v.toFixed(1);
    },
  }, 54.4);

  /* ── 7 · the real consensus (58–72) ── */
  const consCells = data.consensus.map((c) => layout.cells.find((cell) => cell.label === c.surveyLabel));
  const lyonCell = consCells[0];
  if (lyonCell) {
    const cellBox = (c: { x: number; y: number; w: number; h: number }) => ({ x: c.x - 40, y: c.y - 20, w: c.w + 80, h: c.h + 40 });
    const lyonPeople = data.dots
      .map((d, i) => (!d.bot && d.group === lyonCell.id ? i : -1))
      .filter((i) => i >= 0)
      .slice(0, data.lyonVoices);
    const centre = { x: lyonCell.x + lyonCell.w / 2, y: lyonCell.y + lyonCell.h / 2 + 34 };
    const litRect = (id: string) => root.querySelector(`#gw-cells rect[data-id="${id}"]`);
    tl.to(world, { ...shot(cellBox(lyonCell), 0.9), duration: 2, ease: EASE_CAM }, 58)
      .to(litRect(lyonCell.id), { attr: { 'stroke-width': 6 }, stroke: '#1C1C1C', fill: '#fff', duration: 0.4 }, 59.6);
    lyonPeople.forEach((i, k) => {
      tl.to(dots[i], { attr: { r: 11 }, fill: '#000091', duration: 0.25 }, 60 + k * 0.08)
        .to(dots[i], { attr: { cx: centre.x, cy: centre.y }, opacity: 0, duration: 0.6, ease: 'power3.in' }, 61.1 + k * 0.03);
    });
    tl.fromTo('#gw-lyon-voice', { opacity: 0, attr: { r: 8 } }, { opacity: 1, attr: { r: 24 }, duration: 0.35, ease: 'back.out(2.5)', immediateRender: false }, 61.8);
    const three = consCells.filter(Boolean) as typeof layout.cells;
    tl.to(world, { ...shot(union(...three.map(cellBox)), 0.85), duration: 1.8, ease: EASE_CAM }, 63.2);
    three.slice(1).forEach((c, k) => {
      tl.to(litRect(c.id), { attr: { 'stroke-width': 6 }, stroke: '#1C1C1C', fill: '#fff', duration: 0.4 }, 65.3 + k * 1);
    });
  }
  tl.to(world, { ...shot(PLACES.link), duration: 1.8, ease: EASE_CAM }, 67.2)
    .to(qa('.gw-cons'), { opacity: 1, y: 0, duration: 0.4, stagger: 0.25 }, 68.8)
    .to('#gw-twist-red', { scaleY: 1, duration: 0.8, ease: 'power2.inOut' }, 69.7)
    .fromTo('#gw-twist-label', { opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power4.in', immediateRender: false }, 70.4);

  /* ── 8 · two mornings (72–82) ── */
  const others = ['#gw-cells', '#gw-dots', '#gw-groups', '#gw-voice', '#gw-lyon-voice', '#gw-slip', '#gw-spike', '#gw-threads'];
  tl.to(others, { opacity: 0.15, duration: 1 }, 72.4)
    .to(world, { ...shot(PLACES.split), duration: 2.2, ease: EASE_CAM }, 72)
    // left: counting votes labels it official, then the shelves empty
    .to('#gw-split-left', { opacity: 1, duration: 0.6 }, 73.2)
    .fromTo('#gw-out-label', { opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power4.in', immediateRender: false }, 74)
    .to(qa('#gw-out-shelf .gw-bottle'), { opacity: 0, y: -10, duration: 0.3, stagger: { each: 0.07, from: 'random' }, ease: 'power2.in' }, 74.6)
    .to('#gw-out-left', { opacity: 1, duration: 0.5 }, 76.5)
    // right: Vigie guard holds it and shows the twist; the shelves stay full
    .to('#gw-split-right', { opacity: 1, duration: 0.6 }, 77)
    .fromTo('#gw-out-held', { opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power4.in', immediateRender: false }, 77.6)
    .fromTo('#gw-out-twisted', { opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power4.in', immediateRender: false }, 78.2)
    .to('#gw-out-right', { opacity: 1, duration: 0.5 }, 79);

  /* ── 9 · end board (82–90) ── */
  tl.to(world, { ...shot(PLACES.end, 0.9), duration: 3, ease: EASE_CAM }, 82)
    .to('.gf-veil', { opacity: 0.88, duration: 1.6 }, 82.6)
    .to('.gf-end', { opacity: 1, duration: 0.8 }, 83.6);

  tl.to({}, { duration: 0.001 }, FILM_UNITS - 0.001);
  return tl;

  function setNum(n: string, label: string) {
    numB.textContent = n;
    numL.textContent = label;
  }
}
