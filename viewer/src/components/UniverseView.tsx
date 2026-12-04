import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import {
  buildEcosystem,
  type EcoCase,
  type EcoLayout,
  type EcoModel,
  type EcoNode,
  type EcosystemFile,
  type Finding,
} from '../universe/ecosystem';
import { formatGap } from '../routemap/buildRoute';
import { fmtMs } from './routemap/format';
import type { CaseGraph } from '../types';
import type { AiUserSubmission } from '../aifield/types';
import { AiFieldView } from './aifield/AiFieldView';
import './routemap/routemap.css';
import './universe.css';
import { useTour, type TourStep } from './tour/Tour';
import { HERO_CASE_ID } from '../caseAnnotations';
import { Vigie, type VigieMood } from './mascot/Vigie';
import { assetUrl } from '../assetUrl';
import { VigieDock, type VigieMove } from './vigie/VigieDock';
import { useLang, useT, useTitleTranslator, type T } from '../i18n/i18n';
import { Title } from '../i18n/PostTranslation';

export type MapLens = 'network' | 'ai';

export interface UniverseViewProps {
  availableFiles: string[];
  onSelectCase: (file: string) => void;
  lens: MapLens;
  onLensChange: (lens: MapLens) => void;
  userSubmissions: AiUserSubmission[];
  onAddSubmission: (sub: AiUserSubmission) => void;
  onRemoveSubmission: (id: string) => void;
  onOpenAiCase: (caseId: string, signalId?: string) => void;
  onOpenSwitchboard: () => void;
  /** Observatory: render the search (and, while the map is shown, its help and legend) in this element instead */
  toolsSlot?: HTMLElement | null;
  /** Observatory: the map is kept mounted but out of sight while a story is open */
  hidden?: boolean;
  /** Observatory: the stories the map was built from, for the hot-topics list */
  onCases?: (cases: EcoCase[]) => void;
  /** Observatory: a story chosen in the search opens it, instead of only lighting it on the map */
  onOpenStory?: (caseId: string) => void;
  /** Observatory: the story under the pointer in the hot-topics list, lit on the map */
  hoverStory?: string | null;
  /** Observatory: a source or account was chosen in the search; bring the map back into view */
  onShowMap?: () => void;
  /** Observatory: leave out the map's title and totals */
  hideHeader?: boolean;
  /** Observatory: leave out the "Three things to notice" panel */
  hideFindings?: boolean;
  /** Observatory: the story the reader left for the map, with the way back to it */
  backTo?: { title: string; onBack: () => void } | null;
}

type Box = { x: number; y: number; w: number; h: number };
type P = { x: number; y: number };
type Focus = { kind: 'case' | 'node' | 'finding'; id: string } | null;

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const viewsText = (v: number) => `${v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : v}`;
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const NETWORK_TOUR: TourStep[] = [
  { target: `[data-pin="${HERO_CASE_ID}"]`, title: 'Each picture is one story', body: 'A misleading post that later got a Community Note. The grey cloud around it is everyone who shared or answered it.' },
  { target: '.eco-findings', title: 'Start with these facts', body: 'Click one and the map lights up the accounts behind it. Click a story’s picture to open it.' },
  { target: '.uv-toolbar .gv-seg', title: 'Two ways to look', body: 'Network: who spread what. Narro AI: the links Narro found between posts.' },
];
const SHOWN_FINDINGS = ['recurring', 'speed', 'cut'];
const PANEL = 316;

/** A safe viewBox framing `b` inside the available viewport, never inverting on small screens. */
function frame(b: Box, size: { w: number; h: number }, opts: { leftInset?: number; rightInset?: number } = {}): Box {
  const W = Math.max(240, size.w || 1200);
  const H = Math.max(240, size.h || 700);
  const narrow = W < 900;
  const leftInset = narrow ? 0 : (opts.leftInset ?? PANEL);
  const rightInset = narrow ? 0 : (opts.rightInset ?? 0);
  const availW = Math.max(120, W - leftInset - rightInset - 32);
  const availH = Math.max(120, H - 32);
  const bw = Math.max(1, b.w);
  const bh = Math.max(1, b.h);
  const s = Math.max(0.05, Math.min(availW / bw, availH / bh));
  return {
    x: b.x - (leftInset + (availW + 32 - bw * s) / 2) / s,
    y: b.y - (H - bh * s) / 2 / s,
    w: W / s,
    h: H / s,
  };
}

/** Hide labels that would collide: story titles first, then labels in priority order. */
function declutter(svg: SVGSVGElement | null) {
  if (!svg) return;
  const placed: DOMRect[] = [];
  const hits = (r: DOMRect) => placed.some((q) => r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom);
  svg.querySelectorAll<SVGTextElement>('.eco-pin-title').forEach((t) => {
    const r = t.getBoundingClientRect();
    if (r.width) placed.push(r);
  });
  const lbls = Array.from(svg.querySelectorAll<SVGTextElement>('.eco-lbl'));
  lbls.forEach((t) => t.classList.remove('eco-hide'));
  const rects = lbls.map((t) => t.getBoundingClientRect());
  lbls.forEach((t, i) => {
    const r = rects[i];
    if (!r.width) return;
    if (hits(r)) t.classList.add('eco-hide');
    else placed.push(r);
  });
}

function boundsOf(pts: P[], extraTop = 0): Box {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys) - extraTop;
  return { x, y, w: Math.max(...xs) - x || 1, h: Math.max(...ys) - y || 1 };
}


function roleText(n: EcoNode, cases: EcoCase[], t: T, titleOf: (s: string) => string): string {
  const parts: string[] = [];
  const title = (id: string) => titleOf(cases.find((c) => c.id === id)?.title ?? id);
  if (n.noted) parts.push(t('Posted the noted claim in “{s}”', { s: short(title(n.home), 40) }));
  if (n.origin) parts.push(t('Started the chain in “{s}”', { s: short(title(n.home), 40) }));
  if (n.notesBacked) parts.push(t(n.notesBacked === 1 ? 'Cited by {n} Community Note' : 'Cited by {n} Community Notes', { n: n.notesBacked }));
  if (n.interchange) parts.push(t('In {n} stories', { n: n.cases.length }));
  else if (n.recurring) parts.push(t('Appears in {n} stories', { n: n.cases.length }));
  if (!parts.length) parts.push(t(n.kind === 'web' ? 'Linked in “{s}”' : 'Quoted or replied in “{s}”', { s: short(title(n.home), 40) }));
  return parts.join(' · ');
}

function transferPath(a: P, b: P): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(48, len * 0.16);
  const cx = mx - (dy / len) * bend;
  const cy = my + (dx / len) * bend;
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

/* shape tells the kind; double-ringed marks highlight recurring Interchange Hubs ("Correspondances") */
function Mark({ n }: { n: EcoNode }) {
  const r = n.r;
  if (n.synthetic) return <circle r={r} className="m-synth-node" />;
  if (n.kind === 'web') {
    return (
      <>
        {n.interchange && <rect x={-r - 4} y={-r - 4} width={(r + 4) * 2} height={(r + 4) * 2} rx={3} className="m-hub-ring note" />}
        <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={1.5} className={n.noteSource ? 'm-src note' : 'm-src'} />
      </>
    );
  }
  if (n.kind === 'telegram') {
    return (
      <>
        {n.interchange && <circle r={r + 5} className="m-hub-ring" />}
        <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={1} transform="rotate(45)" className="m-tg" />
      </>
    );
  }
  if (n.interchange) {
    return (
      <>
        <circle r={r + 5} className="m-hub-ring" />
        <circle r={r} className={n.noted ? 'm-noted' : n.public ? (n.origin ? 'm-public origin' : 'm-public') : 'm-private'} />
      </>
    );
  }
  if (n.noted) return <circle r={r} className="m-noted" />;
  if (!n.public) return <circle r={r} className="m-private" />;
  return <circle r={r} className={n.origin ? 'm-public origin' : 'm-public'} />;
}

export function UniverseView({
  availableFiles,
  onSelectCase,
  lens,
  onLensChange,
  userSubmissions,
  onAddSubmission,
  onRemoveSubmission,
  onOpenAiCase,
  onOpenSwitchboard,
  toolsSlot = null,
  hidden = false,
  onCases,
  onOpenStory,
  hoverStory = null,
  onShowMap,
  hideHeader = false,
  hideFindings = false,
  backTo = null,
}: UniverseViewProps) {
  const t = useT();
  const { lang } = useLang();
  const titleOf = useTitleTranslator();
  const [eco, setEco] = useState<EcosystemFile | null>(null);
  const [graphs, setGraphs] = useState<{ file: string; graph: CaseGraph }[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const [hover, setHover] = useState<Focus>(null);
  const [focus, setFocus] = useState<Focus>(null);
  const [card, setCard] = useState<{ x: number; y: number } | null>(null);
  const [caption, setCaption] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [show, setShow] = useState({ public: true, private: true, sources: true, hubs: true, synthetic: false });
  const [keyOpen, setKeyOpen] = useState(false);

  // Search combobox state
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  // Findings collapse state (auto-collapses on narrow viewports)
  const [collapsed, setCollapsed] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 960 : false));

  const [brokenThumbs, setBrokenThumbs] = useState<Set<string>>(() => new Set());

  const wrapRef = useRef<HTMLDivElement>(null);
  const wrapSizeRef = useRef<{ w: number; h: number }>({ w: 1200, h: 700 });
  const svgRef = useRef<SVGSVGElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const posRef = useRef<Map<string, P>>(new Map());
  const pinRef = useRef<Map<string, P>>(new Map());
  const viewRef = useRef<Box>({ x: 0, y: 0, w: 1000, h: 700 });
  const fitWRef = useRef(1000);
  const animRef = useRef<gsap.core.Timeline | null>(null);
  const cameraTweenRef = useRef<gsap.core.Tween | null>(null);
  const touched = useRef(false);
  const declutterTimer = useRef<number | null>(null);
  const invRef = useRef(1);
  const collapsedInitRef = useRef<boolean>(typeof window !== 'undefined' ? window.innerWidth < 960 : false);

  // Cached SVG element collections to prevent per-frame querySelectorAll thrashing
  const nodeElsRef = useRef<SVGGElement[]>([]);
  const linkElsRef = useRef<SVGLineElement[]>([]);
  const pinElsRef = useRef<SVGGElement[]>([]);
  const routeElsRef = useRef<SVGPathElement[]>([]);
  const arcElsRef = useRef<SVGPathElement[]>([]);

  useEffect(() => {
    let live = true;
    setLoadError(false);
    fetch(assetUrl('/exports/ecosystem.json'))
      .then((r) => {
        if (!r.ok) throw new Error('missing');
        return r.json() as Promise<EcosystemFile>;
      })
      .then((data) => live && setEco(data))
      .catch(() => {
        if (live) {
          setEco(null);
          setLoadError(true);
        }
      });
    return () => {
      live = false;
    };
  }, [retryNonce]);

  useEffect(() => {
    if (!availableFiles.length) return;
    let live = true;
    Promise.all(
      availableFiles.map((file) =>
        fetch(assetUrl(`/exports/${file}`))
          .then((r) => (r.ok ? r.json() : null))
          .then((graph: CaseGraph | null) => (graph ? { file, graph } : null))
          .catch(() => null)
      )
    ).then((list) => {
      if (!live) return;
      const valid = list.filter((g): g is { file: string; graph: CaseGraph } => g !== null);
      setGraphs(valid);
      if (!valid.length) setLoadError(true);
    });
    return () => {
      live = false;
    };
  }, [availableFiles, retryNonce]);

  const model = useMemo<EcoModel | null>(() => (eco && graphs.length ? buildEcosystem(eco, graphs) : null), [eco, graphs]);
  const caseById = useMemo(() => new Map((model?.cases ?? []).map((c) => [c.id, c])), [model]);
  useEffect(() => {
    if (model) onCases?.(model.cases);
  }, [model, onCases]);
  // a story hovered in the Observatory's list is lit on the map, as if the pointer were on its pin
  useEffect(() => {
    if (hoverStory) setHover({ kind: 'case', id: hoverStory });
    else setHover((h) => (h?.kind === 'case' ? null : h));
  }, [hoverStory]);

  // Clear stale selection/card when switching top lenses
  useEffect(() => {
    setHover(null);
    setFocus(null);
    setCard(null);
    setCaption(null);
  }, [lens]);

  // Observe container dimensions (eliminates svg.getBoundingClientRect in setView)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const updateSize = (w: number, h: number) => {
      wrapSizeRef.current = { w, h };
      const narrow = window.innerWidth < 960;
      if (narrow !== collapsedInitRef.current) {
        collapsedInitRef.current = narrow;
        if (narrow) setCollapsed(true);
      }
    };
    updateSize(el.clientWidth || 1200, el.clientHeight || 700);
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) updateSize(rect.width, rect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [lens, model]);

  // Vigie guides the map: it reacts to the finding or story under the pointer
  const vigieOn = hover ?? focus;
  const FINDING_MOOD: Record<string, VigieMood> = { cut: 'twisted', speed: 'noted', sources: 'noted', synthetic: 'following', recurring: 'following' };
  const FINDING_LINE: Record<string, string> = {
    recurring: 'Double rings mark accounts that spread several stories.',
    sources: 'Community Notes lean on these shared sources.',
    speed: 'How long the Note took to catch up.',
    reach: 'The largest audience behind a noted post.',
    cut: 'Context dropped crossing from Telegram to X.',
    private: 'Small X accounts stay unnamed dots.',
    synthetic: 'Hollow dots show scale only — excluded from findings.',
  };
  const hoverCase = hover?.kind === 'case' ? caseById.get(hover.id) : undefined;

  const vigieMood: VigieMood = useMemo(() => {
    if (vigieOn?.kind === 'finding') return FINDING_MOOD[vigieOn.id] ?? 'curious';
    if (focus?.kind === 'case' && !hover) return 'following';
    return 'curious';
  }, [vigieOn, focus, hover]);

  const vigieLine = useMemo(() => {
    if (hover?.kind === 'finding') return t(FINDING_LINE[hover.id] ?? 'This part lights up on the map.');
    if (hoverCase) return t('{s}. Click to follow it.', { s: titleOf(hoverCase.title) });
    return caption ? t('{s}. Click any story’s picture to follow another.', { s: titleOf(caption) }) : t('Click a story’s picture to follow how it spread.');
  }, [hoverCase, hover, caption, t, titleOf]);

  const vigieWatch =
    lens === 'network' && hover?.kind === 'case'
      ? wrapRef.current?.querySelector<HTMLElement>(`[data-pin="${CSS.escape(hover.id)}"]`) ?? null
      : null;

  /* what is lit: a story's whole crowd, a node and its links, or a finding's nodes */
  const active = hover ?? focus;
  const lit = useMemo(() => {
    if (!model || !active) return null;
    if (active.kind === 'case') return new Set(model.nodes.filter((n) => n.cases.includes(active.id)).map((n) => n.id));
    if (active.kind === 'node') return new Set([active.id, ...(model.neighbors.get(active.id) ?? [])]);
    return new Set(model.findings.find((x) => x.id === active.id)?.ids ?? []);
  }, [model, active]);
  const litCases = useMemo(() => {
    if (!model || !active) return null;
    if (active.kind === 'case') return new Set([active.id]);
    if (active.kind === 'node') return new Set(model.byId.get(active.id)?.cases ?? []);
    return new Set(model.findings.find((x) => x.id === active.id)?.cases ?? []);
  }, [model, active]);
  const routeCases = useMemo<EcoCase[]>(() => {
    if (!model || !active) return [];
    if (active.kind === 'case') return [caseById.get(active.id)].filter((c): c is EcoCase => Boolean(c));
    if (active.kind === 'finding' && ['speed', 'cut', 'reach'].includes(active.id))
      return [...(litCases ?? [])].map((id) => caseById.get(id)).filter((c): c is EcoCase => Boolean(c));
    return [];
  }, [model, active, caseById, litCases]);

  const drawRoutes = useCallback(() => {
    const pos = posRef.current;
    routeElsRef.current.forEach((p) => {
      const ids = p.dataset.route;
      if (!ids) return;
      const pts = ids.split(',').map((id) => pos.get(id)).filter((q): q is P => Boolean(q));
      p.setAttribute('d', pts.length < 2 ? '' : `M ${pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' L ')}`);
    });
  }, []);

  const drawTransfers = useCallback(() => {
    const pos = posRef.current;
    const pins = pinRef.current;
    arcElsRef.current.forEach((p) => {
      const hubId = p.dataset.hub;
      const caseId = p.dataset.case;
      if (!hubId || !caseId) return;
      const a = pos.get(hubId);
      const pin = pins.get(caseId);
      if (!a || !pin) return;
      p.setAttribute('d', transferPath(a, { x: pin.x, y: pin.y - 40 }));
    });
  }, []);

  const apply = useCallback(
    (pos: Map<string, P>, pins: Map<string, P>) => {
      posRef.current = pos;
      pinRef.current = pins;
      nodeElsRef.current.forEach((g) => {
        const p = pos.get(g.dataset.node!);
        if (p) g.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`);
      });
      linkElsRef.current.forEach((l) => {
        const [a, b] = l.dataset.link!.split('|');
        const pa = pos.get(a);
        const pb = pos.get(b);
        if (!pa || !pb) return;
        l.setAttribute('x1', pa.x.toFixed(1));
        l.setAttribute('y1', pa.y.toFixed(1));
        l.setAttribute('x2', pb.x.toFixed(1));
        l.setAttribute('y2', pb.y.toFixed(1));
      });
      pinElsRef.current.forEach((g) => {
        const p = pins.get(g.dataset.pin!);
        if (p) g.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`);
      });
      drawRoutes();
      drawTransfers();
    },
    [drawRoutes, drawTransfers]
  );

  const setView = useCallback((b: Box) => {
    viewRef.current = b;
    const svg = svgRef.current;
    svg?.setAttribute('viewBox', `${b.x} ${b.y} ${b.w} ${b.h}`);
    if (svg) {
      const r = wrapSizeRef.current;
      const s = r.w > 0 ? Math.min(r.w / Math.max(1, b.w), r.h / Math.max(1, b.h)) : 1;
      const inv = Math.max(1, Math.min(4.5, 0.92 / Math.max(0.05, s)));
      if (Math.abs(inv - invRef.current) > 0.02) {
        invRef.current = inv;
        svg.style.setProperty('--inv', inv.toFixed(2));
      }
    }
    setZoomed(b.w < fitWRef.current * 0.55);
    if (declutterTimer.current) window.clearTimeout(declutterTimer.current);
    declutterTimer.current = window.setTimeout(() => declutter(svgRef.current), 140);
  }, []);

  const cancelCamera = useCallback(() => {
    cameraTweenRef.current?.kill();
    cameraTweenRef.current = null;
    animRef.current?.kill();
    animRef.current = null;
  }, []);

  const camera = useCallback(
    (to: Box, duration = 0.6) => {
      cameraTweenRef.current?.kill();
      const v0 = { ...viewRef.current };
      const k = { t: 0 };
      const tw = gsap.to(k, {
        t: 1,
        duration: reduceMotion() ? 0 : duration,
        ease: 'power3.inOut',
        onUpdate: () => setView({ x: v0.x + (to.x - v0.x) * k.t, y: v0.y + (to.y - v0.y) * k.t, w: v0.w + (to.w - v0.w) * k.t, h: v0.h + (to.h - v0.h) * k.t }),
      });
      cameraTweenRef.current = tw;
      return tw;
    },
    [setView]
  );

  const travel = useCallback(
    (target: EcoLayout, opts: { from?: Map<string, P>; fromPins?: Map<string, P>; duration?: number } = {}) => {
      const from = opts.from ?? new Map(posRef.current);
      const fromPins = opts.fromPins ?? new Map(pinRef.current);
      const toPins = new Map(target.hulls.map((h) => [h.id, h.pin]));
      cancelCamera();
      const k = { t: 0 };
      const v0 = { ...viewRef.current };
      const v1 = frame(target.bounds, wrapSizeRef.current);
      fitWRef.current = v1.w;
      const lerp = (a: P | undefined, b: P, t: number) => (a ? { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } : b);
      const step = () => {
        const pos = new Map<string, P>();
        target.pos.forEach((p, id) => pos.set(id, lerp(from.get(id), p, k.t)));
        const pins = new Map<string, P>();
        toPins.forEach((p, id) => pins.set(id, lerp(fromPins.get(id), p, k.t)));
        apply(pos, pins);
        setView({ x: v0.x + (v1.x - v0.x) * k.t, y: v0.y + (v1.y - v0.y) * k.t, w: v0.w + (v1.w - v0.w) * k.t, h: v0.h + (v1.h - v0.h) * k.t });
      };
      const tl = gsap.timeline().to(k, { t: 1, duration: reduceMotion() ? 0 : (opts.duration ?? 1), ease: 'power3.inOut', onUpdate: step, onComplete: step });
      animRef.current = tl;
      return tl;
    },
    [apply, cancelCamera, setView]
  );

  // Cache SVG elements whenever model or network lens mounts
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || !model || lens !== 'network') {
      nodeElsRef.current = [];
      linkElsRef.current = [];
      pinElsRef.current = [];
      routeElsRef.current = [];
      arcElsRef.current = [];
      return;
    }
    nodeElsRef.current = Array.from(svg.querySelectorAll<SVGGElement>('[data-node]'));
    linkElsRef.current = Array.from(svg.querySelectorAll<SVGLineElement>('[data-link]'));
    pinElsRef.current = Array.from(svg.querySelectorAll<SVGGElement>('[data-pin]'));
    arcElsRef.current = Array.from(svg.querySelectorAll<SVGPathElement>('[data-hub]'));
    routeElsRef.current = Array.from(svg.querySelectorAll<SVGPathElement>('[data-route]'));
  }, [model, lens]);

  // Refresh route path refs when lit routeCases change
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || lens !== 'network') return;
    routeElsRef.current = Array.from(svg.querySelectorAll<SVGPathElement>('[data-route]'));
    drawRoutes();
    if (reduceMotion()) return;
    svg.querySelectorAll<SVGPathElement>('.eco-route-main').forEach((p) => {
      const L = p.getTotalLength();
      if (L) gsap.fromTo(p, { strokeDasharray: L, strokeDashoffset: L }, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' });
    });
  }, [routeCases, lens, drawRoutes]);

  /* opening choreography in Network lens: crowds gather out of pins, hero story lights up */
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!model || !svg || lens !== 'network') return;
    const net = model.network;
    const v = frame(net.bounds, wrapSizeRef.current);
    fitWRef.current = v.w;
    setView(v);
    const pins = new Map(net.hulls.map((h) => [h.id, h.pin]));
    const hero = model.cases.find((c) => c.hero);
    const tell = () => {
      if (!hero || touched.current) return;
      setFocus({ kind: 'case', id: hero.id });
      setCaption(hero.title);
    };
    const release = () => {
      if (touched.current) return;
      setFocus(null);
      setCaption(null);
    };
    if (reduceMotion()) {
      apply(net.pos, pins);
      tell();
      return;
    }
    const start = new Map<string, P>();
    model.nodes.forEach((n) => {
      const c = pins.get(n.home) ?? { x: 0, y: 0 };
      start.set(n.id, { x: c.x, y: c.y + 80 });
    });
    apply(start, pins);
    const ctx = gsap.context(() => {
      gsap
        .timeline()
        .from('.eco-pin', { opacity: 0, y: 8, duration: 0.4, stagger: 0.05, ease: 'power3.out' }, 0)
        .add(travel(net, { from: start, fromPins: pins, duration: 1.35 }), 0.1)
        .from('.eco-links', { opacity: 0, duration: 0.6 }, 0.45)
        .from('.eco-transfers', { opacity: 0, duration: 0.6 }, 0.75)
        .from('.eco-hull', { opacity: 0, duration: 0.7 }, 0.95)
        .from(hideFindings ? [] : '.eco-findings', { opacity: 0, x: -12, duration: 0.45, ease: 'power3.out' }, 1.1)
        .call(tell, undefined, 1.65)
        .call(release, undefined, 6.2);
    }, svg.parentElement!);
    return () => ctx.revert();
  }, [model, lens, apply, setView, travel]);

  /* wheel zoom, 1-finger pan, and 2-finger touch pinch-to-zoom */
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || lens !== 'network') return;
    const toSvg = (cx: number, cy: number) => {
      const r = svg.getBoundingClientRect();
      const v = viewRef.current;
      const s = Math.max(v.w / Math.max(1, r.width), v.h / Math.max(1, r.height));
      return { x: v.x - (r.width * s - v.w) / 2 + (cx - r.left) * s, y: v.y - (r.height * s - v.h) / 2 + (cy - r.top) * s, s };
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      touched.current = true;
      cancelCamera();
      setCard(null);
      const p = toSvg(e.clientX, e.clientY);
      const v = viewRef.current;
      const maxW = Math.max(fitWRef.current * 1.8, 3600);
      const w = Math.max(240, Math.min(maxW, v.w * Math.exp(e.deltaY * 0.0015)));
      const h = (v.h * w) / v.w;
      setView({ x: p.x - ((p.x - v.x) * w) / v.w, y: p.y - ((p.y - v.y) * h) / v.h, w, h });
    };

    const pointers = new Map<number, P>();
    let drag: { x: number; y: number; v: Box; s: number } | null = null;
    let pinch: { dist: number; mid: P; v: Box; svgMid: P } | null = null;

    const startPinch = () => {
      const pts = Array.from(pointers.values());
      if (pts.length < 2) return;
      const [a, b] = pts;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const dist = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
      const svgMid = toSvg(mid.x, mid.y);
      pinch = { dist, mid, v: { ...viewRef.current }, svgMid: { x: svgMid.x, y: svgMid.y } };
      drag = null;
    };

    const onDown = (e: PointerEvent) => {
      if ((e.target as Element).closest('[data-node],[data-pin]')) return;
      cancelCamera();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        svg.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic events may lack pointer capture
      }
      if (pointers.size === 1) {
        drag = { x: e.clientX, y: e.clientY, v: { ...viewRef.current }, s: toSvg(e.clientX, e.clientY).s };
        svg.classList.add('gv-grabbing');
      } else if (pointers.size === 2) {
        startPinch();
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size >= 2 && pinch) {
        const [a, b] = Array.from(pointers.values());
        const dist = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
        const ratio = pinch.dist / dist;
        const maxW = Math.max(fitWRef.current * 1.8, 3600);
        const w = Math.max(240, Math.min(maxW, pinch.v.w * ratio));
        const h = (pinch.v.h * w) / pinch.v.w;
        touched.current = true;
        setCard(null);
        setView({
          x: pinch.svgMid.x - ((pinch.svgMid.x - pinch.v.x) * w) / pinch.v.w,
          y: pinch.svgMid.y - ((pinch.svgMid.y - pinch.v.y) * h) / pinch.v.h,
          w,
          h,
        });
        return;
      }
      if (!drag) return;
      const dx = (e.clientX - drag.x) * drag.s;
      const dy = (e.clientY - drag.y) * drag.s;
      if (Math.abs(dx) + Math.abs(dy) > 3) {
        touched.current = true;
        setCard(null);
      }
      setView({ ...drag.v, x: drag.v.x - dx, y: drag.v.y - dy });
    };

    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 1) {
        const [rem] = Array.from(pointers.values());
        pinch = null;
        drag = { x: rem.x, y: rem.y, v: { ...viewRef.current }, s: toSvg(rem.x, rem.y).s };
      } else {
        drag = null;
        pinch = null;
        svg.classList.remove('gv-grabbing');
      }
    };

    svg.addEventListener('wheel', onWheel, { passive: false });
    svg.addEventListener('pointerdown', onDown);
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', onUp);
    svg.addEventListener('lostpointercapture', onUp);
    return () => {
      svg.removeEventListener('wheel', onWheel);
      svg.removeEventListener('pointerdown', onDown);
      svg.removeEventListener('pointermove', onMove);
      svg.removeEventListener('pointerup', onUp);
      svg.removeEventListener('pointercancel', onUp);
      svg.removeEventListener('lostpointercapture', onUp);
    };
  }, [model, lens, cancelCamera, setView]);

  const zoomStep = useCallback(
    (factor: number) => {
      const v = viewRef.current;
      const cx = v.x + v.w / 2;
      const cy = v.y + v.h / 2;
      const maxW = Math.max(fitWRef.current * 1.8, 3600);
      const w = Math.max(240, Math.min(maxW, v.w * factor));
      const h = (v.h * w) / v.w;
      touched.current = true;
      setCard(null);
      camera({ x: cx - w / 2, y: cy - h / 2, w, h }, 0.22);
    },
    [camera]
  );

  const fit = useCallback(() => {
    if (!model) return;
    touched.current = true;
    setCard(null);
    setFocus(null);
    camera(frame(model.network.bounds, wrapSizeRef.current), 0.5);
  }, [model, camera]);

  // Global keyboard shortcuts: Escape closes card/focus; + / - / 0 / f control map zoom (when not typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (e.key === 'Escape') {
        if (card) {
          setCard(null);
          setFocus(null);
          lastTriggerRef.current?.focus();
          lastTriggerRef.current = null;
        } else if (focus) {
          setFocus(null);
        }
        return;
      }
      if (typing || lens !== 'network') return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomStep(0.75);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomStep(1.33);
      } else if (e.key === '0' || e.key.toLowerCase() === 'f') {
        e.preventDefault();
        fit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, focus, lens, zoomStep, fit]);

  // Move focus into opened dialog card for keyboard / screen-reader users
  useEffect(() => {
    if (card && cardRef.current) {
      const closeBtn = cardRef.current.querySelector<HTMLButtonElement>('.rm-x');
      closeBtn?.focus({ preventScroll: true });
    }
  }, [card]);

  // Click-outside dismissal for search dropdown
  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  const select = useCallback(
    (f: Focus, anchor?: Element | null) => {
      touched.current = true;
      setCaption(null);
      setFocus(f);
      if (anchor instanceof HTMLElement) lastTriggerRef.current = anchor;
      if (f?.kind === 'case' && model) {
        setCard({ x: -1, y: -1 });
        if (lens === 'network') {
          const pts = model.nodes.filter((n) => n.cases.includes(f.id)).map((n) => posRef.current.get(n.id)).filter((p): p is P => Boolean(p));
          const pin = pinRef.current.get(f.id);
          if (pin) pts.push(pin);
          if (pts.length) camera(frame(boundsOf(pts, 100), wrapSizeRef.current, { rightInset: 380 }), 0.65);
        }
        return;
      }
      if (anchor && wrapRef.current) {
        const w = wrapRef.current.getBoundingClientRect();
        const r = anchor.getBoundingClientRect();
        setCard({ x: r.left + r.width / 2 - w.left, y: r.top + r.height / 2 - w.top });
      } else setCard(null);
    },
    [model, lens, camera]
  );

  const showFinding = useCallback(
    (f: Finding) => {
      select({ kind: 'finding', id: f.id });
      const pts = f.ids.map((id) => posRef.current.get(id)).filter((p): p is P => Boolean(p));
      if (!pts.length) return;
      const b = boundsOf(pts, 60);
      const minW = fitWRef.current * 0.4;
      const grow = Math.max(0, minW - b.w) / 2;
      camera(frame({ x: b.x - grow, y: b.y - grow * 0.5, w: b.w + grow * 2, h: b.h + grow }, wrapSizeRef.current), 0.65);
    },
    [select, camera]
  );

  // Vigie's guided moves: each does what the screen already can, and names where Vigie should fly
  const vigieHome = useRef<() => void>(() => {});
  const networkMoves = useMemo<VigieMove[]>(() => {
    if (!model) return [];
    const out: VigieMove[] = [];
    const cutFinding = model.findings.find((f) => f.id === 'cut');
    const cutCase = model.cases.find((c) => c.cutFrom);
    if (cutFinding && cutCase)
      out.push({
        id: 'cut',
        label: t('Show me the cut'),
        line: t('Here the story lost its context, crossing from Telegram to X.'),
        mood: 'twisted',
        run: () => {
          showFinding(cutFinding);
          return `[data-pin="${CSS.escape(cutCase.id)}"]`;
        },
      });
    if (caseById.has(HERO_CASE_ID))
      out.push({
        id: 'hero',
        label: t('Follow one story'),
        line: t('Start with this one. Open it to follow every stop.'),
        mood: 'inviting',
        run: () => {
          select({ kind: 'case', id: HERO_CASE_ID });
          return '.gv-card';
        },
      });
    const recurring = model.findings.find((f) => f.id === 'recurring');
    if (recurring)
      out.push({
        id: 'recurring',
        label: t('Who spreads the most?'),
        line: t('These accounts turn up in more than one story.'),
        mood: 'following',
        run: () => {
          setCollapsed(false);
          showFinding(recurring);
          return '.eco-f.on';
        },
      });
    return out;
  }, [model, caseById, select, showFinding, t]);
  // Vigie comes home when what it showed is cleared, or the lens changes
  useEffect(() => {
    if (!focus) vigieHome.current();
  }, [focus]);
  useEffect(() => () => vigieHome.current(), [lens]);

  const selectRef = useRef(select);
  selectRef.current = select;

  const linkEls = useMemo(
    () =>
      model?.links.map((l) => (
        <line
          key={`${l.s}|${l.t}|${l.type}`}
          data-link={`${l.s}|${l.t}`}
          className={`eco-link t-${l.type} ${l.cases.length > 1 ? 'cross' : ''} ${l.synthetic ? 'synth' : ''}`}
        />
      )) ?? null,
    [model]
  );

  const transferEls = useMemo(
    () =>
      model?.transferArcs.map((a) => (
        <path
          key={a.id}
          data-hub={a.hubId}
          data-case={a.caseId}
          className={`eco-transfer ${a.kind === 'note_source' ? 'note' : ''}`}
        />
      )) ?? null,
    [model]
  );

  const nodeEls = useMemo(() => {
    if (!model) return null;
    return (
      <>
        {model.nodes.map((n) => {
          const kb = !n.synthetic && (n.interchange || n.important);
          return (
            <g
              key={n.id}
              data-node={n.id}
              className={`eco-node ${n.interchange ? 'hub' : ''}`}
              tabIndex={kb ? 0 : undefined}
              role={kb ? 'button' : undefined}
              aria-label={kb ? `${n.name} · ${roleText(n, model.cases, t, titleOf)}` : undefined}
              onMouseEnter={() => {
                touched.current = true;
                setHover({ kind: 'node', id: n.id });
              }}
              onMouseLeave={() => setHover(null)}
              onClick={(e) => selectRef.current({ kind: 'node', id: n.id }, e.currentTarget)}
              onKeyDown={
                kb
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        selectRef.current({ kind: 'node', id: n.id }, e.currentTarget);
                      }
                    }
                  : undefined
              }
            >
              <Mark n={n} />
              {n.important && n.public && (
                <text className="eco-lbl" y={-n.r - (n.interchange ? 10 : 6)} textAnchor="middle">
                  {short(n.name, 24)}
                </text>
              )}
              <title>{n.synthetic ? t('Synthetic account (demo data)') : `${n.name} · ${roleText(n, model.cases, t, titleOf)}`}</title>
            </g>
          );
        })}
        {model.nodes
          .filter((n) => n.public && !n.important)
          .map((n) => (
            <g key={`l:${n.id}`} data-node={n.id} className="eco-minor" pointerEvents="none">
              <text className="eco-lbl minor" y={-n.r - 5} textAnchor="middle">
                {short(n.name, 22)}
              </text>
            </g>
          ))}
      </>
    );
  }, [model, t, titleOf]);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || !model || lens !== 'network') return;
    const visible = (n: EcoNode) => {
      if (n.synthetic) return show.synthetic;
      if (n.interchange && show.hubs) return true;
      if (n.noted) return true;
      if (n.kind === 'web') return show.sources;
      if (n.public || n.kind === 'telegram') return show.public;
      return show.private;
    };
    const off = new Set(model.nodes.filter((n) => !visible(n)).map((n) => n.id));
    const sel = focus?.kind === 'node' ? focus.id : null;
    nodeElsRef.current.forEach((g) => {
      const id = g.dataset.node!;
      g.classList.toggle('eco-off', off.has(id));
      g.classList.toggle('eco-faint', Boolean(lit && !lit.has(id)));
      g.classList.toggle('sel', id === sel);
    });
    linkElsRef.current.forEach((l) => {
      const [a, b] = l.dataset.link!.split('|');
      const on = !lit || (lit.has(a) && lit.has(b));
      l.classList.toggle('eco-off', off.has(a) || off.has(b));
      l.classList.toggle('eco-faint', !on);
      l.classList.toggle('lit', Boolean(lit) && on);
    });
    const activeFinding = active?.kind === 'finding' ? active.id : null;
    const litHubMode = activeFinding === 'recurring' || activeFinding === 'sources';
    arcElsRef.current.forEach((arc) => {
      const hubId = arc.dataset.hub!;
      const caseId = arc.dataset.case!;
      const hubHidden = off.has(hubId) || !show.hubs;
      const isLit =
        !hubHidden &&
        Boolean(
          litHubMode
            ? lit?.has(hubId)
            : active?.kind === 'node'
              ? active.id === hubId
              : active?.kind === 'case'
                ? active.id === caseId
                : false
        );
      arc.classList.toggle('eco-off', hubHidden);
      arc.classList.toggle('lit', isLit);
      arc.classList.toggle('faint', Boolean(active && !isLit));
    });
  }, [model, lens, lit, active, focus, show, nodeEls]);

  /* search: stories, sources and public accounts */
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!model || q.length < 2) return [];
    const stories = model.cases
      .filter((c) => c.title.toLowerCase().includes(q) || titleOf(c.title).toLowerCase().includes(q))
      .map((c) => ({ key: c.id, kind: 'case' as const, label: c.title, sub: c.views > 0 ? `${t('Story')} · ${t('{n} views', { n: viewsText(c.views) })}` : t('Story'), title: c.title, image: c.image as string | null }));
    const named = model.nodes
      .filter((n) => !n.synthetic && (n.public || n.kind !== 'x') && n.name.toLowerCase().includes(q))
      .sort((a, b) => Number(b.interchange) - Number(a.interchange) || b.degree - a.degree)
      .map((n) => ({ key: n.id, kind: 'node' as const, label: n.name, sub: roleText(n, model.cases, t, titleOf), title: null as string | null, image: null as string | null }));
    return [...stories, ...named].slice(0, 8);
  }, [model, query, t, titleOf]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const choose = useCallback(
    (r: { key: string; kind: 'case' | 'node' }) => {
      setQuery('');
      setSearchOpen(false);
      if (r.kind === 'case') return onOpenStory ? onOpenStory(r.key) : select({ kind: 'case', id: r.key });
      onShowMap?.();
      if (lens !== 'network') onLensChange('network');
      const node = model?.byId.get(r.key);
      if (node) {
        setShow((prev) => ({
          ...prev,
          sources: node.kind === 'web' ? true : prev.sources,
          public: node.public || node.kind === 'telegram' ? true : prev.public,
          hubs: node.interchange ? true : prev.hubs,
        }));
      }
      const p = posRef.current.get(r.key);
      setFocus({ kind: 'node', id: r.key });
      if (!p) return;
      const w = fitWRef.current * 0.45;
      const h = (w * viewRef.current.h) / Math.max(1, viewRef.current.w);
      camera({ x: p.x - w / 2, y: p.y - h / 2, w, h }, 0.6).eventCallback('onComplete', () => {
        const el = svgRef.current?.querySelector(`[data-node="${CSS.escape(r.key)}"]`);
        if (el) select({ kind: 'node', id: r.key }, el);
      });
    },
    [model, select, camera, onOpenStory, onShowMap, lens, onLensChange]
  );

  if (loadError) {
    return (
      <div className="rm-root uv-empty">
        <Vigie mood="curious" size={64} />
        <p className="uv-err-title">{t('Could not load the Observatory ecosystem data.')}</p>
        <p className="uv-err-sub">{t('Check that /exports/ecosystem.json and the case graphs are available.')}</p>
        <button className="rm-tb primary" onClick={() => setRetryNonce((n) => n + 1)}>
          {t('Retry loading map')}
        </button>
      </div>
    );
  }

  const tour = useTour('map-network', (hideFindings ? NETWORK_TOUR.filter((st) => st.target !== '.eco-findings') : NETWORK_TOUR).map((st) => ({ ...st, title: t(st.title), body: t(st.body) })), lens === 'network' && Boolean(model) && !hidden);

  if (!model) {
    return (
      <div className="rm-root uv-empty">
        <Vigie mood="following" size={64} />
        <span>{t('Drawing the map of accounts and sources…')}</span>
      </div>
    );
  }

  const focusNode = focus?.kind === 'node' ? model.byId.get(focus.id) : null;
  const focusCase = focus?.kind === 'case' ? caseById.get(focus.id) : null;
  const wrapW = wrapSizeRef.current.w;
  const wrapH = wrapSizeRef.current.h;
  const hulls = model.network.hulls;
  const realAccountsCount = model.nodes.length - model.meta.synthetic;
  const hubCount = model.nodes.filter((n) => n.interchange).length;
  const firstSeedMs = model.cases[0]?.seedMs ?? 0;
  const lastSeedMs = model.cases[model.cases.length - 1]?.seedMs ?? 0;

  /* the map's search, help and legend; the Observatory shows them in its own top bar */
  const searchBox = (
    <div className="eco-search" ref={searchWrapRef}>
      <input
        value={query}
        role="combobox"
        aria-expanded={searchOpen && query.trim().length >= 2}
        aria-controls="eco-search-list"
        aria-activedescendant={searchOpen && results[activeIdx] ? `eco-sr-${results[activeIdx].key}` : undefined}
        onFocus={() => setSearchOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setSearchOpen(true);
        }}
        placeholder={t('Find a story, source or account')}
        aria-label={t('Search the map')}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && results.length) {
            e.preventDefault();
            setSearchOpen(true);
            setActiveIdx((i) => (i + 1) % results.length);
          } else if (e.key === 'ArrowUp' && results.length) {
            e.preventDefault();
            setSearchOpen(true);
            setActiveIdx((i) => (i - 1 + results.length) % results.length);
          } else if (e.key === 'Enter' && results[activeIdx]) {
            e.preventDefault();
            choose(results[activeIdx]);
          } else if (e.key === 'Escape') {
            setQuery('');
            setSearchOpen(false);
          }
        }}
      />
      {searchOpen && query.trim().length >= 2 && (
        <div id="eco-search-list" className="eco-results" role="listbox" aria-label={t('Map matches')}>
          {results.length > 0 ? (
            results.map((r, i) => (
              <button
                key={r.key}
                id={`eco-sr-${r.key}`}
                type="button"
                role="option"
                aria-selected={i === activeIdx}
                className={i === activeIdx ? 'active' : ''}
                onClick={() => choose(r)}
              >
                <span className="eco-sr-pic" aria-hidden="true">{r.image ? <img src={assetUrl(r.image)} alt="" /> : null}</span>
                <b>{short(r.title ? titleOf(r.title) : r.label, 46)}</b>
                <span>{short(r.sub, 60)}</span>
              </button>
            ))
          ) : (
            <div className="eco-sr-empty">{t('No matching story, source, or public account (accounts under 10k are never named).')}</div>
          )}
        </div>
      )}
    </div>
  );
  const helpAndKey = (
    <>
      {tour.button}
      <div className="eco-key">
        <button type="button" className="rm-tb" aria-expanded={keyOpen} onClick={() => setKeyOpen((v) => !v)}>
          {t('What the shapes mean')}
        </button>
        {keyOpen && (
      <div className="rm-legend gv-legend eco-filters eco-key-pop" aria-label={t('Legend and filters')}>
        <span className="eco-key-hint">{t('Click a row to show or hide it on the map.')}</span>
        <span className="eco-legend-key">
          <i className="eco-k noted" />
          {t('Noted claim')}
        </span>
        <span className="eco-legend-key">
          <i className="eco-k tg" />
          Telegram
        </span>
        <span className="eco-legend-key">
          <i className="eco-k tech" />
          {t('Tech / AI story')}
        </span>
        <button type="button" aria-pressed={show.hubs} onClick={() => setShow((v) => ({ ...v, hubs: !v.hubs }))}>
          <i className="eco-k hub" />
          {t('In several stories ({n})', { n: hubCount })}
        </button>
        <button type="button" aria-pressed={show.public} onClick={() => setShow((v) => ({ ...v, public: !v.public }))}>
          <i className="eco-k public" />
          {t('Public X')}
        </button>
        <button type="button" aria-pressed={show.private} onClick={() => setShow((v) => ({ ...v, private: !v.private }))}>
          <i className="eco-k private" />
          {t('Private account (never named)')}
        </button>
        <button type="button" aria-pressed={show.sources} onClick={() => setShow((v) => ({ ...v, sources: !v.sources }))}>
          <i className="eco-k src" />
          <i className="eco-k src note" />
          {t('Sources')}
        </button>
        {model.meta.synthetic > 0 && (
          <button type="button" aria-pressed={show.synthetic} onClick={() => setShow((v) => ({ ...v, synthetic: !v.synthetic }))}>
            <i className="eco-k synth" />
            {t('Made-up, for scale')}
          </button>
        )}
      </div>
        )}
      </div>
    </>
  );

  return (
    <div className="rm-root uv-root">
      {!hideHeader && (
        <div className="rm-head">
          <div className="rm-title">
            <h1>
              {lens === 'network' && t('{n} stories and the {a} accounts that spread them', { n: model.cases.length, a: realAccountsCount })}
              {lens === 'ai' && t('Links Narro found between posts')}
            </h1>
            <div className="rm-sub">
              {lens === 'network' && t('Each grey cloud is the crowd around one story. Click a story’s picture to follow it.')}
              {lens === 'ai' && t('Suggestions only: a person checks each one. Click a story to see its links.')}
            </div>
          </div>
          <div className="rm-total">
            {lens === 'network' ? (
              <>
                {model.cases.length > 0 ? `${fmtMs(firstSeedMs, { year: true, time: false })} – ${fmtMs(lastSeedMs, { year: true, time: false })}` : '—'}
                <strong>{t('{n} links', { n: model.links.filter((l) => !l.synthetic).length })}</strong>
                {t('between accounts, seen by the collector')}
              </>
            ) : null}
          </div>
        </div>
      )}

      <div className="rm-toolbar uv-toolbar">
        {backTo && (
          <button type="button" className="uv-back" onClick={backTo.onBack}>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path d="M10 3 L5 8 L10 13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="uv-back-label">{t('Back to')}</span>
            <span className="uv-back-title">
              <Title text={backTo.title} />
            </span>
          </button>
        )}
        <div className="gv-seg" role="tablist" aria-label="Map lens">
          <button type="button" role="tab" aria-selected={lens === 'network'} className={lens === 'network' ? 'on' : ''} onClick={() => onLensChange('network')}>
            {t('Network')}
          </button>
          <button type="button" role="tab" aria-selected={lens === 'ai'} className={lens === 'ai' ? 'on' : ''} onClick={() => onLensChange('ai')}>
            {t('Narro AI')}
          </button>
        </div>

        {lens === 'network' && (
          <>
            {/* the Observatory keeps only the zoom bar's Fit */}
            {toolsSlot ? null : (
              <button type="button" className="rm-tb" onClick={fit}>
                Fit
              </button>
            )}
            {toolsSlot ? null : (
              <>
                {searchBox}
                {helpAndKey}
              </>
            )}
          </>
        )}
      </div>
      {toolsSlot &&
        createPortal(
          <>
            {searchBox}
            {!hidden && lens === 'network' && helpAndKey}
          </>,
          toolsSlot
        )}

      {lens === 'ai' ? (
        <div className="uv-ai-host">
          <AiFieldView
            embedded
            userSubmissions={userSubmissions}
            onAddSubmission={onAddSubmission}
            onRemoveSubmission={onRemoveSubmission}
            onOpenCase={onSelectCase}
            onOpenAiCase={onOpenAiCase}
            onOpenSwitchboard={onOpenSwitchboard}
          />
        </div>
      ) : (
        <div className="gv-wrap" ref={wrapRef}>
          <svg
            ref={svgRef}
            className={`gv-svg eco-svg ${zoomed ? 'zoomed' : ''} ${lit ? 'focused' : ''}`}
            role="region"
            aria-label={t('Ecosystem of {a} accounts and sources across {n} stories', { a: realAccountsCount, n: model.cases.length })}
            onClick={(e) => {
              if (!(e.target as Element).closest('[data-node],[data-pin]')) {
                setFocus(null);
                setCard(null);
                setCaption(null);
              }
            }}
          >
            <defs>
              {model.cases.map((c) => (
                <clipPath key={c.id} id={`eco-clip-${c.id}`}>
                  <circle r={24} />
                </clipPath>
              ))}
            </defs>

            {hulls.map((h) => {
              const hc = caseById.get(h.id);
              const isTech = hc?.category === 'tech';
              return (
                <path
                  key={h.id}
                  className={`eco-hull ${isTech ? 'tech' : ''} ${litCases && !litCases.has(h.id) ? 'eco-faint' : ''} ${litCases?.has(h.id) ? 'lit' : ''}`}
                  d={h.d}
                />
              );
            })}

            <g className="eco-links">{linkEls}</g>
            <g className="eco-transfers">{transferEls}</g>

            {/* routes of the lit stories: the chain to the noted post, the Note's sources, a context cut */}
            <g className="eco-routes">
              {routeCases.map((c) => {
                const noted = c.path[c.path.length - 1];
                return (
                  <g key={c.id}>
                    {c.cutFrom && c.path[0] && <path data-route={`${c.cutFrom},${c.path[0]}`} className="eco-route-cut" />}
                    {c.noteSources.map((s) => (
                      <path key={s} data-route={`${s},${noted}`} className="eco-route-note" />
                    ))}
                    <path data-route={c.path.join(',')} className="eco-route-main" />
                  </g>
                );
              })}
            </g>

            {nodeEls}

            {/* one pin per story: its picture, number and title */}
            {model.cases.map((c) => (
              <g
                key={c.id}
                data-pin={c.id}
                className={`eco-pin ${litCases && !litCases.has(c.id) ? 'eco-faint' : ''}`}
                tabIndex={0}
                role="button"
                aria-label={titleOf(c.title)}
                onMouseEnter={() => {
                  touched.current = true;
                  setHover({ kind: 'case', id: c.id });
                }}
                onMouseLeave={() => setHover(null)}
                onClick={(e) => select({ kind: 'case', id: c.id }, e.currentTarget)}
                onDoubleClick={() => onSelectCase(c.file)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    select({ kind: 'case', id: c.id }, e.currentTarget);
                  }
                }}
              >
                <g className="eco-pin-body">
                  <text y={-76} textAnchor="middle" className="eco-pin-title">
                    {short(titleOf(c.title), 30)}
                  </text>
                  <g transform="translate(0,-40)">
                    {c.views > 0 && (() => {
                      const haloR = Math.min(40, 28 + Math.max(0, Math.log10(c.views) - 4.5) * 5.5);
                      const hot = c.views >= 500_000 || Boolean(c.cutFrom);
                      return (
                        <circle
                          r={haloR}
                          fill={hot ? '#D7261E' : '#1C1C1C'}
                          fillOpacity={hot ? 0.10 : 0.05}
                          stroke={hot ? '#D7261E' : '#1C1C1C'}
                          strokeOpacity={hot ? 0.34 : 0.20}
                          strokeWidth={1.5}
                          pointerEvents="none"
                        />
                      );
                    })()}
                    <circle r={26} fill="#fff" stroke={c.category === 'tech' ? '#1D4ED8' : '#1C1C1C'} strokeWidth={3} />
                    {c.image && <image href={assetUrl(c.image)} x={-24} y={-24} width={48} height={48} preserveAspectRatio="xMidYMid slice" clipPath={`url(#eco-clip-${c.id})`} />}
                    {c.category === 'tech' && (
                      <g transform="translate(-20,-20)">
                        <rect x={-11} y={-9} width={22} height={18} rx={3} fill="#1D4ED8" />
                        <text y={4} textAnchor="middle" className="gv-cut">
                          AI
                        </text>
                      </g>
                    )}
                    {c.cutFrom && (
                      <g transform="translate(20,-20)">
                        <rect x={-10} y={-10} width={20} height={20} rx={3} fill="#D7261E" />
                        <text y={5} textAnchor="middle" className="gv-cut">
                          ✂
                        </text>
                      </g>
                    )}
                  </g>
                  {(c.views > 0 || c.correctionMs != null) && (
                    <text y={-1} textAnchor="middle" className="eco-pin-sub">
                      {[c.views > 0 ? viewsText(c.views) : '', c.correctionMs != null ? formatGap(c.correctionMs) : ''].filter(Boolean).join(' · ')}
                    </text>
                  )}
                </g>
              </g>
            ))}
          </svg>

          {/* what the map shows: findings computed from the data; each lights its part of the map */}
          {!hideFindings && (
          <div className={`eco-findings ${collapsed ? 'collapsed' : ''}`} aria-label="What the map shows">
            <button type="button" className="eco-f-head" aria-expanded={!collapsed} onClick={() => setCollapsed((c) => !c)}>
              Three things to notice
              <span aria-hidden="true">{collapsed ? '+' : '–'}</span>
            </button>
            <div className="eco-f-list" hidden={collapsed}>
              {model.findings.filter((f) => SHOWN_FINDINGS.includes(f.id)).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`eco-f ${focus?.kind === 'finding' && focus.id === f.id ? 'on' : ''} ${f.tone ?? ''}`}
                  onClick={() => (focus?.kind === 'finding' && focus.id === f.id ? fit() : showFinding(f))}
                  onMouseEnter={() => {
                    touched.current = true;
                    setHover({ kind: 'finding', id: f.id });
                  }}
                  onMouseLeave={() => setHover(null)}
                >
                  <b>{f.figure}</b>
                  <span>{f.text}</span>
                </button>
              ))}
            </div>
          </div>
          )}

          <div className="eco-zoom-bar" role="group" aria-label={t('Map zoom controls')}>
            <button type="button" aria-label={t('Zoom in')} title={t('Zoom in (+)')} onClick={() => zoomStep(0.75)}>
              +
            </button>
            <button type="button" aria-label={t('Zoom out')} title={t('Zoom out (-)')} onClick={() => zoomStep(1.33)}>
              −
            </button>
            <button type="button" aria-label={t('Fit whole map')} title={t('Fit map (0)')} onClick={fit}>
              {t('Fit')}
            </button>
          </div>

          {/* Vigie's dock: what you are looking at, and what it can show you */}
          <VigieDock
            id="map-network"
            className="eco-dock"
            line={vigieLine}
            mood={vigieMood}
            watch={vigieWatch}
            moves={networkMoves}
            onReady={(api) => (vigieHome.current = api.home)}
          />

          {card && (focusNode || focusCase) && (
            <div
              ref={cardRef}
              className={`gv-card ${focusCase ? 'dock' : wrapW < 640 ? 'sheet-mobile' : card.x > wrapW - 400 ? 'left' : ''}`}
              style={
                focusCase
                  ? { maxHeight: wrapH - 24 }
                  : wrapW < 640
                    ? { maxHeight: wrapH * 0.56 }
                    : { left: card.x, top: Math.max(8, Math.min(card.y - 40, wrapH - 250)), maxHeight: wrapH - 16 }
              }
              role="dialog"
              aria-label={focusCase ? titleOf(focusCase.title) : focusNode?.name}
            >
              <button
                type="button"
                className="rm-x"
                aria-label={t('Close')}
                onClick={() => {
                  setCard(null);
                  setFocus(null);
                  lastTriggerRef.current?.focus();
                  lastTriggerRef.current = null;
                }}
              >
                ✕
              </button>
              {focusCase ? (
                <>
                  {focusCase.image && !brokenThumbs.has(focusCase.id) && (
                <img
                  className="gv-card-img"
                  src={assetUrl(focusCase.image)}
                  alt=""
                  onError={() => setBrokenThumbs((prev) => new Set([...prev, focusCase.id]))}
                />
              )}
                  <div className="gv-card-b">
                    <div className="gv-card-head">
                      {focusCase.category === 'tech' && <span className="rm-sign tech">{t('TECH · AI')}</span>}
                      {focusCase.cutFrom && <span className="rm-sign cut">✂ {t('CONTEXT CUT')}</span>}
                    </div>
                    <h3>
                      <Title text={focusCase.title} />
                    </h3>
                    {(focusCase.views > 0 || focusCase.interactions > 0) && (
                      <div className="gv-metrics">
                        {focusCase.views > focusCase.seedMetrics.views && focusCase.seedMetrics.views > 0 ? (
                          <span>
                            <b>{viewsText(focusCase.views)}</b> {t('combined views')}{' '}
                            {t('({n} on noted post)', { n: viewsText(focusCase.seedMetrics.views) })}
                          </span>
                        ) : focusCase.views > 0 ? (
                          <span><b>{viewsText(focusCase.views)}</b> {t('views')}</span>
                        ) : null}
                        {focusCase.seedMetrics.retweets > 0 && (
                          <span><b>{viewsText(focusCase.seedMetrics.retweets)}</b> {t('reposts')}</span>
                        )}
                        {focusCase.seedMetrics.quotes > 0 && (
                          <span><b>{viewsText(focusCase.seedMetrics.quotes)}</b> {t('quotes')}</span>
                        )}
                        {focusCase.seedMetrics.replies > 0 && (
                          <span><b>{viewsText(focusCase.seedMetrics.replies)}</b> {t('replies')}</span>
                        )}
                        {focusCase.seedMetrics.likes > 0 && (
                          <span><b>{viewsText(focusCase.seedMetrics.likes)}</b> {t('likes')}</span>
                        )}
                      </div>
                    )}
                    <p className="gv-meta">
                      {focusCase.correctionMs != null ? t('Spread for {t} before a Community Note appeared', { t: formatGap(focusCase.correctionMs) }) : t('{n} accounts and sources', { n: focusCase.nodeCount })}
                      {' · '}
                      {t('{n} mapped accounts & sources', { n: focusCase.nodeCount })}
                    </p>
                    <p className="gv-note">
                      <b>{t('COMMUNITY NOTE')}</b> <Title text={focusCase.route.noteText} />
                    </p>
                    <button type="button" className="rm-tb primary gv-open" onClick={() => onSelectCase(focusCase.file)}>
                      {t('Follow this story in Case View ›')}
                    </button>
                  </div>
                </>
              ) : focusNode ? (
                <div className="gv-card-b">
                  <span className="gv-kind">
                    {focusNode.kind === 'web'
                      ? t('Press source')
                      : focusNode.kind === 'telegram'
                        ? t('Telegram channel')
                        : focusNode.public
                          ? t('Public account on X')
                          : t('Private account on X')}
                    {focusNode.interchange ? ` · ${t('in several stories')}` : ''}
                  </span>
                  <h3>{focusNode.name}</h3>
                  <p className="gv-meta">
                    {roleText(focusNode, model.cases, t, titleOf)}
                    {focusNode.followers ? ` · ${t('{n} followers', { n: focusNode.followers.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US') })}` : ''} ·{' '}
                    {t(focusNode.posts === 1 ? '{n} post seen' : '{n} posts seen', { n: focusNode.posts })}
                  </p>
                  {!focusNode.public && focusNode.kind === 'x' && <p className="gv-meta">{t('Under 10k followers and not verified, so it is never named.')}</p>}
                  <div className="gv-caselist">
                    {focusNode.cases.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          select({ kind: 'case', id }, svgRef.current?.querySelector(`[data-pin="${CSS.escape(id)}"]`) ?? undefined);
                        }}
                      >
                        <span>{short(titleOf(caseById.get(id)?.title ?? id), 44)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      )}
      {tour.layer}
    </div>
  );
}
