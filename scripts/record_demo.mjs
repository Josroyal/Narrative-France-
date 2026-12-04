// Records the pitch demo from the real app: one continuous WebM plus a JSON of beat markers.
// The deck plays beat k as the segment [start, end] of the video, so the speaker sets the pace.
//
// Run with the viewer dev server up (npm --prefix viewer run dev), from a folder where
// Playwright 1.47 is installed:
//   node scripts/record_demo.mjs http://localhost:5173
// Off macOS, set FFMPEG to an ffmpeg with libvpx; PW_CHANNEL=chrome uses the installed Chrome.
// Output: viewer/public/deck/assets/demo/demo.webm and demo.json
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.argv[2] || 'http://localhost:5173';
const ROOT = process.env.REPO_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'viewer/public/deck/assets/demo');
fs.mkdirSync(OUT, { recursive: true });
const FFMPEG = process.env.FFMPEG || path.join(os.homedir(), 'Library/Caches/ms-playwright/ffmpeg-1010/ffmpeg-mac');
const FPS = 30;
const TOURS = ['map-network', 'ai-case', 'ai-case-sheet', 'case', 'map-ai', 'map-ai-story', 'compare'];

/* ── the cursor everyone can follow: an arrow that pulses on click ── */
function cursorScript() {
  const install = () => {
    if (document.getElementById('__demo-cursor')) return;
    const c = document.createElement('div');
    c.id = '__demo-cursor';
    c.innerHTML = '<svg width="34" height="40" viewBox="0 0 17 20"><path d="M1 1 L1 16 L5 12.5 L8 19 L10.6 17.8 L7.7 11.5 L13 11.5 Z" fill="#1C1C1C" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/></svg><i></i>';
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', width: '34px', height: '40px', zIndex: '2147483647', pointerEvents: 'none', transform: 'translate(960px,600px)' });
    const ring = c.querySelector('i');
    Object.assign(ring.style, { position: 'absolute', left: '-22px', top: '-22px', width: '44px', height: '44px', borderRadius: '50%', border: '3px solid #000091', opacity: '0', transform: 'scale(.3)' });
    document.documentElement.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.transform = `translate(${e.clientX - 2}px,${e.clientY - 2}px)`; }, true);
    addEventListener('mousedown', () => {
      ring.animate([{ opacity: 0.9, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(1.4)' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
}

/* ── frames from the screencast, written at a steady FPS into ffmpeg ── */
async function startCapture(page, file) {
  // frames are only stored while recording (no encoding to slow the page down), then encoded once at the end
  const raw = file + '.raw.mkv';
  const ff = spawn(FFMPEG, ['-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', 'pipe:0', '-c:v', 'copy', raw], { stdio: ['pipe', 'ignore', 'inherit'] });
  const cdp = await page.context().newCDPSession(page);
  let last = null, lastT = null, written = 0;
  const t0 = Date.now();
  const write = (buf, n) => { for (let i = 0; i < n; i++) ff.stdin.write(buf); written += n; };
  cdp.on('Page.screencastFrame', async (f) => {
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    const buf = Buffer.from(f.data, 'base64');
    const now = (Date.now() - t0) / 1000;
    if (last) write(last, Math.max(0, Math.round(now * FPS) - written));
    last = buf; lastT = now;
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  return {
    now: () => (Date.now() - t0) / 1000,
    async stop() {
      await cdp.send('Page.stopScreencast').catch(() => {});
      const end = (Date.now() - t0) / 1000;
      if (last) write(last, Math.max(1, Math.round(end * FPS) - written));
      ff.stdin.end();
      await new Promise((r) => ff.on('close', r));
      const enc = spawn(FFMPEG, ['-y', '-i', raw,
        '-c:v', 'libvpx', '-b:v', '9M', '-maxrate', '14M', '-bufsize', '14M', '-crf', '5', '-qmin', '0', '-qmax', '24',
        '-deadline', 'good', '-cpu-used', '2', '-auto-alt-ref', '0', '-pix_fmt', 'yuv420p', file], { stdio: ['ignore', 'ignore', 'inherit'] });
      await new Promise((r) => enc.on('close', r));
      fs.rmSync(raw, { force: true });
      return end;
    },
  };
}

/* ── human pace ── */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let mouse = { x: 960, y: 600 };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
async function glide(page, x, y, ms = 750) {
  const from = { ...mouse };
  // paced by the clock, so slow timers or a busy page don't stretch the move
  const t0 = Date.now();
  for (let done = false; !done; ) {
    const p = Math.min(1, (Date.now() - t0) / ms);
    done = p >= 1;
    const k = ease(p);
    // a slight arc, the way a hand moves
    const arc = Math.sin(Math.PI * k) * Math.min(60, Math.hypot(x - from.x, y - from.y) * 0.08);
    await page.mouse.move(from.x + (x - from.x) * k, from.y + (y - from.y) * k - arc);
    if (!done) await sleep(16);
  }
  mouse = { x, y };
}
async function center(loc) {
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const b = await loc.boundingBox();
  if (!b) throw new Error('no box for ' + loc);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function point(page, loc, ms) { const c = await center(loc); await glide(page, c.x, c.y, ms); return c; }
async function click(page, loc, { ms = 750, before = 260, after = 300 } = {}) {
  await point(page, loc, ms);
  await sleep(before);
  await page.mouse.down(); await sleep(90); await page.mouse.up();
  await sleep(after);
}
async function type(page, text, perKey = 120) { for (const ch of text) { await page.keyboard.type(ch); await sleep(perKey + Math.random() * 50); } }

/* ── the demo ── */
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await ctx.addInitScript((tours) => { for (const t of tours) localStorage.setItem('tour-seen:' + t, '1'); localStorage.setItem('lang', 'en'); }, TOURS);
await ctx.addInitScript(cursorScript);
const page = await ctx.newPage();
await page.goto(BASE + '/?view=observatory&lens=network');
await page.getByRole('combobox', { name: 'Search the stories' }).waitFor();
await sleep(1500);

const cap = await startCapture(page, path.join(OUT, 'demo.webm'));
const beats = [];
let beatStart = 0;
const mark = (id, label) => { const t = cap.now(); beats.push({ id, label, start: +beatStart.toFixed(2), end: +t.toFixed(2) }); beatStart = t; };
// zooms: the deck eases the video into a box at `start` and back out at `end` (video seconds, page pixels)
const zooms = [];
let openZoom = null;
async function zoom(target, s = 1.4) {
  const b = typeof target.boundingBox === 'function' ? await target.boundingBox() : target;
  if (!b) return;
  openZoom = { start: +cap.now().toFixed(2), x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), s };
}
function unzoom() { if (openZoom) { zooms.push({ ...openZoom, end: +cap.now().toFixed(2) }); openZoom = null; } }
await page.mouse.move(mouse.x, mouse.y);
await sleep(1200);

// 1 · Search "jensen" and open the story; the beat ends once the story has loaded
const search = page.getByRole('combobox', { name: 'Search the stories' });
await zoom(search, 1.6);
await click(page, search, { ms: 900 });
await type(page, 'jensen', 150);
await sleep(700);
const result = page.getByText('Jensen Huang: fake Trump tweet on the affair').first();
await point(page, result, 600);
await sleep(500);
unzoom();
await click(page, result, { ms: 200, before: 120 });
await page.getByRole('heading', { name: /Jensen Huang: fake Trump tweet/ }).first().waitFor().catch(() => {});
await sleep(3200);
mark('search', 'I search “Jensen”');

// 2 · What Narro found: the links draw themselves; point at a colour and a percentage
await sleep(5200);
const exag = page.getByRole('button', { name: /75%.*Exaggeration/ }).first();
await zoom({ x: 680, y: 380, width: 1000, height: 300 }, 1.35);
await point(page, exag, 1000).catch(() => {});
await sleep(1500);
const unsure = page.getByRole('button', { name: /78%/ }).first();
await point(page, unsure, 800).catch(() => {});
await sleep(1300);
unzoom();
await sleep(500);
mark('found', 'What Narro found');

// 3 · The verified link, then the Verified route plays
const verified = page.getByRole('button', { name: /87% Verified by readers/ });
await click(page, verified, { ms: 1000 });
await sleep(1800);
const vhead = page.getByRole('heading', { name: /Verified by 128 readers/ });
await zoom(vhead, 1.7);
await point(page, vhead, 700).catch(() => {});
await sleep(1800);
unzoom();
await sleep(400);
await click(page, page.getByRole('button', { name: /See the Verified route/ }), { ms: 800 });
await glide(page, 1500, 900, 900);
await sleep(14500);
mark('route', 'The Verified route');

// 4 · Another story: its route isn't made yet
const nvidia = page.locator('.obs-topic, button').filter({ hasText: 'Nvidia: fake OpenAI-style staff revolt letter' }).first();
await click(page, nvidia, { ms: 1000 });
await sleep(5000);
await click(page, page.getByRole('tab', { name: 'Verified route' }), { ms: 900 });
await sleep(1400);
const pend = page.getByRole('heading', { name: /hasn’t been made yet/ });
await zoom(pend, 1.6);
await point(page, pend, 700).catch(() => {});
await sleep(2200);
mark('pending', '“Not made yet”');

// 5 · Help make it: the vote
unzoom();
await sleep(500);
await click(page, page.getByRole('button', { name: /Help make it/ }), { ms: 800 });
await sleep(2000);
await click(page, page.getByRole('button', { name: /Open this link/ }), { ms: 800 });
await sleep(2000);
await glide(page, 840, 650, 900);   // post 1
await sleep(1000);
await glide(page, 1370, 600, 800);  // post 2
await sleep(1000);
await click(page, page.getByRole('button', { name: /Play the game/ }), { ms: 900 });
await sleep(1200);
const options = page.locator('.lv-options').first();
await zoom(options, 1.35);
const option = page.locator('.lv-options label, .lv-options button').filter({ hasText: 'Exaggeration' }).first();
await click(page, option, { ms: 900 });
await sleep(800);
const comment = page.locator('.lv-comment textarea');
if (await comment.count()) {
  await click(page, comment, { ms: 700 });
  await type(page, 'Turns an official CEO change into a staff revolt.', 50);
  await sleep(500);
}
unzoom();
await click(page, page.locator('.lv-submit'), { ms: 800 });
await sleep(2400);
mark('vote', 'Help make it');

// 6 · Every topic: open Politics, then Tech, from their centre
await page.keyboard.press('Escape');
await sleep(700);
await glide(page, 1878, 90, 900);
await sleep(200);
await page.mouse.down(); await sleep(90); await page.mouse.up();
await page.locator('.acm-cat[data-cat="politics"]').waitFor().catch(() => {});
await sleep(1800);
const catCentre = async (id) => page.$eval(`.acm-cat[data-cat="${id}"]`, (g) => { const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
let c = await catCentre('politics');
await glide(page, c.x, c.y, 800); await sleep(250);
await page.mouse.down(); await sleep(90); await page.mouse.up();
await sleep(2600);
c = await catCentre('tech');
await glide(page, c.x, c.y, 800); await sleep(250);
await page.mouse.down(); await sleep(90); await page.mouse.up();
await sleep(2800);
mark('map', 'Every topic');

unzoom();
const total = await cap.stop();
fs.writeFileSync(path.join(OUT, 'demo.json'), JSON.stringify({ duration: +total.toFixed(2), beats, zooms }, null, 2));
console.log(JSON.stringify({ duration: total, beats, zooms }, null, 2));
await browser.close();
