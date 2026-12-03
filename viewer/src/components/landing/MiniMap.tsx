import type { EcoModel } from '../../universe/ecosystem';
import { assetUrl } from '../../assetUrl';

/**
 * A still render of the real ecosystem (the same layout Universe opens on), for the landing:
 * every account and source, each story's crowd, and one story's route lit through it.
 */
export function MiniMap({ model, focus, className = '' }: { model: EcoModel; focus?: string; className?: string }) {
  const net = model.network;
  const b = net.bounds;
  const pos = net.pos;
  const c = focus ? model.cases.find((x) => x.id === focus) : undefined;
  const at = (id: string) => pos.get(id);
  const line = (ids: string[]) =>
    ids
      .map((id) => at(id))
      .filter((p): p is { x: number; y: number } => Boolean(p))
      .map((p, i) => `${i ? 'L' : 'M'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
  const noted = c?.path[c.path.length - 1];

  return (
    <svg className={`mm ${className}`} viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Map of ${model.nodes.length} accounts and sources across ${model.cases.length} stories`}>
      <defs>
        {model.cases.map((k) => (
          <clipPath key={k.id} id={`mm-clip-${k.id}`}>
            <circle r={20} />
          </clipPath>
        ))}
      </defs>
      {net.hulls.map((h) => (
        <path key={h.id} d={h.d} className={`mm-hull ${h.id === focus ? 'on' : ''}`} />
      ))}
      <g className="mm-links">
        {model.links.map((l, i) => {
          const a = at(l.s);
          const z = at(l.t);
          if (!a || !z) return null;
          return <line key={i} x1={a.x} y1={a.y} x2={z.x} y2={z.y} className={l.cases.length > 1 ? 'cross' : ''} />;
        })}
      </g>
      {model.nodes.map((n) => {
        const p = at(n.id);
        if (!p) return null;
        const dim = focus && !n.cases.includes(focus) ? ' dim' : '';
        if (n.kind === 'web') return <rect key={n.id} x={p.x - n.r} y={p.y - n.r} width={n.r * 2} height={n.r * 2} className={`mm-src${n.noteSource ? ' note' : ''}${dim}`} />;
        if (n.noted) return <circle key={n.id} cx={p.x} cy={p.y} r={n.r} className={`mm-noted${dim}`} />;
        return <circle key={n.id} cx={p.x} cy={p.y} r={n.r} className={`${n.public ? 'mm-public' : 'mm-private'}${dim}`} />;
      })}
      {c && (
        <g className="mm-route">
          {c.noteSources.map((s) => (noted ? <path key={s} d={line([s, noted])} className="mm-r-note" /> : null))}
          {c.cutFrom && c.path[0] && <path d={line([c.cutFrom, c.path[0]])} className="mm-r-cut" />}
          <path d={line(c.path)} className="mm-r-main" />
        </g>
      )}
      {net.hulls.map((h) => {
        const k = model.cases.find((x) => x.id === h.id);
        if (!k) return null;
        return (
          <g key={`p:${h.id}`} transform={`translate(${h.pin.x},${h.pin.y - 26})`} className={`mm-pin ${focus && h.id !== focus ? 'dim' : ''}`}>
            <circle r={22} fill="#fff" stroke="#1C1C1C" strokeWidth={3} />
            {k.image && <image href={assetUrl(k.image)} x={-20} y={-20} width={40} height={40} preserveAspectRatio="xMidYMid slice" clipPath={`url(#mm-clip-${k.id})`} />}
            <rect x={-15} y={18} width={30} height={18} rx={3} fill={k.category === 'tech' ? '#1D4ED8' : '#1C1C1C'} />
            <text y={31.5} textAnchor="middle" className="mm-badge">
              {k.id.startsWith('tech-') ? `T${Number(k.id.slice(5))}` : k.id.replace('fr-', '')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
