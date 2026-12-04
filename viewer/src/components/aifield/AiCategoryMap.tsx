import gsap from 'gsap';
import { memo, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';
import { useLang, usePostTranslator, useT, useTitleTranslator } from '../../i18n/i18n';
import { assetUrl } from '../../assetUrl';
import { CATEGORIES, categoryOfCase } from '../observatory/categories';
import { boxOf, layoutCategoryMap, PIN, type Box, type MapCategory, type MapState, type MapTargets } from '../../aifield/categoryMapLayout';
import type { AiAtlasData, AiFocus, AiSignalItem } from '../../aifield/types';
import './categoryMap.css';

/**
 * The AI lens's map, by category. Each category is a bubble with its stories floating around it.
 * Opening one turns it into an outlined area where its stories sit by what Vigie reads in them;
 * opening a story splits its posts into the AI's groups and draws the links Vigie proposed.
 * React renders the scene once; the engine below moves it (GSAP) and owns the camera.
 */

export interface AiCategoryMapProps {
  atlas: AiAtlasData;
  /** the story to open: the focused story, or the story of the focused link or test post */
  activeCaseId: string | null;
  focus: AiFocus;
  visibleIds: Set<string>;
  spotlightSignalIds: Set<string> | null;
  leftInset: number;
  topInset: number;
  bottomInset: number;
  fitNonce: number;
  resetNonce: number;
  onSelectFocus: (f: AiFocus) => void;
  onHoverFocus: (f: AiFocus) => void;
}

/* ── the model the map draws ─────────────────────────────────────── */

interface StoryInfo {
  id: string;
  cat: string;
  num: string;
  title: string;
  image: string | null;
  subs: { id: string; title: string; size: number }[];
  signals: AiSignalItem[];
}
interface CatInfo extends MapCategory {
  name: string;
  Icon: ComponentType<LucideProps>;
}
interface MapModel {
  cats: CatInfo[];
  stories: Map<string, StoryInfo>;
  bridges: { a: string; b: string; sim: number }[];
}

const RANK: Record<string, number> = { TWISTED_IT: 0, CALLS_IT_OUT: 1, SAME_STORY: 2, UNLABELED: 3, UNRELATED: 4 };

function buildModel(atlas: AiAtlasData): MapModel {
  const postsBy = new Map<string, AiAtlasData['posts']>();
  for (const p of atlas.posts) (postsBy.get(p.caseId) ?? postsBy.set(p.caseId, []).get(p.caseId)!).push(p);
  const postCase = new Map(atlas.posts.map((p) => [p.id, p.caseId]));
  const stories = new Map<string, StoryInfo>();
  const cats: CatInfo[] = CATEGORIES.map((c) => {
    const cases = atlas.cases.filter((k) => categoryOfCase(k.id) === c.id);
    return {
      id: c.id,
      name: c.name,
      Icon: c.Icon,
      live: c.live && cases.length > 0,
      stories: cases.map((k) => {
        const posts = postsBy.get(k.id) ?? [];
        const subIds = new Set(posts.map((p) => p.subclusterId));
        const subs = k.subclusters.filter((u) => subIds.has(u.id));
        stories.set(k.id, {
          id: k.id,
          cat: c.id,
          num: k.num.replace(/^0+/, ''),
          title: k.title,
          image: k.image,
          subs: subs.map((u) => ({ id: u.id, title: u.title, size: u.size })),
          // a link is drawn between two posts of the same story; held-back links stay off the map
          signals: atlas.signals.filter(
            (s) => s.caseId === k.id && s.triageBand !== 'PRUNED' && postCase.get(s.sourceId) === k.id && postCase.get(s.targetId) === k.id
          ),
        });
        return {
          id: k.id,
          postCount: posts.length,
          mapX: k.mapX ?? 0,
          mapY: k.mapY ?? 0,
          subs: subs.map((u) => ({ id: u.id, size: posts.filter((p) => p.subclusterId === u.id).length, mx: u.mx ?? 0, my: u.my ?? 0 })),
          posts: posts.map((p) => ({ id: p.id, sub: p.subclusterId, mx: p.mx ?? 0, my: p.my ?? 0, gx: p.gx ?? 0, gy: p.gy ?? 0 })),
        };
      }),
    };
  });
  const bridges = (atlas.storyBridges ?? []).filter((b) => stories.has(b.a) && stories.has(b.b) && stories.get(b.a)!.cat === stories.get(b.b)!.cat);
  return { cats, stories, bridges };
}

/* ── the scene: rendered once per atlas and language ─────────────── */

interface SceneStrings {
  name: (id: string) => string;
  stories: (n: number) => string;
  posts: (n: number) => string;
  collecting: string;
  open: (name: string, n: number) => string;
  close: (name: string) => string;
}

const Scene = memo(function Scene({ model, str }: { model: MapModel; str: SceneStrings }) {
  return (
    <g className="acm-world">
      {model.cats.map((c) => {
        const name = str.name(c.id);
        const n = c.stories.length;
        const postTotal = c.stories.reduce((a, s) => a + s.postCount, 0);
        const sub = `${str.stories(n)} · ${str.posts(postTotal)}`;
        const w = 66 + name.length * 9.5 + sub.length * 6.6 + 44;
        return (
          <g
            key={c.id}
            className={`acm-cat ${c.live ? 'live' : 'sample'}`}
            data-cat={c.id}
            tabIndex={c.live ? 0 : undefined}
            role={c.live ? 'button' : undefined}
            aria-label={c.live ? str.open(name, n) : `${name}: ${str.collecting}`}
          >
            <circle className="acm-encl" r={0} />
            <g className="acm-face">
              <g className="acm-s">
                <g transform={`translate(${c.live ? -13 : -10},${c.live ? -43 : -28})`} className="acm-icon">
                  <c.Icon size={c.live ? 26 : 20} strokeWidth={2} />
                </g>
                <text className="acm-name" y={c.live ? 8 : 6}>{name}</text>
                <text className="acm-sub" y={c.live ? 28 : 22}>{c.live ? str.stories(n) : str.collecting}</text>
              </g>
            </g>
            {c.live && (
              <>
                <g className="acm-bridges">
                  {model.bridges
                    .filter((b) => model.stories.get(b.a)!.cat === c.id)
                    .map((b) => (
                      <line key={`${b.a}-${b.b}`} className="acm-bridge" data-a={b.a} data-b={b.b} strokeWidth={(1.2 + (b.sim - 0.25) * 9).toFixed(1)} />
                    ))}
                </g>
                <g className="acm-stories">
                  {c.stories.map((st) => {
                    const info = model.stories.get(st.id)!;
                    return (
                      <g key={st.id} className="acm-story" data-story={st.id}>
                        <circle className="acm-body" r={0} />
                        <g className="acm-subs">
                          {info.subs.map((u) => <circle key={u.id} className="acm-sub-c" data-sub={u.id} />)}
                        </g>
                        <g className="acm-links">
                          {info.signals.map((s) => <line key={s.id} className="acm-link" data-sig={s.id} />)}
                        </g>
                        <g className="acm-dots">
                          {st.posts.map((p) => <circle key={p.id} className="acm-dot" data-post={p.id} />)}
                        </g>
                        <g className="acm-marks">
                          {info.signals
                            .filter((s) => s.relation === 'TWISTED_IT' || s.relation === 'CALLS_IT_OUT')
                            .map((s) =>
                              s.relation === 'TWISTED_IT' ? (
                                <rect key={s.id} className="acm-mk cut" data-mark={s.id} />
                              ) : (
                                <circle key={s.id} className="acm-mk note" data-mark={s.id} />
                              )
                            )}
                        </g>
                        <g className="acm-sublabels">
                          {info.subs.map((u) => (
                            <g key={u.id} className="acm-sub-l" data-sublbl={u.id}>
                              <g className="acm-s">
                                <text />
                              </g>
                            </g>
                          ))}
                        </g>
                        <g className="acm-pin" data-pin={st.id}>
                          <g className="acm-s">
                            {info.image ? (
                              <image
                                href={assetUrl(info.image)}
                                x={-PIN}
                                y={-PIN}
                                width={PIN * 2}
                                height={PIN * 2}
                                clipPath="url(#acm-round)"
                                preserveAspectRatio="xMidYMid slice"
                              />
                            ) : (
                              <circle className="acm-noimg" r={PIN} />
                            )}
                            <circle className="acm-ring" r={PIN} />
                          </g>
                        </g>
                        <g className="acm-lbl">
                          <g className="acm-s">
                            <text className="acm-title" y={-PIN - 9} />
                          </g>
                        </g>
                      </g>
                    );
                  })}
                </g>
                <g className="acm-sign">
                  <g className="acm-s">
                    <rect className="acm-plate" x={-w / 2} y={-17} width={w} height={34} rx={6} />
                    <g transform={`translate(${-w / 2 + 13},-9)`} className="acm-sign-icon">
                      <c.Icon size={18} strokeWidth={2} />
                    </g>
                    <text className="acm-sign-name" x={-w / 2 + 40} y={6.5}>{name}</text>
                    <text className="acm-sign-sub" x={-w / 2 + 48 + name.length * 9.5} y={5}>{sub}</text>
                    <g className="acm-x" tabIndex={0} role="button" aria-label={str.close(name)} transform={`translate(${w / 2 - 20},0)`}>
                      <rect x={-12} y={-12} width={24} height={24} rx={4} />
                      <path d="M-4.5 -4.5 L4.5 4.5 M4.5 -4.5 L-4.5 4.5" />
                    </g>
                  </g>
                </g>
              </>
            )}
          </g>
        );
      })}
    </g>
  );
});

/* ── the engine: layout targets, tweens, camera, input ───────────── */

interface Callbacks {
  openCat: (id: string) => void;
  closeCat: (id: string) => void;
  select: (f: AiFocus) => void;
  hover: (f: AiFocus) => void;
  title: (raw: string) => string;
  subTitle: (raw: string) => string;
  tipStory: (st: StoryInfo, catOpen: boolean, storyOpen: boolean) => string;
  tipCat: (c: CatInfo) => string;
  tipPost: (postId: string, sig: AiSignalItem | null) => string;
}

type Num = { [k: string]: number };
interface CatObj extends Num { x: number; y: number; R: number; t: number; fo: number }
interface StoryObj extends Num { x: number; y: number; r: number; bo: number; lo: number; so: number; fx: number; fy: number }
interface SubObj extends Num { x: number; y: number; r: number; o: number }
interface DotObj extends Num { x: number; y: number; o: number }

const f1 = (n: number) => n.toFixed(1);
const truncate = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, Math.max(4, max - 1)).trimEnd()}…`);

class MapEngine {
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private cats: (CatObj & { info: CatInfo; g: SVGGElement; encl: SVGCircleElement; face: SVGGElement; sign: SVGGElement | null; bridgeG: SVGGElement | null; bridges: { a: string; b: string; line: SVGLineElement }[] })[] = [];
  private stories = new Map<string, StoryObj & {
    info: StoryInfo; cat: CatObj & { info: CatInfo }; g: SVGGElement; body: SVGCircleElement; pin: SVGGElement; lbl: SVGGElement; title: SVGTextElement;
    layers: SVGGElement[]; subs: (SubObj & { id: string; title: string; size: number; c: SVGCircleElement; l: SVGGElement; t: SVGTextElement })[];
    links: { s: AiSignalItem; line: SVGLineElement }[]; marks: { s: AiSignalItem; m: SVGElement }[]; posts: string[];
  }>();
  private dots = new Map<string, DotObj & { c: SVGCircleElement; story: string }>();
  private cam = { x: -600, y: -400, w: 1200, h: 800 };
  private inv = 1;
  private state: MapState = { open: [], story: null };
  private focusSignal: string | null = null;
  private insets = { l: 0, t: 0, b: 0 };
  private busyUntil = 0;
  private floats = new Map<string, gsap.core.Tween[]>();
  private hot: string | null = null;
  private hotLinks: SVGLineElement[] = [];
  private hoverKey = '';
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean; id: number } | null = null;
  private wheelTimer = 0;
  private visible: Set<string> = new Set();
  private ro: ResizeObserver;
  private tick = () => this.onTick();
  private off: (() => void)[] = [];

  constructor(
    private svg: SVGSVGElement,
    private tip: HTMLDivElement,
    private model: MapModel,
    private cb: { current: Callbacks }
  ) {
    for (const info of model.cats) {
      const g = svg.querySelector<SVGGElement>(`.acm-cat[data-cat="${info.id}"]`)!;
      const c = Object.assign({ x: 0, y: 0, R: 0, t: 0, fo: 1 } as CatObj, {
        info,
        g,
        encl: g.querySelector<SVGCircleElement>('.acm-encl')!,
        face: g.querySelector<SVGGElement>('.acm-face')!,
        sign: g.querySelector<SVGGElement>('.acm-sign'),
        bridgeG: g.querySelector<SVGGElement>('.acm-bridges'),
        bridges: [...g.querySelectorAll<SVGLineElement>('.acm-bridge')].map((line) => ({ a: line.dataset.a!, b: line.dataset.b!, line })),
      });
      this.cats.push(c);
      for (const st of info.stories) {
        const sg = g.querySelector<SVGGElement>(`.acm-story[data-story="${st.id}"]`)!;
        const sInfo = model.stories.get(st.id)!;
        const sigById = new Map(sInfo.signals.map((s) => [s.id, s]));
        this.stories.set(st.id, Object.assign({ x: 0, y: 0, r: 0, bo: 0, lo: 0, so: 0, fx: 0, fy: 0 } as StoryObj, {
          info: sInfo,
          cat: c,
          g: sg,
          body: sg.querySelector<SVGCircleElement>('.acm-body')!,
          pin: sg.querySelector<SVGGElement>('.acm-pin')!,
          lbl: sg.querySelector<SVGGElement>('.acm-lbl')!,
          title: sg.querySelector<SVGTextElement>('.acm-title')!,
          layers: ['.acm-subs', '.acm-links', '.acm-marks', '.acm-sublabels'].map((q) => sg.querySelector<SVGGElement>(q)!),
          subs: sInfo.subs.map((u) => {
            const l = sg.querySelector<SVGGElement>(`[data-sublbl="${u.id}"]`)!;
            return Object.assign({ x: 0, y: 0, r: 0, o: 0 } as SubObj, { ...u, c: sg.querySelector<SVGCircleElement>(`[data-sub="${u.id}"]`)!, l, t: l.querySelector('text')! });
          }),
          links: [...sg.querySelectorAll<SVGLineElement>('.acm-link')].map((line) => ({ s: sigById.get(line.dataset.sig!)!, line })),
          marks: [...sg.querySelectorAll<SVGElement>('.acm-mk')].map((m) => ({ s: sigById.get(m.dataset.mark!)!, m })),
          posts: st.posts.map((p) => p.id),
        }));
        for (const p of st.posts) {
          this.dots.set(p.id, Object.assign({ x: 0, y: 0, o: 0 } as DotObj, { c: sg.querySelector<SVGCircleElement>(`[data-post="${CSS.escape(p.id)}"]`)!, story: st.id }));
        }
      }
    }
    gsap.ticker.add(this.tick);
    this.ro = new ResizeObserver(() => this.apply({ instant: true }));
    this.ro.observe(svg);
    this.listen();
  }

  destroy() {
    gsap.ticker.remove(this.tick);
    this.ro.disconnect();
    this.off.forEach((f) => f());
    for (const t of this.floats.values()) t.forEach((x) => x.kill());
    gsap.killTweensOf([this.cam, ...this.cats, ...this.stories.values(), ...this.dots.values(), ...[...this.stories.values()].flatMap((o) => o.subs)]);
  }

  setState(state: MapState, focusSignal: string | null) {
    const same = state.story === this.state.story && state.open.join() === this.state.open.join();
    this.state = state;
    const prevSignal = this.focusSignal;
    this.focusSignal = focusSignal;
    this.markFocusSignal(prevSignal);
    if (!same) this.apply();
  }

  setInsets(l: number, t: number, b: number) {
    if (l === this.insets.l && t === this.insets.t && b === this.insets.b) return;
    this.insets = { l, t, b };
    this.apply();
  }

  setVisible(ids: Set<string>) {
    this.visible = ids;
    for (const o of this.stories.values()) {
      for (const { s, line } of o.links) line.style.display = ids.has(s.id) ? '' : 'none';
      for (const { s, m } of o.marks) m.style.display = ids.has(s.id) ? '' : 'none';
    }
  }

  setSpotlight(ids: Set<string> | null) {
    for (const o of this.stories.values()) {
      const lit = !!ids && o.info.signals.some((s) => ids.has(s.id));
      o.g.classList.toggle('lit', lit);
      o.g.classList.toggle('dim', !!ids && !lit);
      for (const { s, line } of o.links) line.classList.toggle('lit', !!ids && ids.has(s.id));
    }
  }

  fitAll() {
    this.apply({ cameraOnly: true, wholeMap: true });
  }

  relabel() {
    this.fitLabels();
  }

  /* layout → tweens; everything starts from where it is on screen, so any change can interrupt another */
  apply({ instant = false, cameraOnly = false, wholeMap = false } = {}) {
    const W = this.svg.clientWidth || 1;
    const H = this.svg.clientHeight || 1;
    const aspect = Math.min(4, Math.max(0.25, (W - this.insets.l) / Math.max(1, H - this.insets.t - this.insets.b)));
    // pins and titles keep their screen size, so the room they need depends on the zoom the layout ends at
    const settle = (state: MapState, portrait: boolean) => {
      let s = 1;
      let T = layoutCategoryMap(this.model.cats, state, s, aspect, portrait);
      for (let k = 0; k < 3; k++) {
        s = Math.max(0.6, this.fitBox(boxOf(T, this.model.cats, null)).w / W);
        T = layoutCategoryMap(this.model.cats, state, s, aspect, portrait);
      }
      return { s, T };
    };
    // the map's orientation is whichever shows the closed map larger on this screen; it then stays put
    const closed = { open: [], story: null };
    const portrait = settle(closed, true).s < settle(closed, false).s;
    const { T } = settle(this.state, portrait);
    const MOVE = instant || this.reduced ? 0 : 0.56;
    const FADE = this.reduced ? 0.2 : 0;
    const ease = 'power3.inOut';
    this.busyUntil = performance.now() + (MOVE + 0.5) * 1000;
    if (!cameraOnly) this.tweenTo(T, MOVE, FADE, ease);
    const story = !wholeMap && this.state.story ? { id: this.state.story, cat: this.stories.get(this.state.story)!.cat.info.id } : null;
    const target = this.fitBox(boxOf(T, this.model.cats, story));
    gsap.killTweensOf(this.cam);
    gsap.to(this.cam, {
      ...target,
      duration: MOVE ? MOVE + 0.08 : 0,
      ease,
      onUpdate: () => this.applyCam(),
      onComplete: () => {
        this.applyCam();
        this.fitLabels();
      },
    });
    window.setTimeout(() => this.fitLabels(), MOVE * 500);
  }

  private tweenTo(T: MapTargets, MOVE: number, FADE: number, ease: string) {
    for (const c of this.cats) {
      const t = T.cats.get(c.info.id)!;
      c.g.classList.toggle('open', t.t === 1);
      gsap.killTweensOf(c);
      gsap.to(c, { x: t.x, y: t.y, R: t.R, duration: MOVE, ease });
      // the closed face leaves at once; the sign and the bridges arrive as the bubble settles
      gsap.to(c, { fo: 1 - t.t, duration: FADE || (t.t ? 0.14 : 0.3), ease: 'power1.out', delay: t.t || !MOVE ? 0 : MOVE * 0.5 });
      gsap.to(c, { t: t.t, duration: FADE || MOVE * 0.6, ease: 'power1.out', delay: t.t && MOVE ? MOVE * 0.35 : 0 });
    }
    for (const [id, o] of this.stories) {
      const st = T.stories.get(id)!;
      const catOpen = T.cats.get(o.cat.info.id)!.t === 1;
      const isOpen = st.so === 1;
      o.g.classList.toggle('open', isOpen);
      if (isOpen) o.g.parentNode!.appendChild(o.g); // the opened story draws on top of its neighbours
      o.g.setAttribute('tabindex', catOpen ? '0' : '-1');
      o.g.setAttribute('role', 'button');
      o.g.setAttribute('aria-label', o.info.title);
      this.setFloat(id, o, !catOpen);
      gsap.killTweensOf(o, 'x,y,r,bo,lo,so');
      // the story travels from its orbit to its place, a beat behind its bubble
      gsap.to(o, { x: st.x, y: st.y, r: st.r, duration: MOVE, ease, delay: MOVE ? 0.04 : 0 });
      gsap.to(o, { bo: st.bo, lo: st.lo, duration: FADE || MOVE * 0.55, ease: 'power1.out', delay: st.bo && MOVE ? MOVE * 0.3 : 0 });
      gsap.to(o, { so: st.so, duration: FADE || 0.28, ease: 'power1.out', delay: st.so && MOVE ? MOVE * 0.7 : 0 });
      for (const u of o.subs) {
        gsap.killTweensOf(u);
        gsap.to(u, { ...T.subs.get(u.id)!, duration: MOVE, ease });
      }
      // the posts follow their story, then sort themselves into the AI's groups
      for (const pid of o.posts) {
        const d = this.dots.get(pid)!;
        const pt = T.posts.get(pid)!;
        gsap.killTweensOf(d);
        gsap.to(d, { x: pt.x, y: pt.y, duration: MOVE, ease, delay: MOVE ? 0.06 : 0 });
        gsap.to(d, { o: pt.o, duration: FADE || 0.26, ease: 'power1.out', delay: pt.o && MOVE ? MOVE * 0.45 : 0 });
      }
    }
  }

  private setFloat(id: string, o: StoryObj, on: boolean) {
    this.floats.get(id)?.forEach((t) => t.kill());
    this.floats.delete(id);
    if (!on || this.reduced) {
      gsap.to(o, { fx: 0, fy: 0, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
      return;
    }
    const seed = id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const d = 4.5 + (seed % 7) * 0.45;
    this.floats.set(id, [
      gsap.to(o, { fx: 4 + (seed % 3), duration: d, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: (seed % 5) * 0.3 }),
      gsap.to(o, { fy: -(5 + (seed % 4)), duration: d * 1.27, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: (seed % 3) * 0.4 }),
    ]);
  }

  private onTick() {
    if (performance.now() < this.busyUntil) return this.draw();
    // at rest only the stories floating around closed bubbles move
    for (const o of this.stories.values()) if (o.cat.t < 0.02) o.g.setAttribute('transform', `translate(${f1(o.x + o.fx)},${f1(o.y + o.fy)})`);
  }

  private draw() {
    for (const c of this.cats) {
      c.g.setAttribute('transform', `translate(${f1(c.x)},${f1(c.y)})`);
      c.encl.setAttribute('r', f1(Math.max(0, c.R)));
      c.face.style.opacity = c.fo.toFixed(3);
      c.face.style.visibility = c.fo < 0.02 ? 'hidden' : '';
      if (!c.sign || !c.bridgeG) continue;
      c.sign.setAttribute('transform', `translate(0,${f1(-c.R)})`);
      c.sign.style.opacity = c.t.toFixed(3);
      c.sign.style.visibility = c.t < 0.02 ? 'hidden' : '';
      c.bridgeG.style.opacity = c.t.toFixed(3);
      if (c.t > 0.01)
        for (const b of c.bridges) {
          const A = this.stories.get(b.a)!;
          const B = this.stories.get(b.b)!;
          b.line.setAttribute('x1', f1(A.x));
          b.line.setAttribute('y1', f1(A.y));
          b.line.setAttribute('x2', f1(B.x));
          b.line.setAttribute('y2', f1(B.y));
        }
    }
    for (const o of this.stories.values()) {
      o.g.setAttribute('transform', `translate(${f1(o.x + o.fx)},${f1(o.y + o.fy)})`);
      o.body.setAttribute('r', f1(Math.max(0, o.r)));
      o.body.style.opacity = o.bo.toFixed(3);
      o.pin.setAttribute('transform', `translate(0,${f1(-o.r)})`);
      o.lbl.setAttribute('transform', `translate(0,${f1(-o.r)})`);
      o.lbl.style.opacity = o.lo.toFixed(3);
      o.lbl.style.visibility = o.lo < 0.02 ? 'hidden' : '';
      for (const pid of o.posts) {
        const d = this.dots.get(pid)!;
        d.c.style.opacity = d.o.toFixed(3);
        if (o.bo < 0.01) continue;
        d.c.setAttribute('cx', f1(d.x));
        d.c.setAttribute('cy', f1(d.y));
      }
      for (const g of o.layers) {
        g.style.opacity = o.so.toFixed(3);
        g.style.visibility = o.so < 0.02 ? 'hidden' : '';
      }
      if (o.so < 0.02) continue;
      for (const u of o.subs) {
        u.c.setAttribute('cx', f1(u.x));
        u.c.setAttribute('cy', f1(u.y));
        u.c.setAttribute('r', f1(Math.max(0, u.r)));
        u.l.setAttribute('transform', `translate(${f1(u.x)},${f1(u.y - u.r - 8)})`);
        u.l.style.opacity = u.o.toFixed(3);
      }
      for (const { s, line } of o.links) {
        const a = this.dots.get(s.sourceId)!;
        const b = this.dots.get(s.targetId)!;
        line.setAttribute('x1', f1(a.x));
        line.setAttribute('y1', f1(a.y));
        line.setAttribute('x2', f1(b.x));
        line.setAttribute('y2', f1(b.y));
      }
      const k = this.inv * 4;
      for (const { s, m } of o.marks) {
        const b = this.dots.get(s.targetId)!;
        if (m.tagName === 'rect') {
          m.setAttribute('x', f1(b.x - k));
          m.setAttribute('y', f1(b.y - k));
          m.setAttribute('width', f1(2 * k));
          m.setAttribute('height', f1(2 * k));
        } else {
          m.setAttribute('cx', f1(b.x));
          m.setAttribute('cy', f1(b.y));
          m.setAttribute('r', f1(k * 1.05));
        }
      }
    }
  }

  /* camera: frames a box inside the part of the stage the panels leave free */
  private fitBox(box: Box, pad = 36) {
    const W = this.svg.clientWidth || 1;
    const H = this.svg.clientHeight || 1;
    const vw = Math.max(120, W - this.insets.l);
    const vh = Math.max(120, H - this.insets.t - this.insets.b);
    const k = Math.min(vw / (box.x1 - box.x0 + pad * 2), vh / (box.y1 - box.y0 + pad * 2)); // screen px per world unit
    const cx = (box.x0 + box.x1) / 2;
    const cy = (box.y0 + box.y1) / 2;
    return { x: cx - (this.insets.l + vw / 2) / k, y: cy - (this.insets.t + vh / 2) / k, w: W / k, h: H / k };
  }

  private applyCam() {
    const { x, y, w, h } = this.cam;
    this.svg.setAttribute('viewBox', `${f1(x)} ${f1(y)} ${f1(w)} ${f1(h)}`);
    this.inv = w / (this.svg.clientWidth || 1);
    this.svg.style.setProperty('--acm-inv', this.inv.toFixed(4));
  }

  /* titles always read at their real size: cut them to the room their story has */
  private fitLabels() {
    const k = Math.min(this.inv, 2.4);
    for (const o of this.stories.values()) {
      const room = Math.max(o.r * 2 + 30 * k, 110 * k);
      o.title.textContent = truncate(`${o.info.num} · ${this.cb.current.title(o.info.title)}`, Math.floor(room / (13 * k * 0.5)));
      for (const u of o.subs) {
        const r2 = Math.max(u.r * 2 + 24, 110 * k);
        u.t.textContent = `${truncate(this.cb.current.subTitle(u.title), Math.floor(r2 / (12 * k * 0.5)))} · ${u.size}`;
      }
    }
  }

  private markFocusSignal(prev: string | null) {
    for (const o of this.stories.values())
      for (const { s, line } of o.links) {
        if (s.id === prev) line.classList.remove('focus');
        if (s.id === this.focusSignal) line.classList.add('focus');
      }
  }

  /* ── input ── */
  private listen() {
    const on = <K extends keyof SVGSVGElementEventMap>(type: K, fn: (e: SVGSVGElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      this.svg.addEventListener(type, fn as EventListener, opts);
      this.off.push(() => this.svg.removeEventListener(type, fn as EventListener, opts));
    };
    on('pointerdown', (e) => {
      this.drag = { x: e.clientX, y: e.clientY, cx: this.cam.x, cy: this.cam.y, moved: false, id: e.pointerId };
    });
    on('pointermove', (e) => {
      const d = this.drag;
      if (d) {
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) > 5) {
          d.moved = true;
          this.svg.setPointerCapture(d.id);
          this.svg.classList.add('panning');
          gsap.killTweensOf(this.cam);
          this.hideTip();
        }
        if (d.moved) {
          this.cam.x = d.cx - dx * this.inv;
          this.cam.y = d.cy - dy * this.inv;
          this.applyCam();
          return;
        }
      }
      this.onHover(e);
    });
    on('pointerup', (e) => {
      const moved = this.drag?.moved;
      if (moved) {
        this.svg.classList.remove('panning');
        this.fitLabels();
      }
      this.drag = null;
      if (!moved) this.onClick(e.target as Element);
    });
    on('pointercancel', () => {
      this.svg.classList.remove('panning');
      this.drag = null;
    });
    on('pointerleave', () => {
      this.hideTip();
      this.setHot(null);
      this.emitHover(null);
    });
    on(
      'wheel',
      (e) => {
        e.preventDefault();
        gsap.killTweensOf(this.cam);
        const r = this.svg.getBoundingClientRect();
        const mx = this.cam.x + ((e.clientX - r.left) / r.width) * this.cam.w;
        const my = this.cam.y + ((e.clientY - r.top) / r.height) * this.cam.h;
        const k = Math.min(Math.max(Math.exp(e.deltaY * 0.0016), 0.5), 2);
        const w = Math.min(Math.max(this.cam.w * k, 260), 9000);
        const kk = w / this.cam.w;
        Object.assign(this.cam, { x: mx - (mx - this.cam.x) * kk, y: my - (my - this.cam.y) * kk, w, h: this.cam.h * kk });
        this.applyCam();
        window.clearTimeout(this.wheelTimer);
        this.wheelTimer = window.setTimeout(() => this.fitLabels(), 120);
      },
      { passive: false }
    );
    on('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      this.onClick(e.target as Element);
    });
  }

  private onClick(target: Element) {
    const catG = target.closest<SVGGElement>('.acm-cat');
    if (!catG) return;
    const c = this.cats.find((x) => x.info.id === catG.dataset.cat)!;
    if (target.closest('.acm-x')) return this.cb.current.closeCat(c.info.id);
    if (!c.info.live) return;
    if (!this.state.open.includes(c.info.id)) return this.cb.current.openCat(c.info.id);
    if (target === c.encl && this.state.story && this.stories.get(this.state.story)!.cat === c) return this.cb.current.select(null);
    const sg = target.closest<SVGGElement>('.acm-story');
    if (!sg) return;
    const id = sg.dataset.story!;
    if (id !== this.state.story) return this.cb.current.select({ kind: 'case', id });
    // inside the opened story: a post with a link opens the comparison; its title or picture closes the story
    if (this.hot) {
      const sig = this.bestSignal(this.hot);
      if (sig) this.cb.current.select({ kind: 'signal', id: sig.id });
      return;
    }
    if (target.closest('.acm-pin, .acm-lbl')) this.cb.current.select(null);
  }

  private bestSignal(postId: string): AiSignalItem | null {
    const o = this.stories.get(this.dots.get(postId)!.story)!;
    const own = o.info.signals.filter((s) => (s.sourceId === postId || s.targetId === postId) && this.visible.has(s.id));
    own.sort((a, b) => (RANK[a.relation] ?? 9) - (RANK[b.relation] ?? 9) || b.confidence - a.confidence);
    return own[0] ?? null;
  }

  private nearestPost(e: PointerEvent): string | null {
    if (!this.state.story || performance.now() < this.busyUntil) return null;
    const r = this.svg.getBoundingClientRect();
    const wx = this.cam.x + ((e.clientX - r.left) / r.width) * this.cam.w;
    const wy = this.cam.y + ((e.clientY - r.top) / r.height) * this.cam.h;
    const o = this.stories.get(this.state.story)!;
    let best: string | null = null;
    let bd = 12 * this.inv; // 12 screen pixels
    for (const pid of o.posts) {
      const d = this.dots.get(pid)!;
      const dist = Math.hypot(o.cat.x + o.x + d.x - wx, o.cat.y + o.y + d.y - wy);
      if (dist < bd) {
        bd = dist;
        best = pid;
      }
    }
    return best;
  }

  private setHot(id: string | null) {
    if (this.hot === id) return;
    if (this.hot) this.dots.get(this.hot)!.c.classList.remove('hot');
    this.hotLinks.forEach((l) => l.classList.remove('hot'));
    this.hot = id;
    this.hotLinks = [];
    if (!id) return;
    const d = this.dots.get(id)!;
    d.c.classList.add('hot');
    this.hotLinks = this.stories.get(d.story)!.links.filter(({ s }) => s.sourceId === id || s.targetId === id).map(({ line }) => line);
    this.hotLinks.forEach((l) => l.classList.add('hot'));
  }

  private emitHover(f: AiFocus) {
    const key = f ? `${f.kind}:${f.id}` : '';
    if (key === this.hoverKey) return;
    this.hoverKey = key;
    this.cb.current.hover(f);
  }

  private onHover(e: PointerEvent) {
    const t = e.target as Element;
    const near = this.nearestPost(e);
    this.setHot(near);
    let html = '';
    let f: AiFocus = null;
    const catG = t.closest?.('.acm-cat') as SVGGElement | null;
    if (near) {
      const sig = this.bestSignal(near);
      html = this.cb.current.tipPost(near, sig);
      f = sig ? { kind: 'signal', id: sig.id } : null;
    } else if (catG?.classList.contains('open') && t.closest('.acm-story')) {
      const id = (t.closest('.acm-story') as SVGGElement).dataset.story!;
      const o = this.stories.get(id)!;
      if (!(id === this.state.story && t.closest('.acm-sub-c, .acm-sub-l'))) html = this.cb.current.tipStory(o.info, true, id === this.state.story);
      f = { kind: 'case', id };
    } else if (catG && t.closest('.acm-pin')) {
      const id = (t.closest('.acm-story') as SVGGElement).dataset.story!;
      html = this.cb.current.tipStory(this.stories.get(id)!.info, false, false);
      f = { kind: 'case', id };
    } else if (catG && !catG.classList.contains('open')) {
      html = this.cb.current.tipCat(this.cats.find((x) => x.info.id === catG.dataset.cat)!.info);
    }
    this.emitHover(f);
    if (!html) return this.hideTip();
    this.tip.innerHTML = html;
    const host = this.tip.parentElement!.getBoundingClientRect();
    let x = e.clientX - host.left + 14;
    let y = e.clientY - host.top + 16;
    if (x + 310 > host.width) x = e.clientX - host.left - 310;
    if (y + 100 > host.height) y = e.clientY - host.top - 100;
    this.tip.style.left = `${x}px`;
    this.tip.style.top = `${y}px`;
    this.tip.classList.add('on');
  }

  private hideTip() {
    this.tip.classList.remove('on');
  }
}

/* ── the component ───────────────────────────────────────────────── */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const REL_LINE: Record<string, string> = {
  TWISTED_IT: 'Narro says the wording changed',
  CALLS_IT_OUT: 'Narro says it calls the claim out',
  SAME_STORY: 'Narro says it is the same story',
  UNRELATED: 'Narro says it is not linked',
  UNLABELED: 'Narro matched it by topic only',
};

export function AiCategoryMap(props: AiCategoryMapProps) {
  const { atlas, activeCaseId, focus, visibleIds, spotlightSignalIds, leftInset, topInset, bottomInset, fitNonce, resetNonce, onSelectFocus, onHoverFocus } = props;
  const tx = useT();
  const { lang } = useLang();
  const title = useTitleTranslator();
  const postText = usePostTranslator();
  const model = useMemo(() => buildModel(atlas), [atlas]);
  const postById = useMemo(() => new Map(atlas.posts.map((p) => [p.id, p])), [atlas]);
  const svgRef = useRef<SVGSVGElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MapEngine | null>(null);

  const [openCats, setOpenCats] = useState<string[]>([]);
  const storyCat = activeCaseId ? model.stories.get(activeCaseId)?.cat ?? null : null;
  const effOpen = useMemo(() => (storyCat && !openCats.includes(storyCat) ? [...openCats, storyCat] : openCats), [openCats, storyCat]);
  // a story opened from search or Vigie keeps its category open after it closes
  useEffect(() => {
    if (storyCat) setOpenCats((cur) => (cur.includes(storyCat) ? cur : [...cur, storyCat]));
  }, [storyCat]);

  const str = useMemo<SceneStrings>(
    () => ({
      name: (id) => tx(CATEGORIES.find((c) => c.id === id)?.name ?? id),
      stories: (n) => tx(n === 1 ? '{n} story' : '{n} stories', { n }),
      posts: (n) => tx(n === 1 ? '{n} post' : '{n} posts', { n: n.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US') }),
      collecting: tx('Being collected'),
      open: (name, n) => tx('Open {name}: {n} stories', { name, n }),
      close: (name) => tx('Close {name}', { name }),
    }),
    [tx, lang]
  );

  const focusRef = useRef(focus);
  focusRef.current = focus;
  const cb = useRef<Callbacks>(null as unknown as Callbacks);
  cb.current = {
    openCat: (id) => setOpenCats((cur) => (cur.includes(id) ? cur : [...cur, id])),
    closeCat: (id) => {
      setOpenCats((cur) => cur.filter((x) => x !== id));
      if (storyCat === id) onSelectFocus(null);
    },
    select: onSelectFocus,
    hover: onHoverFocus,
    title,
    subTitle: title,
    tipStory: (st, catOpen, open) =>
      `<b>${esc(title(st.title))}</b><br><span class="m">${esc(str.posts(model.cats.find((c) => c.id === st.cat)!.stories.find((x) => x.id === st.id)!.postCount))}${
        open ? '' : catOpen ? ` · ${esc(tx('click to see the groups Narro found'))}` : ''
      }</span>`,
    tipCat: (c) =>
      c.live
        ? `<b>${esc(str.name(c.id))}</b><br><span class="m">${esc(str.stories(c.stories.length))}, ${esc(str.posts(c.stories.reduce((a, s) => a + s.postCount, 0)))} · ${esc(tx('click to open'))}</span>`
        : `<b>${esc(str.name(c.id))}</b><br><span class="m">${esc(tx('Stories in this category are being collected.'))}</span>`,
    tipPost: (pid, sig) => {
      const p = postById.get(pid)!;
      const text = postText(p.text || '').shown;
      return (
        `<b>${esc(p.author)}</b> <span class="m">· ${esc(p.platform)}</span><br>${esc(truncate(text, 160))}` +
        (sig ? `<br><span class="m">${esc(tx(REL_LINE[sig.relation] ?? ''))} · ${esc(tx('click to compare'))}</span>` : '')
      );
    },
  };

  useEffect(() => {
    const e = new MapEngine(svgRef.current!, tipRef.current!, model, cb);
    engineRef.current = e;
    e.setVisible(visibleIds);
    e.apply({ instant: true });
    return () => {
      e.destroy();
      engineRef.current = null;
    };
    // the engine is rebuilt only with a new atlas; later props reach it through the effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  const focusSignalId = focus?.kind === 'signal' ? focus.id : null;
  useEffect(() => engineRef.current?.setState({ open: effOpen, story: activeCaseId }, focusSignalId), [effOpen, activeCaseId, focusSignalId, model]);
  useEffect(() => engineRef.current?.setVisible(visibleIds), [visibleIds, model]);
  useEffect(() => engineRef.current?.setSpotlight(spotlightSignalIds), [spotlightSignalIds, model]);
  useEffect(() => engineRef.current?.setInsets(leftInset, topInset, bottomInset), [leftInset, topInset, bottomInset, model]);
  useEffect(() => engineRef.current?.relabel(), [title, lang, model]);
  const firstFit = useRef(fitNonce);
  useEffect(() => {
    if (fitNonce !== firstFit.current) engineRef.current?.fitAll();
  }, [fitNonce]);
  const firstReset = useRef(resetNonce);
  useEffect(() => {
    if (resetNonce !== firstReset.current) setOpenCats([]);
  }, [resetNonce]);

  // Esc closes the opened story first (the lens clears it), then the last category opened
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || focusRef.current) return;
      const tag = (document.activeElement as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.querySelector('[role="dialog"]')) return;
      setOpenCats((cur) => cur.slice(0, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openStory = activeCaseId ? model.stories.get(activeCaseId) : undefined;
  return (
    <div className="acm-wrap">
      <svg ref={svgRef} className="acm-svg" role="application" aria-label={tx('Narro’s map of stories by category')}>
        <defs>
          <clipPath id="acm-round" clipPathUnits="objectBoundingBox">
            <circle cx=".5" cy=".5" r=".5" />
          </clipPath>
        </defs>
        <Scene model={model} str={str} />
      </svg>
      <div ref={tipRef} className="acm-tip" role="tooltip" />
      <nav className={`acm-crumbs ${openStory ? 'on' : ''}`} style={{ left: leftInset + 12, top: topInset + 12 }} aria-label={tx('Where you are')}>
        <button type="button" onClick={() => onSelectFocus(null)} tabIndex={openStory ? 0 : -1}>
          ← {tx('Back')}
        </button>
        {openStory && (
          <div className="acm-where">
            <span>{str.name(openStory.cat)} ·</span> {openStory.num} · {title(openStory.title)}
          </div>
        )}
      </nav>
    </div>
  );
}
