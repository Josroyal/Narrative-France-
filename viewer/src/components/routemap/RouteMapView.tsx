import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { Map as MapIcon } from 'lucide-react';
import { avatarLabel, buildRoute, formatGap, type RouteModel, type Stop } from '../../routemap/buildRoute';
import type { CaseGraph } from '../../types';
import { fmtHM, fmtMs, fmtStopTime } from './format';
import { SheetContent, routeKeys } from './RouteSheet';
import { Vigie, type VigieMood } from '../mascot/Vigie';
import './routemap.css';
import { useTour, type TourStep } from '../tour/Tour';
import { CaseLayerSwitch, CaseTitlePicker } from '../CaseLayerSwitch';
import { LinkLegend } from '../LinkLegend';
import { verifiedLinkOf } from '../../aifield/communityRoutes';
import { VOTE_CATEGORY } from '../../aifield/voteCategories';
import { BadgeCheck } from 'lucide-react';
import { VigieDock, type VigieMove } from '../vigie/VigieDock';
import { assetUrl } from '../../assetUrl';
import { useLang, usePostText, useT } from '../../i18n/i18n';
import { Title, TranslatedTag } from '../../i18n/PostTranslation';

/** the translated tag, hung on a card's top edge so the card keeps its size */
const CardTag = ({ from }: { from: string | null }) => (from ? <span className="rm-tl"><TranslatedTag from={from} /></span> : null);

const CARD_W: Record<Stop['kind'], number> = { telegram: 270, x: 220, press: 230, note: 210, shown: 160 };
const cardWidth = (s: Stop) => (s.noted ? 250 : CARD_W[s.kind]);
// the route's legs use the poll's colours: Faithful for the story told on, Exaggeration where it changed
const FAITHFUL = VOTE_CATEGORY.FAITHFUL.color;
const EXAGGERATION = VOTE_CATEGORY.EXAGGERATION.color;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmtCompact = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${n >= 10_000 ? Math.round(n / 1_000) : (n / 1_000).toFixed(1).replace(/\.0$/, '')}k` : String(n);

function cardLeft(model: RouteModel, s: Stop): number {
  const w = cardWidth(s);
  return Math.max(8, Math.min(model.width - w - 8, s.x - w / 2));
}

/* ── the post cards that stand on the map ── */
function StopCard({ model, stop, dim, onOpen, onHover }: {
  model: RouteModel;
  stop: Stop;
  dim: boolean;
  onOpen: (key: string) => void;
  onHover: (key: string | null) => void;
}) {
  const w = cardWidth(stop);
  const below = stop.kind === 'press';
  const style: React.CSSProperties = below
    ? { left: cardLeft(model, stop), top: stop.y + 22, width: w }
    : { left: cardLeft(model, stop), bottom: model.height - (stop.y - 22), width: w };
  const n = stop.node;
  const common = {
    className: `rm-card rm-k-${stop.kind} ${dim ? 'rm-dim' : ''}`,
    'data-id': stop.id,
    style,
    tabIndex: 0,
    role: 'button',
    onClick: () => onOpen(stop.id),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpen(stop.id);
      }
    },
    onMouseEnter: () => onHover(stop.id),
    onMouseLeave: () => onHover(null),
  };
  const t = useT();
  const { lang: ui } = useLang();
  const fmtN = (v: number) => v.toLocaleString(ui === 'fr' ? 'fr-FR' : 'en-US');
  const text = n ? (n.text || n.title).replace(/\s+/g, ' ').trim() : '';
  const post = usePostText(text);
  const note = usePostText(model.noteText);
  const press = usePostText(n ? n.title.replace(/\s+-\s+[^-]+$/, '') : '');

  if (stop.kind === 'note') {
    const seed = model.stops.find((s) => s.noted);
    return (
      <div {...common} aria-label={t('Open the Community Note')}>
        <CardTag from={note.from} />
        <div className="rm-nh">
          <span>{t('COMMUNITY NOTE')}</span>
          <span>{fmtHM(stop.timeMs)}</span>
        </div>
        <div className="rm-cb">
          <p style={{ marginTop: 0, WebkitLineClamp: 3 }}>{note.shown}</p>
          <div className="rm-m">
            {t(model.noteSources.length === 1 ? 'Cites {n} source' : 'Cites {n} sources', { n: model.noteSources.length })}
            {seed ? ` · ${t('{t} after the post', { t: formatGap(stop.timeMs - seed.timeMs) })}` : ''}
          </div>
        </div>
      </div>
    );
  }
  if (stop.kind === 'shown') {
    const seed = model.stops.find((s) => s.noted);
    return (
      <div {...common} aria-label={t('Open: Note shown to readers')}>
        <div className="rm-cb">
          <big>✓ {t('Shown')}</big>
          <span>
            {fmtStopTime(stop)}
            {seed ? ` · ${t('{t} after the post', { t: formatGap(stop.timeMs - seed.timeMs) })}` : ''}
          </span>
        </div>
      </div>
    );
  }
  if (!n) return null;
  if (stop.kind === 'telegram') {
    return (
      <div {...common} aria-label={t('Open the Telegram post by {name}', { name: stop.name })}>
        <CardTag from={post.from} />
        <div className="rm-cb" style={{ paddingBottom: 0 }}>
          <div className="rm-who">
            <span className="rm-av dark">{avatarLabel(n.author)}</span>
            {stop.name}
            <span className="rm-t">{fmtStopTime(stop)}</span>
          </div>
        </div>
        <div className="rm-bubble">
          <p>{post.shown}</p>
        </div>
      </div>
    );
  }
  if (stop.kind === 'press') {
    return (
      <div {...common} aria-label={t('Open the article from {name}', { name: stop.name })}>
        <CardTag from={press.from} />
        <div className="rm-plat">
          {t('Press')} · {stop.name} · {fmtStopTime(stop)}
        </div>
        <div className={`rm-cb ${n.image ? 'rm-press-row' : ''}`}>
          {n.image && (
            <div className="rm-thumb rm-press-thumb">
              <img src={assetUrl(n.image)} alt="" />
            </div>
          )}
          <p style={{ margin: 0, fontWeight: 600, WebkitLineClamp: 3 }}>{press.shown}</p>
        </div>
      </div>
    );
  }
  const m = n.metrics;
  const reachPct = m.views > 0
    ? Math.round(Math.min(100, Math.max(8, ((Math.log10(Math.max(1000, m.views)) - 3) / 3.3) * 100)))
    : 0;
  const fullSummary = [
    m.views ? `${m.views.toLocaleString('en-US')} ${t('views')}` : '',
    m.retweets ? `${m.retweets.toLocaleString('en-US')} ${t('reposts')}` : '',
    m.quotes ? `${m.quotes.toLocaleString('en-US')} ${t('quotes')}` : '',
    m.replies ? `${m.replies.toLocaleString('en-US')} ${t('replies')}` : '',
    m.likes ? `${m.likes.toLocaleString('en-US')} ${t('likes')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div {...common} aria-label={t('Open the post by {name}', { name: stop.name })}>
      <CardTag from={post.from} />
      {n.image && (
        <div className="rm-thumb" style={{ height: 84 }}>
          <img src={assetUrl(n.image)} alt="" />
        </div>
      )}
      <div className="rm-cb">
        <div className="rm-who">
          <span className={`rm-av ${stop.noted ? 'dark' : ''}`}>{avatarLabel(n.author)}</span>
          <span className="rm-name">{stop.name}</span>
          {stop.noted && <span className="rm-tag">{t('NOTED')}</span>}
          <span className="rm-t">{fmtHM(stop.timeMs)}</span>
        </div>
        <p style={{ WebkitLineClamp: n.image ? 2 : 3 }}>{post.shown}</p>
        <div className="rm-m" title={fullSummary}>
          {m.views ? (
            <span className="rm-m-lead">
              <b data-count={m.views} data-compact="1">{fmtCompact(m.views)}</b> {t('views')}
            </span>
          ) : (
            <span className="rm-m-lead">
              ♥ <b data-count={m.likes} data-compact="1">{fmtCompact(m.likes)}</b>
            </span>
          )}
          {m.retweets > 0 && <span className="rm-m-stat">↻{fmtCompact(m.retweets)}</span>}
          {m.quotes > 0 && <span className="rm-m-stat">❝{fmtCompact(m.quotes)}</span>}
          {m.replies > 0 && <span className="rm-m-stat">💬{fmtCompact(m.replies)}</span>}
          {m.views > 0 && m.likes > 0 && <span className="rm-m-stat">♥{fmtCompact(m.likes)}</span>}
        </div>
      </div>
      {reachPct > 0 && (
        <div className="rm-reach" aria-hidden="true">
          <span style={{ width: `${reachPct}%` }} />
        </div>
      )}
    </div>
  );
}

const CASE_TOUR: TourStep[] = [
  { target: '.rm-wrap', title: 'One story, start to finish', body: 'Read left to right. Each card is a real post, each line a platform, and the label on a line is the time in between.' },
  { target: '.rm-card', title: 'Click any card to read it', body: 'Green is the Community Note that put the context back.' },
  { target: '.rm-scrub', title: 'Watch it happen', body: 'The journey plays when the story opens. Drag the time bar, or ask Narro to replay it.' },
];

interface RouteMapViewProps {
  graph: CaseGraph;
  /** story picker shown as the title, and the switch to the AI reading of the same story */
  stories?: { value: string; label: string }[];
  currentStory?: string;
  onPickStory?: (value: string) => void;
  /** opens What Vigie found; with a link id, on that link */
  onOpenAi?: (linkId?: string) => void;
  /** Observatory: an "Open the map" button takes the place of the journey totals; the subtitle goes,
   *  and "How to read this" moves into Vigie's bubble */
  onOpenMap?: () => void;
}

export function RouteMapView({ graph, stories, currentStory, onPickStory, onOpenAi, onOpenMap }: RouteMapViewProps) {
  const model = useMemo(() => buildRoute(graph), [graph]);
  const [hover, setHover] = useState<string | null>(null);
  const t = useT();
  const tour = useTour('case', CASE_TOUR.map((s) => ({ ...s, title: t(s.title), body: t(s.body) })));
  const [sheet, setSheet] = useState<string | null>(null);
  // Vigie rides the route; its mood follows the replay (and the scrubber)
  const [vigieMood, setVigieMood] = useState<VigieMood>('curious');
  const [tokenEl, setTokenEl] = useState<SVGGElement | null>(null);
  const [scale, setScale] = useState(1);

  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const scrubRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const sheetTlRef = useRef<gsap.core.Timeline | null>(null);
  const scaleRef = useRef(1);
  const sheetRefKey = useRef<string | null>(null);
  const pendingRef = useRef<{ mode: 'open' | 'step'; dir: number } | null>(null);
  scaleRef.current = scale;
  sheetRefKey.current = sheet;

  /* fit the map to the available height; it scrolls sideways when longer than the screen */
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    // sized from the box itself, with room kept for the sideways scrollbar: measuring the space left
    // inside it made the scrollbar's own appearance change the size, and the map flickered between two sizes
    const fit = () => setScale(Math.max(0.55, Math.min(1.15, (wrap.offsetHeight - 20) / model.height)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [model.height]);

  /* hover focus: keep a stop and what it connects to */
  const keep = useMemo(() => (hover ? new Set([hover, ...(model.links[hover] ?? [])]) : null), [hover, model.links]);
  const dimId = (id: string) => (keep && !sheet ? !keep.has(id) : false);
  const dimLeg = (from: string, to: string) => (keep && !sheet ? !(hover === from || hover === to || (hover === 'cut' && keep.has(from) && keep.has(to))) : false);

  /* ── the journey: one GSAP timeline per case, labelled by stop ── */
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const svg = svgRef.current;
    if (!stage || !svg) return;
    const ctx = gsap.context(() => {
      const legEls = model.legs.map((l) => svg.querySelector<SVGPathElement>(`[data-leg="${CSS.escape(l.id)}"]`)!);
      const lens = legEls.map((el) => el.getTotalLength());
      const cum = [0];
      lens.forEach((L, i) => cum.push(cum[i] + L));
      const now = svg.querySelector<SVGGElement>('[data-now]')!;
      const clock = svg.querySelector<SVGTextElement>('[data-clock]')!;
      const chip = stage.querySelector<HTMLDivElement>('[data-chip]');
      const token = svg.querySelector<SVGGElement>('[data-token]')!;
      let mood: VigieMood = 'curious';
      const beats = { cut: Infinity, go: Infinity, note: Infinity, end: Infinity };
      const byX = [...model.stops].sort((a, b) => a.x - b.x);
      const first = model.route[0] ?? model.stops[0];
      const story = { d: 0, tx: model.stops[0]?.x ?? 0 };

      const clockAt = (x: number) => {
        const exact = byX.find((s) => Math.abs(s.x - x) < 1.5);
        if (exact) return fmtStopTime(exact);
        const i = byX.findIndex((s) => s.x > x);
        if (i <= 0) return fmtStopTime(byX[Math.max(0, i)]);
        const a = byX[i - 1];
        const b = byX[i];
        const t = a.timeMs + ((x - a.x) / (b.x - a.x)) * (b.timeMs - a.timeMs);
        return b.timeMs - a.timeMs > 30 * 86_400_000 ? fmtMs(t, { year: true, time: false }) : fmtMs(t);
      };
      const render = () => {
        let p = { x: first?.x ?? 0, y: first?.y ?? 0 };
        if (legEls.length && story.d > 0) {
          let i = cum.findIndex((c, k) => k > 0 && story.d <= c + 0.01) - 1;
          if (i < 0) i = legEls.length - 1;
          const pt = legEls[i].getPointAtLength(Math.max(0, story.d - cum[i]));
          p = { x: pt.x, y: pt.y };
        }
        token.setAttribute('transform', `translate(${p.x},${p.y})`);
        if (chip) gsap.set(chip, { x: p.x + 16, y: p.y - 34 });
        const t = tlRef.current?.time() ?? 0;
        const next: VigieMood = t >= beats.end ? 'inviting' : t >= beats.note ? 'noted' : t >= beats.go ? 'following' : t >= beats.cut ? 'twisted' : 'curious';
        if (next !== mood) {
          mood = next;
          setVigieMood(next);
        }
        now.setAttribute('transform', `translate(${story.tx},0)`);
        clock.textContent = clockAt(story.tx);
        // the camera follows the story while it plays
        const wrap = wrapRef.current;
        if (wrap && tlRef.current?.isActive()) {
          const px = story.tx * scaleRef.current;
          if (px > wrap.scrollLeft + wrap.clientWidth * 0.68 || px < wrap.scrollLeft + 60) wrap.scrollLeft = px - wrap.clientWidth * 0.4;
        }
      };

      legEls.forEach((el, i) => gsap.set(el, { strokeDasharray: lens[i], strokeDashoffset: lens[i], opacity: 0 }));
      const card = (id: string) => `.rm-card[data-id="${CSS.escape(id)}"]`;
      const arrive = (tl: gsap.core.Timeline, s: Stop, pos: string) => {
        tl.from(`[data-station="${CSS.escape(s.id)}"] .rm-st-dot`, { scale: 0.4, opacity: 0, transformOrigin: '50% 50%', duration: 0.3, ease: 'back.out(2)' }, pos)
          .from(`[data-stem="${CSS.escape(s.id)}"]`, { opacity: 0, duration: 0.15 }, '<0.05')
          .from(card(s.id), { opacity: 0, y: s.kind === 'press' ? -14 : 14, scale: 0.96, duration: 0.45, ease: 'power3.out' }, '<0.05');
        const thumbs = stage.querySelectorAll(`${card(s.id)} .rm-thumb`);
        if (thumbs.length) tl.from(thumbs, { clipPath: 'inset(0 0 100% 0)', duration: 0.5, ease: 'power3.out' }, '<0.1');
        stage.querySelectorAll<HTMLElement>(`${card(s.id)} [data-count]`).forEach((b) => {
          const o = { v: 0 };
          const end = Number(b.dataset.count);
          const compact = b.dataset.compact === '1';
          tl.fromTo(
            o,
            { v: 0 },
            {
              v: end,
              duration: 0.9,
              ease: 'power2.out',
              onUpdate: () => {
                const v = Math.round(o.v);
                b.textContent = compact ? fmtCompact(v) : v.toLocaleString('en-US');
              },
            },
            '<0.1'
          );
        });
        if (model.spreads.some((sp) => sp.stopId === s.id)) {
          const sel = `[data-spread="${CSS.escape(s.id)}"]`;
          tl.from(`${sel} .rm-fan-l`, { opacity: 0, duration: 0.2, stagger: 0.04 }, '>-0.2')
            .from(`${sel} .rm-fan-a`, { opacity: 0, scale: 0.5, y: -18, transformOrigin: '50% 50%', duration: 0.35, ease: 'back.out(1.8)', stagger: { each: 0.06, ease: 'power2.in' } }, '<')
            .from(`${sel} .rm-fan-b`, { opacity: 0, duration: 0.2 }, '>-0.1');
        }
      };

      const cut = model.annotation.cut;
      const tl = gsap.timeline({ paused: true, defaults: { duration: 0.45, ease: 'power3.out' } });
      tl.addLabel('start');
      let started = false;
      for (const s of byX) {
        const ri = model.route.indexOf(s);
        const label = `s:${s.id}`;
        if (ri <= 0) {
          tl.addLabel(label, '+=0.1');
          if (story.tx !== s.x || started) tl.to(story, { tx: s.x, duration: 0.55, ease: 'power1.inOut' }, label);
          if (ri === 0) {
            tl.from('[data-token]', { opacity: 0, duration: 0.2 }, `${label}+=0.2`);
            if (chip) tl.from('[data-chip] .c1', { opacity: 0, y: 4, duration: 0.25 }, '<');
          }
          arrive(tl, s, `${label}+=${started ? 0.3 : 0}`);
          started = true;
          continue;
        }
        const leg = model.legs[ri - 1];
        const el = legEls[ri - 1];
        const L = lens[ri - 1];
        const d0 = cum[ri - 1];
        const dur = Math.max(0.6, Math.min(1.2, 0.45 + L / 700));
        tl.addLabel(label, '+=0.12');
        let arrivePos: string;
        if (leg.kind === 'cut' && leg.cutAt != null) {
          const hold = leg.cutAt;
          tl.to(story, { d: d0 + hold, duration: 0.6, ease: 'power2.inOut' }, label)
            .set(el, { opacity: 1 }, label)
            .to(el, { strokeDashoffset: L - hold, duration: 0.6, ease: 'power2.inOut' }, label)
            .from('[data-cutsign]', { scale: 0.85, opacity: 0, transformOrigin: '50% 50%', duration: 0.3 }, `${label}+=0.45`);
          if (chip) {
            tl.to('[data-chip] .c1', { opacity: 0, filter: 'blur(3px)', duration: 0.25 }, `${label}+=0.7`)
              .fromTo('[data-chip] .c2', { opacity: 0, filter: 'blur(3px)', x: -4 }, { opacity: 1, filter: 'blur(0px)', x: 0, duration: 0.3 }, `${label}+=0.8`);
          }
          beats.cut = (tl.labels[label] ?? 0) + 0.6;
          tl.call(() => setHover('cut'), undefined, `${label}+=0.8`)
            .addLabel(`${label}:go`, `${label}+=2.1`)
            .call(() => setHover(null), undefined, `${label}:go`)
            .to(story, { d: d0 + L, tx: s.x, duration: dur, ease: 'power2.inOut' }, `${label}:go`)
            .to(el, { strokeDashoffset: 0, duration: dur, ease: 'power2.inOut' }, `${label}:go`);
          beats.go = tl.labels[`${label}:go`] ?? Infinity;
          arrivePos = `${label}:go+=${dur - 0.15}`;
        } else {
          tl.to(story, { d: d0 + L, tx: s.x, duration: dur, ease: 'power2.inOut' }, label)
            .set(el, { opacity: 1 }, label)
            .to(el, { strokeDashoffset: 0, duration: dur, ease: 'power2.inOut' }, label)
            .from(`[data-pill="${CSS.escape(leg.id)}"]`, { opacity: 0, duration: 0.2 }, `${label}+=${dur * 0.5}`);
          arrivePos = `${label}+=${dur - 0.15}`;
        }
        arrive(tl, s, arrivePos);
        if (s.kind === 'note') {
          beats.note = (tl.labels[label] ?? 0) + dur;
          tl.from('[data-cite]', { opacity: 0, duration: 0.4, stagger: 0.1 }, `${label}+=${dur}`);
          if (chip && cut) {
            tl.to('[data-chip] .c2', { opacity: 0, filter: 'blur(3px)', duration: 0.25 }, `${label}+=${dur}`)
              .fromTo('[data-chip] .c3', { opacity: 0, filter: 'blur(3px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.3 }, `${label}+=${dur + 0.1}`);
          }
        }
      }
      tl.addLabel('end', '+=0.6');
      beats.end = tl.labels.end;
      // the link readers verified lights up last: the route is what they confirmed
      if (stage.querySelector('[data-verified]')) tl.from('[data-verified]', { opacity: 0, duration: 0.5 }, 'end');
      tl.to('[data-token]', { opacity: 0, duration: 0.3 }, 'end');
      if (chip) tl.to('[data-chip]', { opacity: 0, duration: 0.3 }, 'end');
      if (cut) tl.from('[data-cuthint]', { opacity: 0, x: -6, duration: 0.3 }, '<');

      tl.eventCallback('onUpdate', () => {
        render();
        if (scrubRef.current) scrubRef.current.value = String(Math.round(tl.progress() * 1000));
      });
      tlRef.current = tl;
      render();
      // the journey plays as the route opens; with reduced motion it opens on the whole route
      if (reduceMotion()) tl.progress(1).pause();
      else tl.play(0);
    }, stage);
    return () => {
      ctx.revert();
      tlRef.current = null;
    };
  }, [model]);

  /* ── sheets: a card lifts off the map and opens in place ── */
  const sourceEl = useCallback((key: string): Element | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    if (key.startsWith('spread:')) return stage.querySelector(`[data-spread="${CSS.escape(key.slice(7))}"]`);
    if (key === 'cut') return stage.querySelector('[data-cutsign]');
    return stage.querySelector(`.rm-card[data-id="${CSS.escape(key)}"]`);
  }, []);
  const box = useCallback((el: Element) => {
    const r = el.getBoundingClientRect();
    const s = stageRef.current!.getBoundingClientRect();
    const k = scaleRef.current;
    return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
  }, []);
  const placeFor = useCallback(
    (key: string) => {
      const wrap = wrapRef.current!;
      const k = scaleRef.current;
      const viewL = wrap.scrollLeft / k;
      const viewR = Math.min(model.width, (wrap.scrollLeft + wrap.clientWidth) / k);
      const want = key === 'cut' ? 940 : key.startsWith('spread:') ? 470 : 680;
      const w = Math.min(want, viewR - viewL - 32);
      const src = sourceEl(key);
      const cx = src ? box(src).x + box(src).w / 2 : (viewL + viewR) / 2;
      return { w, left: Math.max(viewL + 16, Math.min(viewR - w - 16, cx - w / 2)) };
    },
    [model.width, sourceEl, box]
  );

  const settle = useCallback((key: string) => {
    const inner = innerRef.current;
    if (!inner) return;
    const reduce = reduceMotion();
    const t = gsap.timeline();
    inner.querySelectorAll<HTMLElement>('[data-to]').forEach((b) => {
      const o = { v: 0 };
      t.to(o, { v: Number(b.dataset.to), duration: reduce ? 0 : 0.7, ease: 'power2.out', onUpdate: () => { b.textContent = Math.round(o.v).toLocaleString('en-US'); } }, 0);
    });
    if (key === 'cut') {
      const svg = inner.querySelector<SVGSVGElement>('.rm-tv-links');
      const tv = svg?.parentElement;
      if (svg && tv) {
        const k = scaleRef.current;
        const tr = tv.getBoundingClientRect();
        const cols = tv.querySelectorAll('.rm-tv-col');
        const x1 = (cols[0].getBoundingClientRect().right - tr.left) / k + 8;
        const x2 = (cols[1].getBoundingClientRect().left - tr.left) / k - 8;
        const midY = (r: DOMRect) => (r.top + r.height / 2 - tr.top) / k;
        let html = '';
        cols[0].querySelectorAll<HTMLElement>('[data-link]').forEach((a) => {
          const b = cols[1].querySelector(`[data-link="${a.dataset.link}"]`);
          if (!b) return;
          const ay = midY([...a.getClientRects()].pop()!);
          const by = midY(b.getClientRects()[0]);
          html += `<path d="M ${x1} ${ay} C ${x1 + 55} ${ay}, ${x2 - 55} ${by}, ${x2} ${by}" fill="none" stroke="#1C1C1C" stroke-width="1.5"/><circle cx="${x1}" cy="${ay}" r="3.5" fill="#1C1C1C"/><circle cx="${x2}" cy="${by}" r="3.5" fill="#1C1C1C"/>`;
        });
        svg.innerHTML = html;
        svg.querySelectorAll('path').forEach((p) => { p.style.strokeDasharray = String(p.getTotalLength()); });
        if (!reduce) {
          t.from(inner.querySelectorAll('.rm-kept'), { backgroundSize: '0% 100%', duration: 0.35, ease: 'power2.out', stagger: 0.08 }, 0.05)
            .from(svg.querySelectorAll('path'), { strokeDashoffset: (_i: number, el: SVGPathElement) => el.getTotalLength(), duration: 0.45, ease: 'power2.inOut', stagger: 0.08 }, 0.2)
            .from(svg.querySelectorAll('circle'), { scale: 0, transformOrigin: '50% 50%', duration: 0.2, stagger: 0.04 }, 0.2)
            .from(inner.querySelectorAll('.rm-dropped'), { backgroundSize: '0% 2px', duration: 0.3, ease: 'power2.out' }, 0.45)
            .from(inner.querySelectorAll('.rm-added'), { backgroundSize: '0% 3px', duration: 0.35, ease: 'power2.out', stagger: 0.12 }, 0.55);
        }
      }
    }
    if (key.startsWith('spread:') && !reduce) {
      t.from(inner.querySelectorAll('.rm-rp'), { opacity: 0, y: 8, duration: 0.3, ease: 'power3.out', stagger: { each: 0.06, ease: 'power1.in' } }, 0.05);
    }
  }, []);

  const openSheet = useCallback(
    (key: string) => {
      const current = sheetRefKey.current;
      if (current === key) return;
      const tl = tlRef.current;
      if (tl && tl.isActive()) tl.pause();
      setHover(null);
      if (!current) {
        pendingRef.current = { mode: 'open', dir: 1 };
        setSheet(key);
        return;
      }
      // stepping along the line: the old stop leaves the way you travel, then the new one arrives
      const keys = routeKeys(model);
      const dir = keys.indexOf(key) >= keys.indexOf(current) ? 1 : -1;
      sheetTlRef.current?.progress(1).kill();
      if (reduceMotion()) {
        pendingRef.current = { mode: 'step', dir };
        setSheet(key);
        return;
      }
      sheetTlRef.current = gsap.timeline().to(innerRef.current, { opacity: 0, x: -24 * dir, filter: 'blur(2px)', duration: 0.14, ease: 'power1.in' }).call(() => {
        pendingRef.current = { mode: 'step', dir };
        setSheet(key);
      });
    },
    [model]
  );

  const closeSheet = useCallback(() => {
    const key = sheetRefKey.current;
    const sheetEl = sheetRef.current;
    if (!key || !sheetEl) return;
    const src = sourceEl(key);
    sheetTlRef.current?.progress(1).kill();
    const done = () => {
      setSheet(null);
      (src?.closest('[tabindex]') as HTMLElement | null)?.focus({ preventScroll: true });
    };
    if (reduceMotion() || !src) {
      sheetTlRef.current = gsap.timeline({ onComplete: done }).to([sheetEl, scrimRef.current], { opacity: 0, duration: 0.12 });
      return;
    }
    const dst = box(sheetEl);
    const b = box(src);
    sheetTlRef.current = gsap
      .timeline({ onComplete: done })
      .to(innerRef.current, { opacity: 0, duration: 0.1 })
      .to(sheetEl, { x: b.x - dst.x, y: b.y - dst.y, scaleX: b.w / dst.w, scaleY: b.h / dst.h, opacity: 0, duration: 0.3, ease: 'power2.inOut' }, 0.04)
      .to(scrimRef.current, { opacity: 0, duration: 0.25 }, 0.04);
  }, [sourceEl, box]);

  /* Vigie: during a replay it rides the time axis; at rest it waits in its dock with moves,
     and a move flies it to the sheet it opens. Only one of the two is ever visible. */
  const vigieHome = useRef<() => void>(() => {});
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => {
      const tl = tlRef.current;
      setPlaying(Boolean(tl && !tl.paused() && tl.progress() < 1));
    }, 250);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    if (!sheet) vigieHome.current();
  }, [sheet]);
  const vigieMoves: VigieMove[] = [
    ...(onOpenMap ? [{ id: 'help', label: t('How to read this'), line: '', mood: 'curious' as VigieMood, stay: true, run: () => (tour.start(), null) }] : []),
    ...(model.annotation.cut
      ? [
          {
            id: 'cut',
            label: t('Show me the cut'),
            line: t('Here the context was cut on the way.'),
            mood: 'twisted' as VigieMood,
            run: () => {
              openSheet('cut');
              return '.rm-sheet';
            },
          },
        ]
      : []),
    ...(model.stops.some((st) => st.id === 'note')
      ? [
          {
            id: 'note',
            label: t('Where did the Note come from?'),
            line: t('The Community Note put the context back.'),
            mood: 'noted' as VigieMood,
            run: () => {
              openSheet('note');
              return '.rm-sheet';
            },
          },
        ]
      : []),
    { id: 'replay', label: t('Replay the journey'), line: '', mood: 'following', stay: true, run: () => (replay(), null) },
  ];

  /* after the sheet's content renders: place it, then animate it in */
  useLayoutEffect(() => {
    const sheetEl = sheetRef.current;
    const pending = pendingRef.current;
    if (!sheet || !sheetEl || !pending) return;
    pendingRef.current = null;
    const reduce = reduceMotion();
    const p = placeFor(sheet);
    if (pending.mode === 'open') {
      gsap.set(sheetEl, { left: p.left, width: p.w, x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1 });
      const dst = box(sheetEl);
      const src = sourceEl(sheet);
      const b = src ? box(src) : dst;
      sheetTlRef.current?.progress(1).kill();
      const t = gsap.timeline();
      if (reduce) {
        t.fromTo(sheetEl, { opacity: 0 }, { opacity: 1, duration: 0.15 }).fromTo(scrimRef.current, { opacity: 0 }, { opacity: 1, duration: 0.15 }, 0);
      } else {
        t.fromTo(sheetEl, { x: b.x - dst.x, y: b.y - dst.y, scaleX: b.w / dst.w, scaleY: b.h / dst.h, opacity: 0.6 }, { x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1, duration: 0.42, ease: 'power3.out' })
          .fromTo(scrimRef.current, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out' }, 0)
          .fromTo(innerRef.current, { opacity: 0, x: 0, filter: 'blur(0px)' }, { opacity: 1, duration: 0.2 }, 0.16);
      }
      t.call(() => settle(sheet), undefined, reduce ? 0.15 : 0.3);
      sheetTlRef.current = t;
      sheetEl.focus({ preventScroll: true });
    } else {
      const t = gsap.timeline();
      if (reduce) {
        gsap.set(sheetEl, { left: p.left, width: p.w });
        gsap.set(innerRef.current, { opacity: 1, x: 0, filter: 'none' });
        settle(sheet);
      } else {
        t.to(sheetEl, { left: p.left, width: p.w, duration: 0.32, ease: 'power3.inOut' }, 0)
          .fromTo(innerRef.current, { opacity: 0, x: 24 * pending.dir, filter: 'blur(2px)' }, { opacity: 1, x: 0, filter: 'blur(0px)', duration: 0.26, ease: 'power3.out' }, 0.06)
          .call(() => settle(sheet), undefined, 0.26);
      }
      sheetTlRef.current = t;
      sheetEl.querySelector<HTMLElement>('.rm-dot.on')?.focus({ preventScroll: true });
    }
  }, [sheet, placeFor, box, sourceEl, settle]);

  /* keyboard: Esc closes, arrows step along the line */
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return closeSheet();
      if (sheet.startsWith('spread:')) return;
      const keys = routeKeys(model);
      const i = keys.indexOf(sheet);
      if (e.key === 'ArrowRight' && keys[i + 1]) openSheet(keys[i + 1]);
      if (e.key === 'ArrowLeft' && keys[i - 1]) openSheet(keys[i - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet, model, openSheet, closeSheet]);

  // a new case starts closed
  useEffect(() => {
    setSheet(null);
    setHover(null);
  }, [model]);

  const onSheetClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    const go = t.closest<HTMLButtonElement>('[data-go]');
    if (go) {
      if (!go.disabled && go.dataset.go) openSheet(go.dataset.go);
      return;
    }
    if (t.closest('[data-close]')) closeSheet();
  };

  const replay = () => {
    if (sheet) closeSheet();
    setHover(null);
    const tl = tlRef.current;
    if (!tl) return;
    if (reduceMotion()) tl.progress(1);
    else tl.restart();
  };

  const cut = model.annotation.cut;
  const cutLeg = model.legs.find((l) => l.kind === 'cut');
  const noteStop = model.stops.find((s) => s.id === 'note');
  const pressKeyHandler = (fn: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fn();
    }
  };
  const H = model.height;
  const W = model.width;
  // the verified link: up from its source on the press line, along under the X line, up into its post
  const verified = verifiedLinkOf(graph.case.id);
  const vLink = (() => {
    const a = verified && model.stops.find((s) => s.id === verified.sourceId);
    const b = verified && model.stops.find((s) => s.id === verified.targetId);
    const xLane = model.lanes.find((l) => l.id === 'x');
    if (!a || !b || !xLane) return null;
    const y = xLane.y + 136;
    const r = 14;
    const dir = b.x >= a.x ? 1 : -1;
    const d = `M ${a.x} ${a.y - 16} L ${a.x} ${y + r} Q ${a.x} ${y} ${a.x + dir * r} ${y} L ${b.x - dir * r} ${y} Q ${b.x} ${y} ${b.x} ${y - r} L ${b.x} ${b.y + 16}`;
    return { d, px: (a.x + b.x) / 2, py: y };
  })();

  return (
    <div className="rm-root">
      <div className="rm-head">
        <div className="rm-title">
          {stories && currentStory && onPickStory ? (
            <h1>
              <CaseTitlePicker value={currentStory} options={stories} onChange={onPickStory} />
            </h1>
          ) : (
            <h1>
              <Title text={model.title} />
            </h1>
          )}
          {!onOpenMap && (
            <div className="rm-sub">
              Follow the story from its first post to the Community Note. Click any stop to open it.
            </div>
          )}
          {onOpenAi && (
            <div className="rm-switch">
              <CaseLayerSwitch active="verified" onVerified={() => {}} onAi={() => onOpenAi()} />
              <VigieDock
                id="case-verified"
                inline
                pinned
                // while the journey plays Vigie stays here and watches it; its face follows the beats
                line={sheet ? t('Here it is. Close the card when you are done.') : t('One story, start to finish.')}
                mood={sheet ? 'following' : playing ? vigieMood : 'inviting'}
                watch={playing ? tokenEl : null}
                moves={vigieMoves}
                compact={Boolean(sheet)}
                onReady={(api) => (vigieHome.current = api.home)}
              />
            </div>
          )}
        </div>
        {onOpenMap ? (
          <button type="button" className="rm-tb primary rm-open-map" onClick={onOpenMap} aria-label={t('Have a look at all the topics')}>
            <MapIcon size={20} strokeWidth={2} aria-hidden="true" />
            <span className="rm-open-map-tip" aria-hidden="true">{t('Have a look at all the topics')}</span>
          </button>
        ) : (
        <div className="rm-total">
          {t('Journey time')}
          <strong>{model.journeyMs != null ? formatGap(model.journeyMs) : '—'}</strong>
          {t(model.platformCount === 1 ? '{n} platform' : '{n} platforms', { n: model.platformCount })}
          {cut ? ` · ${t('1 context cut')}` : ''}
        </div>
        )}
      </div>
      <div className="rm-toolbar">
        <input
          ref={scrubRef}
          className="rm-scrub"
          type="range"
          min={0}
          max={1000}
          defaultValue={1000}
          aria-label={t('Journey progress')}
          onInput={(e) => {
            const tl = tlRef.current;
            if (!tl) return;
            tl.pause();
            tl.progress(Number((e.target as HTMLInputElement).value) / 1000);
          }}
        />
        {!onOpenMap && tour.button}
      </div>

      <div className="rm-canvas">
      {/* what the lines mean, always in the timeline's top-right corner */}
      <div className="rm-legend rm-legend-corner" role="note" aria-label={t('What the lines mean')}>
        <LinkLegend />
      </div>
      <div className="rm-wrap" ref={wrapRef}>
        <div className="rm-sizer" style={{ width: W * scale, height: H * scale }}>
          <div className="rm-stage" ref={stageRef} style={{ width: W, height: H, transform: `scale(${scale})` }}>
            <svg ref={svgRef} className="rm-map" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
              {/* lanes */}
              {model.lanes.map((l) => (
                <g key={l.id}>
                  <line x1={104} y1={l.y} x2={W - 10} y2={l.y} stroke="#ECECE8" strokeWidth={2} />
                  <rect x={6} y={l.y - 12} width={88} height={24} rx={4} fill={l.id === 'note' ? '#12925F' : '#1C1C1C'} />
                  <text x={50} y={l.y + 5} textAnchor="middle" className="rm-lane-sign">
                    {l.sign}
                  </text>
                </g>
              ))}
              {/* axis: one tick per stop */}
              {model.stops.map((s) => (
                <text key={`t:${s.id}`} x={s.x} y={model.axisY + 16} textAnchor="middle" className="rm-axis">
                  {fmtStopTime(s)}
                </text>
              ))}

              {/* the Note's citations */}
              {model.cites.map((c) => (
                <path key={`c:${c.from}`} data-cite className={dimLeg(c.from, 'note') ? 'rm-dim' : ''} d={c.d} fill="none" stroke="#12925F" strokeWidth={3} strokeDasharray="2 7" strokeLinecap="round" />
              ))}
              {noteStop && model.cites.some((c) => c.from === model.stops.find((s) => s.kind === 'telegram')?.id) && (() => {
                const tg = model.stops.find((s) => s.kind === 'telegram')!;
                return (
                  <text data-cite x={(tg.x + noteStop.x) / 2 + 40} y={tg.y - 10} textAnchor="middle" className="rm-cite-lbl">
                    The Community Note cites this Telegram post
                  </text>
                );
              })()}

              {/* stems */}
              {model.stops.map((s) => (
                <line
                  key={`st:${s.id}`}
                  data-stem={s.id}
                  className={dimId(s.id) ? 'rm-dim' : ''}
                  x1={s.x}
                  x2={s.x}
                  y1={s.kind === 'press' ? s.y + 14 : s.y - 14}
                  y2={s.kind === 'press' ? s.y + 22 : s.y - 22}
                  stroke={s.kind === 'note' || s.kind === 'shown' ? '#12925F' : '#1C1C1C'}
                  strokeWidth={1.5}
                />
              ))}

              {/* legs */}
              {model.legs.map((l) => (
                <path
                  key={l.id}
                  data-leg={l.id}
                  className={dimLeg(l.from, l.to) ? 'rm-dim' : ''}
                  d={l.d}
                  fill="none"
                  stroke={l.kind === 'cut' ? EXAGGERATION : l.kind === 'note' ? '#12925F' : FAITHFUL}
                  strokeWidth={l.kind === 'cut' ? 7 : l.kind === 'note' ? (l.from === 'note' ? 9 : 6) : 9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              {/* the link readers verified in What Narro found: the same line, in the colour of their reading, here between its two stops */}
              {vLink && (
                <path data-verified d={vLink.d} fill="none" stroke={VOTE_CATEGORY[verified!.reading].color} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
              )}
              {model.legs.map(
                (l) =>
                  l.pill && (
                    <g key={`p:${l.id}`} data-pill={l.id} className={dimLeg(l.from, l.to) ? 'rm-dim' : ''}>
                      <rect x={l.pill.x - 30} y={l.pill.y - 11} width={60} height={22} rx={11} fill="#fff" stroke={l.kind === 'note' ? '#12925F' : FAITHFUL} strokeWidth={1.5} />
                      <text x={l.pill.x} y={l.pill.y + 5} textAnchor="middle" className={`rm-pill ${l.kind === 'note' ? 'note' : ''}`}>
                        {l.label}
                      </text>
                    </g>
                  )
              )}

              {/* the context cut */}
              {cutLeg?.sign && (
                <g
                  className={`rm-cut ${dimId('cut') ? 'rm-dim' : ''}`}
                  tabIndex={0}
                  role="button"
                  aria-label={`Context cut, ${cutLeg.label}. Open the comparison`}
                  onClick={() => openSheet('cut')}
                  onKeyDown={pressKeyHandler(() => openSheet('cut'))}
                  onMouseEnter={() => setHover('cut')}
                  onMouseLeave={() => setHover(null)}
                >
                  <g data-cutsign transform={`translate(${cutLeg.sign.x},${cutLeg.sign.y})`}>
                    <rect x={-84} y={-15} width={168} height={30} rx={4} fill={EXAGGERATION} />
                    <text x={0} y={5} textAnchor="middle" className="rm-cut-txt">
                      ✂ CONTEXT CUT · {cutLeg.label}
                    </text>
                    <text data-cuthint x={92} y={5} className="rm-cut-hint">
                      Compare ›
                    </text>
                  </g>
                </g>
              )}

              {/* reactions */}
              {model.spreads.map((sp) => {
                const s = model.stops.find((st) => st.id === sp.stopId)!;
                const bx = s.x + 8;
                const pillW = 148;
                return (
                  <g
                    key={`sp:${sp.stopId}`}
                    data-spread={sp.stopId}
                    className={`rm-spread ${dimId(sp.stopId) ? 'rm-dim' : ''}`}
                    tabIndex={0}
                    role="button"
                    aria-label={t('Show {n} quotes & replies to {name}', {
                      n: fmtCompact(sp.realTotal),
                      name: s.name,
                    })}
                    onClick={() => openSheet(`spread:${sp.stopId}`)}
                    onKeyDown={pressKeyHandler(() => openSheet(`spread:${sp.stopId}`))}
                  >
                    {sp.avatars.map((a, i) => {
                      const ax = s.x + (i + 0.5) * 24 + 4;
                      const ay = s.y + 46 + (i % 2) * 14;
                      return (
                        <g key={i}>
                          <line className="rm-fan-l" x1={s.x} y1={s.y + 14} x2={ax} y2={ay - 11} stroke="#9C9C97" strokeWidth={1.5} />
                          <g className="rm-fan-a">
                            <circle cx={ax} cy={ay} r={11} fill="#fff" stroke="#9C9C97" strokeWidth={1.5} />
                            <text x={ax} y={ay + 4} textAnchor="middle" className="rm-fan-txt">
                              {a}
                            </text>
                          </g>
                        </g>
                      );
                    })}
                    <g className="rm-fan-b">
                      <rect className="rm-btnbg" x={bx} y={s.y + 74} width={pillW} height={30} rx={15} fill="#fff" stroke="#1C1C1C" strokeWidth={1.5} />
                      <text x={bx + pillW / 2} y={s.y + 94} textAnchor="middle" className="rm-fan-btn">
                        <tspan fontWeight={700} fontSize={15}>
                          {fmtCompact(sp.realTotal)}
                        </tspan>{' '}
                        {t('quotes & replies')}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* stations */}
              {model.stops.map((s) => {
                const green = s.kind === 'note' || s.kind === 'shown';
                return (
                  <g
                    key={`s:${s.id}`}
                    data-station={s.id}
                    className={`rm-st ${dimId(s.id) ? 'rm-dim' : ''}`}
                    onClick={() => openSheet(s.id)}
                    onMouseEnter={() => setHover(s.id)}
                    onMouseLeave={() => setHover(null)}
                  >
                    <g className="rm-st-dot">
                      {s.kind === 'shown' ? (
                        <>
                          <circle cx={s.x} cy={s.y} r={14} fill="#12925F" />
                          <path d={`M ${s.x - 7} ${s.y} l 5 5 l 9 -10`} stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                        </>
                      ) : s.noted ? (
                        <circle cx={s.x} cy={s.y} r={14} fill="#1C1C1C" />
                      ) : (
                        <circle cx={s.x} cy={s.y} r={green ? 12 : 14} fill="#fff" stroke={green ? '#12925F' : '#1C1C1C'} strokeWidth={4} />
                      )}
                    </g>
                  </g>
                );
              })}

              {/* the playhead and the travelling story */}
              <g data-token ref={setTokenEl}>
                <circle r={11} fill="#1C1C1C" stroke="#fff" strokeWidth={3} />
              </g>
              <g data-now>
                <line x1={0} y1={14} x2={0} y2={model.axisY - 4} stroke="#1C1C1C" strokeWidth={1} strokeDasharray="3 4" opacity={0.5} />
                <rect x={-52} y={model.axisY - 4} width={104} height={22} rx={4} fill="#1C1C1C" />
                <text data-clock x={0} y={model.axisY + 12} textAnchor="middle" className="rm-clock" />
              </g>
            </svg>

            {vLink && verified && (
              <button
                type="button"
                data-verified
                className="rm-verified-pill"
                style={{ left: vLink.px, top: vLink.py, ['--vc' as string]: VOTE_CATEGORY[verified.reading].color }}
                onClick={() => onOpenAi?.(verified.linkId)}
                disabled={!onOpenAi}
                aria-label={t('Verified by {n} readers. Open this link in What Narro found', { n: verified.readers })}
              >
                <BadgeCheck size={15} strokeWidth={2.4} aria-hidden="true" />
                {t('Verified by {n} readers', { n: verified.readers })}
              </button>
            )}
            {model.stops.map((s) => (
              <StopCard key={s.id} model={model} stop={s} dim={dimId(s.id)} onOpen={openSheet} onHover={setHover} />
            ))}


            {cut && (
              <div className="rm-chip" data-chip>
                <span className="c1">{cut.chips.before}</span>
                <span className="c2">{cut.chips.after}</span>
                <span className="c3">{cut.chips.noted}</span>
              </div>
            )}

            {sheet && (
              <>
                <div className="rm-scrim" ref={scrimRef} onClick={closeSheet} style={{ width: W, height: H }} />
                <div
                  ref={sheetRef}
                  className={`rm-sheet ${sheet === 'cut' ? 'cut' : sheet === 'note' || sheet === 'shown' ? 'note' : ''}`}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="rm-sheet-title"
                  tabIndex={-1}
                  style={{ maxHeight: H - 60 }}
                  onClick={onSheetClick}
                >
                  <div ref={innerRef} className="rm-sheet-in">
                    <SheetContent model={model} sheetKey={sheet} />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      </div>
      {tour.layer}
    </div>
  );
}
