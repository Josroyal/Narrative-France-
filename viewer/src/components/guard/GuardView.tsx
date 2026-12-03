import { useT } from '../../i18n/i18n';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { Vigie } from '../mascot/Vigie';
import { loadFilmData, type FilmData } from './film/data';
import { World, layoutDots } from './film/World';
import { BEATS, END_TITLE, FILM_UNITS, SHOT_STARTS, beatAt, endFooter, realLabel } from './film/shots';
import { buildFilmTimeline } from './film/timeline';
import { PLACES, frame, type PlaceId } from './film/camera';
import '../landing/landing.css';
import './guard.css';
import './film/film.css';

/* The guard: the approved 90-second film (docs/superpowers/specs/2026-12-01-guard-script-design.md)
   on one continuous camera (2026-12-01-guard-film-design.md). Scroll drives the film. */

/** Viewport heights of scroll per script second. */
const UNIT_VH = 0.45;

interface GuardProps {
  onPlay: () => void;
  onExplore: () => void;
}

declare global {
  interface Window {
    __guardSeek?: (seconds: number) => void;
    __guardLook?: (place: PlaceId) => void;
  }
}

export function GuardView({ onPlay, onExplore }: GuardProps) {
  const tx = useT();
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<FilmData | null>(null);
  const [failed, setFailed] = useState(false);
  const [beat, setBeat] = useState(0);
  const layout = useMemo(() => (data ? layoutDots(data) : null), [data]);

  useEffect(() => {
    let live = true;
    loadFilmData()
      .then((d) => live && setData(d))
      .catch((err) => {
        console.error(err);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const track = trackRef.current;
    const stage = stageRef.current;
    if (!data || !root || !track || !stage) return;

    let tl = buildFilmTimeline(stage, data, stage.clientWidth, stage.clientHeight);
    let target = 0;
    let current = 0;
    let looking = false;
    let lastBeat = -1;
    let lastShot = -1;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const progress = () => {
      const span = track.offsetHeight - root.clientHeight;
      return Math.min(1, Math.max(0, (root.scrollTop - track.offsetTop) / Math.max(1, span)));
    };
    const sync = () => {
      const b = beatAt(tl.time()).index;
      if (b !== lastBeat) {
        lastBeat = b;
        setBeat(b);
      }
      gsap.set(stage.querySelector('.gf-bar'), { scaleX: tl.progress() });
    };
    const render = (snap = false) => {
      if (looking) return;
      if (reduce) {
        // stepped sequence: each shot's end frame, crossfaded, with no camera travel
        const t = target * FILM_UNITS;
        let i = 0;
        SHOT_STARTS.forEach((s, k) => {
          if (t >= s) i = k;
        });
        if (i !== lastShot || snap) {
          lastShot = i;
          tl.time(Math.max(0, (SHOT_STARTS[i + 1] ?? FILM_UNITS) - 0.05));
          gsap.fromTo(stage, { opacity: 0.4 }, { opacity: 1, duration: 0.2, overwrite: true });
          sync();
        }
        return;
      }
      if (!snap && current === target) return; // settled: nothing to redraw
      current = snap ? target : current + (target - current) * 0.12;
      if (Math.abs(target - current) < 0.00005) current = target;
      tl.progress(current);
      sync();
    };
    const onScroll = () => {
      looking = false;
      target = progress();
    };
    const tick = () => render();
    let lastSize = `${stage.clientWidth}x${stage.clientHeight}`;
    const onResize = () => {
      const size = `${stage.clientWidth}x${stage.clientHeight}`;
      if (size === lastSize) return;
      lastSize = size;
      const p = tl.progress();
      tl.kill();
      tl = buildFilmTimeline(stage, data, stage.clientWidth, stage.clientHeight);
      tl.progress(p);
      sync();
    };

    target = progress();
    render(true);
    root.addEventListener('scroll', onScroll, { passive: true });
    gsap.ticker.add(tick);
    const ro = new ResizeObserver(onResize);
    ro.observe(stage);

    if (import.meta.env.DEV) {
      window.__guardSeek = (seconds: number) => {
        looking = false;
        const p = Math.min(1, Math.max(0, seconds / FILM_UNITS));
        root.style.scrollBehavior = 'auto';
        root.scrollTop = track.offsetTop + p * (track.offsetHeight - root.clientHeight);
        target = p;
        render(true);
      };
      window.__guardLook = (place: PlaceId) => {
        looking = true;
        gsap.set(stage.querySelector('.gf-world'), frame(PLACES[place], stage.clientWidth, stage.clientHeight));
      };
    }

    return () => {
      root.removeEventListener('scroll', onScroll);
      gsap.ticker.remove(tick);
      ro.disconnect();
      tl.kill();
      delete window.__guardSeek;
      delete window.__guardLook;
    };
  }, [data]);

  const active = beatAt(BEATS[beat]?.at ?? 0);
  const caption = data ? BEATS[beat].caption(data) : '';

  return (
    <div className="ld-root gd-root" ref={rootRef}>
      <div className="ld-page">
        <i className="ld-line" aria-hidden="true" />
        <section className="ld-hero gd-hero">
          <span className="ld-stn">{tx('VIGIE GUARD')}</span>
          <div className="ld-hero-copy">
            <h1>{tx('How Vigie guard stops fake accounts from rewriting our map.')}</h1>
            <p className="ld-lead">
              {tx('Our AI traces where viral posts come from. When it isn’t sure, real people check the link in a quick daily game. Vigie guard makes sure those people are real and different, so a crowd of fake accounts can’t vote a rumour onto the map.')}
            </p>
            <p className="ld-lead">{tx('Scroll to watch one attack fail, step by step. It takes about 90 seconds; the accounts are simulated.')}</p>
            <div className="ld-ctas">
              <button className="ld-btn primary" onClick={() => trackRef.current?.scrollIntoView({ behavior: 'smooth' })}>
                {tx('Watch the attack')} <span aria-hidden="true">↓</span>
              </button>
            </div>
          </div>
          <div className="ld-hero-side">
            <div className="ld-bubble">
              {tx('Let’s try to break it.')}
              <br />
              {tx('Scroll, I’ll narrate.')}
            </div>
            <div className="ld-hero-token">
              <Vigie mood="curious" size={170} idle />
            </div>
            <span className="ld-hero-stub" aria-hidden="true">
              <span className="ld-hero-sign">{tx('THE DESK')}</span>
            </span>
          </div>
        </section>
      </div>

      <div className="gf-track" ref={trackRef} style={{ ['--film-vh' as string]: String(UNIT_VH * FILM_UNITS) }}>
        <div className="gf-stage" ref={stageRef}>
          {failed ? (
            <div className="gf-state">
              <Vigie mood="curious" size={72} />
              <p>{tx('The film’s data didn’t load, so it isn’t shown. No figures are invented.')}</p>
            </div>
          ) : !data || !layout ? (
            <div className="gf-state">
              <Vigie mood="curious" size={72} idle />
              <p>{tx('Loading the simulation…')}</p>
            </div>
          ) : (
            <>
              <div className="gf-world">
                <World data={data} layout={layout} />
              </div>
              <div className="gf-veil" />
              <div className="gf-band" />
              <i className="gf-bar" />
              {caption && (
                <div className="gf-cap swap" key={`cap-${beat}`}>
                  <span className="gf-step">{tx(BEATS[beat].step)}</span>
                  <p>{caption}</p>
                </div>
              )}
              <div className="gf-vigie">
                <Vigie mood={active.mood} size={60} />
                {active.line && (
                  <span className="gf-say swap" key={`say-${active.line}`}>
                    {tx(active.line)}
                  </span>
                )}
              </div>
              <div className="gf-real" id="gs-real">
                <b>{tx('Real data · AI atlas')}</b>
                {realLabel(data)}
              </div>
              <div className="gf-num" id="gs-num">
                <b>0</b>
                <span />
              </div>
              <div className="gf-end">
                <div>
                  <h2>{tx(END_TITLE)}</h2>
                  <p>{endFooter(data)}</p>
                </div>
              </div>
              <span className="gf-foot">{tx('Simulated accounts · seed')} {data.seed} {tx('· AI figures are real')}</span>
            </>
          )}
        </div>
      </div>

      <div className="ld-page">
        <section className="ld-section gd-end">
          <div className="ld-board">
            <Vigie mood="inviting" size={70} tone="light" />
            <h2>{tx('Now take a shift yourself.')}</h2>
            <p>{tx('Vigie guard sits behind every stamp in the game and every link on the map.')}</p>
            <div className="ld-board-ctas">
              <button className="ld-btn primary big" onClick={onPlay}>
                {tx('Play today’s shift')}
              </button>
              <button className="ld-btn big" onClick={onExplore}>
                {tx('Open the map')} <span aria-hidden="true">›</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
