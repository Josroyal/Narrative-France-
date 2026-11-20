import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Globe,
  Heart,
  MessageCircle,
  Repeat2,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ClusterNodeData, GraphNodeData, StageNodeData } from '../types';

const URL_RE = /https?:\/\/[^\s<>")]+/g;

function formatDate(iso: string | null, full = false): string {
  if (!iso) return 'Undated';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  if (full) {
    return (
      d.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC',
      }) + ' UTC'
    );
  }
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function formatNum(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return String(n);
}

function decodeEntities(text: string): string {
  return text
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function domainFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function splitProseAndLinks(raw: string): { prose: string; links: string[] } {
  const decoded = decodeEntities(raw || '');
  const found = decoded.match(URL_RE) || [];
  const uniqueLinks = Array.from(new Set(found.map((u) => u.replace(/[.,;:!?]+$/, ''))));
  const cleaned = decoded
    .replace(URL_RE, '')
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+\s*:\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { prose: cleaned, links: uniqueLinks };
}

export function StageNode({ data }: NodeProps) {
  const s = data as unknown as StageNodeData;
  const accentMap = {
    cyan: 'text-[#38BDF8] border-[#2997FF]/30 bg-[#2997FF]/10',
    amber: 'text-[#FBBF24] border-[#F59E0B]/30 bg-[#F59E0B]/10',
    crimson: 'text-[#FF6B6B] border-[#E62E2D]/35 bg-[#E62E2D]/12',
    telegram: 'text-[#38BDF8] border-[#2AABEE]/40 bg-[#2AABEE]/15',
  };
  return (
    <div className="w-[295px] select-none pointer-events-none">
      <div className="flex items-center gap-2.5">
        <span
          className={`px-2 py-0.5 rounded-md border font-mono-label text-xs font-semibold ${accentMap[s.accent]}`}
        >
          {s.step}
        </span>
        <div>
          <div className="text-xs font-bold tracking-wider text-white/95 uppercase">{s.label}</div>
          <div className="text-[11px] text-[#8A94A6]">{s.sublabel}</div>
        </div>
      </div>
    </div>
  );
}

export function SourceNode({ data }: NodeProps) {
  const n = data as unknown as GraphNodeData;
  const isExpanded = Boolean(n.expanded);
  const { prose } = splitProseAndLinks(n.text || n.title || '');
  const lead = prose.startsWith(n.title) ? prose.slice(n.title.length).trim() : prose;

  return (
    <div
      className={`animate-node-in bg-[#121722]/96 backdrop-blur border rounded-2xl overflow-hidden shadow-2xl transition-all duration-200 cursor-pointer ${
        isExpanded ? 'w-[365px] ring-2 ring-[#2997FF]/55 border-[#38BDF8]' : 'w-[295px] border-[#2997FF]/55 hover:border-[#2997FF]'
      } ${n.dimmed && !isExpanded ? 'opacity-25' : 'opacity-100'}`}
    >
      <Handle id="top" type="source" position={Position.Top} className="!bg-[#2997FF] !w-2.5 !h-2.5 !border-0" />
      <Handle id="right" type="source" position={Position.Right} className="!bg-[#2997FF] !w-2.5 !h-2.5 !border-0" />
      {n.image && (
        <div
          className={`w-full bg-[#0A0C10] overflow-hidden border-b border-white/10 transition-all duration-200 ${
            isExpanded ? 'h-[168px]' : 'h-[120px]'
          }`}
        >
          <img src={n.image} alt={n.title} className="w-full h-full object-cover" loading="lazy" />
        </div>
      )}
      <div className="p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Globe className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
            <span className="font-mono-label text-xs font-medium text-[#38BDF8] truncate">
              {n.author}
            </span>
          </div>
          <span className="font-mono-label text-[11px] text-[#8A94A6] shrink-0">
            {formatDate(n.time_iso, isExpanded)}
          </span>
        </div>

        <p
          className={`font-editorial text-white leading-snug ${
            isExpanded ? 'text-[17px] font-medium' : 'text-[14.5px] font-medium line-clamp-2'
          }`}
        >
          {decodeEntities(n.title)}
        </p>

        {isExpanded && lead && lead !== n.title && (
          <p className="text-[13px] text-[#CBD5E1] leading-relaxed pt-1 border-t border-white/8">
            {lead}
          </p>
        )}

        {isExpanded && n.url && (
          <div className="pt-2 flex items-center justify-between">
            <a
              href={n.url}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#2997FF]/15 hover:bg-[#2997FF]/25 text-xs font-medium text-[#93C5FD] transition-colors"
            >
              Read on {n.author} <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
            <span className="text-[11px] text-[#64748B]">Click card to close</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function PostNode({ data }: NodeProps) {
  const n = data as unknown as GraphNodeData;
  const isExpanded = Boolean(n.expanded);
  const isTelegram = n.platform === 'telegram';
  const isNoted = Boolean(n.has_note || n.is_crimson);
  const isOriginX = n.role === 'patient_zero_x' && !isNoted && !isTelegram;
  const { prose, links } = splitProseAndLinks(n.text || n.title || '');

  const borderClass = isExpanded
    ? isNoted
      ? 'border-[#FF6B6B] ring-2 ring-[#E62E2D]/45 shadow-[0_16px_48px_rgba(230,46,45,0.28)]'
      : isTelegram
      ? 'border-[#2AABEE] ring-2 ring-[#2AABEE]/45 shadow-[0_16px_48px_rgba(42,171,238,0.25)]'
      : 'border-white/70 ring-2 ring-white/25 shadow-[0_16px_48px_rgba(0,0,0,0.65)]'
    : isNoted
    ? 'border-[#E62E2D] shadow-[0_0_28px_rgba(230,46,45,0.2)]'
    : isTelegram
    ? 'border-[#2AABEE]/70 shadow-[0_0_22px_rgba(42,171,238,0.16)]'
    : isOriginX
    ? 'border-[#F59E0B]/70 shadow-[0_0_20px_rgba(245,158,11,0.12)]'
    : 'border-white/15 hover:border-white/35';

  return (
    <div
      className={`animate-node-in bg-[#121722]/96 backdrop-blur border rounded-2xl transition-all duration-200 cursor-pointer ${
        isExpanded ? 'w-[375px]' : 'w-[300px]'
      } ${n.dimmed && !isExpanded ? 'opacity-20' : 'opacity-100'} ${borderClass}`}
    >
      <Handle
        id="left"
        type="target"
        position={Position.Left}
        className={`!w-2.5 !h-2.5 !border-0 ${isNoted ? '!bg-[#E62E2D]' : '!bg-[#FBBF24]'}`}
      />
      <Handle
        id="right"
        type="source"
        position={Position.Right}
        className={`!w-2.5 !h-2.5 !border-0 ${isNoted ? '!bg-[#2997FF]' : '!bg-[#E62E2D]'}`}
      />
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        className={`!w-2.5 !h-2.5 !border-0 ${isNoted ? '!bg-[#E62E2D]' : '!bg-[#8A94A6]'}`}
      />

      {/* Header */}
      <div className="px-4 py-2.5 border-b border-white/8 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-full bg-white/8 flex items-center justify-center text-xs font-bold text-white/80 shrink-0">
            {n.platform === 'telegram' ? <Send className="w-3 h-3" /> : '𝕏'}
          </div>
          <div className="text-[13px] font-semibold text-white truncate">@{n.author}</div>
        </div>
        <span className="font-mono-label text-[11px] text-[#8A94A6] shrink-0">
          {formatDate(n.time_iso, isExpanded)}
        </span>
      </div>

      {/* Body — 2-line preview collapsed, full text + media + links expanded */}
      <div className="p-4 space-y-3">
        <div className="flex gap-3 items-start">
          <p
            className={`flex-1 text-white/92 leading-relaxed whitespace-pre-wrap ${
              isExpanded ? 'text-[14px]' : 'text-[13.5px] line-clamp-2'
            }`}
          >
            {isExpanded ? prose : decodeEntities(n.title)}
          </p>
          {n.image && !isExpanded && (
            <img
              src={n.image}
              alt=""
              className="w-12 h-12 rounded-lg object-cover shrink-0 border border-white/10"
              loading="lazy"
            />
          )}
        </div>

        {isExpanded && n.image && (
          <img
            src={n.image}
            alt=""
            className="w-full max-h-52 rounded-xl object-cover border border-white/10"
          />
        )}

        {isExpanded && links.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {links.map((href) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/8 hover:bg-white/14 text-[11px] text-[#93C5FD] transition-colors"
              >
                {domainFromUrl(href)} <ArrowUpRight className="w-3 h-3" />
              </a>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-2.5 bg-white/[0.02] border-t border-white/8 flex items-center justify-between font-mono-label text-xs text-[#94A3B8]">
        <div className="flex items-center gap-3.5">
          {isTelegram ? (
            <span className="inline-flex items-center gap-1.5 text-[#7DD3FC]">
              <Send className="w-3 h-3" /> {formatNum(n.metrics.views)} views
            </span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 text-white/50" /> {formatNum(n.metrics.likes)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Repeat2 className="w-3.5 h-3.5 text-white/50" />{' '}
                {formatNum(n.metrics.retweets + n.metrics.quotes)}
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageCircle className="w-3.5 h-3.5 text-white/50" /> {formatNum(n.metrics.replies)}
              </span>
            </>
          )}
        </div>

        {isExpanded && n.url ? (
          <a
            href={n.url}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/18 text-[11px] font-sans font-medium text-white transition-colors"
          >
            {isTelegram ? 'View on Telegram' : 'View on X'}{' '}
            <ArrowUpRight className="w-3 h-3 text-[#38BDF8]" />
          </a>
        ) : (
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              isNoted
                ? 'bg-[#E62E2D]/20 text-[#FF7B7B]'
                : isTelegram
                ? 'bg-[#2AABEE]/20 text-[#7DD3FC]'
                : isOriginX
                ? 'bg-[#F59E0B]/15 text-[#FBBF24]'
                : 'bg-white/10 text-white/70'
            }`}
          >
            {isNoted ? 'NOTED' : isTelegram ? 'TELEGRAM' : isOriginX ? 'ORIGIN' : 'POST'}
          </span>
        )}
      </div>
    </div>
  );
}

export function NoteNode({ data }: NodeProps) {
  const n = data as unknown as GraphNodeData;
  const isExpanded = Boolean(n.expanded);
  const { prose, links } = splitProseAndLinks(n.text || '');

  return (
    <div
      className={`animate-node-in bg-gradient-to-b from-[#0E2238] to-[#0B1522] border rounded-2xl transition-all duration-200 cursor-pointer ${
        isExpanded
          ? 'w-[390px] border-[#38BDF8] ring-2 ring-[#2997FF]/50 shadow-[0_16px_48px_rgba(41,151,255,0.28)]'
          : 'w-[310px] border-[#2997FF]/80 shadow-[0_0_28px_rgba(41,151,255,0.2)]'
      } ${n.dimmed && !isExpanded ? 'opacity-25' : 'opacity-100'}`}
    >
      <Handle id="left" type="target" position={Position.Left} className="!bg-[#2997FF] !w-2.5 !h-2.5 !border-0" />
      <Handle id="top" type="target" position={Position.Top} className="!bg-[#2997FF] !w-2.5 !h-2.5 !border-0" />
      <div className="px-4 py-3 border-b border-[#2997FF]/25 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[#38BDF8] text-xs font-bold tracking-wide uppercase">
          <ShieldCheck className="w-4 h-4" /> Community Note
        </div>
        <span className="font-mono-label text-[11px] text-[#93C5FD]">
          {formatDate(n.time_iso, isExpanded)}
        </span>
      </div>
      <div className="p-4 space-y-3">
        <p
          className={`font-editorial text-white/95 leading-relaxed ${
            isExpanded ? 'text-[16px]' : 'text-[14.5px] line-clamp-4'
          }`}
        >
          {prose}
        </p>

        {isExpanded && links.length > 0 ? (
          <div className="pt-2.5 border-t border-[#2997FF]/20 space-y-2">
            <div className="text-[11px] font-medium text-[#7DD3FC]">Cited references</div>
            <div className="flex flex-wrap gap-1.5">
              {links.map((href, idx) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2997FF]/15 hover:bg-[#2997FF]/28 border border-[#2997FF]/30 text-[11px] font-medium text-[#BAE6FD] transition-colors"
                >
                  <span className="text-[10px] text-[#38BDF8] font-bold">{idx + 1}</span>
                  <span>{domainFromUrl(href)}</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>
        ) : (
          n.author &&
          n.author !== 'Community Notes' && (
            <div className="pt-2 border-t border-[#2997FF]/20 flex items-center justify-between gap-2 text-[11px] text-[#7DD3FC]">
              <span className="inline-flex items-center gap-1.5 truncate font-mono-label">
                <Globe className="w-3 h-3 shrink-0" /> {n.author}
              </span>
              <span className="text-[#38BDF8]/80 shrink-0">Expand</span>
            </div>
          )
        )}
      </div>
    </div>
  );
}

export function ClusterNode({ data }: NodeProps) {
  const c = data as unknown as ClusterNodeData;
  const totalReactions = c.quotesCount + c.repliesCount + c.sharesCount;
  const parts: string[] = [];
  if (c.quotesCount > 0) parts.push(`${c.quotesCount} quotes`);
  if (c.sharesCount > 0) parts.push(`${c.sharesCount} shares`);
  if (c.repliesCount > 0) parts.push(`${c.repliesCount} replies`);

  if (c.expanded) {
    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          c.onToggle?.(c.id);
        }}
        className={`animate-node-in w-[280px] bg-[#131C2B] border border-[#38BDF8]/65 rounded-xl px-3.5 py-3 shadow-xl transition-all cursor-pointer select-none ${
          c.dimmed ? 'opacity-25' : 'opacity-100'
        }`}
      >
        <Handle id="top" type="target" position={Position.Top} className="!bg-[#38BDF8] !w-2 !h-2 !border-0" />
        <Handle id="bottom" type="source" position={Position.Bottom} className="!bg-[#38BDF8] !w-2 !h-2 !border-0" />

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-white">Spread Tree ({c.itemCount})</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#2997FF]/20 text-[11px] font-medium text-[#7DD3FC]">
            Collapse <ChevronUp className="w-3.5 h-3.5" />
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between text-xs text-[#94A3B8]">
          <span className="truncate">{parts.join(' · ')}</span>
          {c.totalLikes > 0 && (
            <span className="font-mono-label text-[11px] text-white/80 shrink-0 ml-2 inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#FBBF24]" /> {formatNum(c.totalLikes)}
            </span>
          )}
        </div>
      </div>
    );
  }

  const scaleFactor = Math.min(1, Math.log10(1 + c.totalLikes + totalReactions * 10) / 4);
  const outerSize = Math.round(92 + scaleFactor * 38);
  const coreSize = Math.round(48 + scaleFactor * 20);
  const innerSatCount = Math.max(3, Math.min(6, Math.round(3 + scaleFactor * 3)));
  const outerSatCount = Math.max(2, Math.min(7, Math.round(2 + scaleFactor * 5)));

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        c.onToggle?.(c.id);
      }}
      className={`animate-node-in w-[280px] flex flex-col items-center justify-center py-2 cursor-pointer select-none group transition-opacity ${
        c.dimmed ? 'opacity-20' : 'opacity-100'
      }`}
    >
      <Handle id="top" type="target" position={Position.Top} className="!bg-[#8A94A6] !w-2 !h-2 !border-0" />
      <Handle id="bottom" type="source" position={Position.Bottom} className="!opacity-0 !w-1 !h-1" />

      <div
        className="relative flex items-center justify-center transition-transform duration-300 group-hover:scale-108"
        style={{ width: outerSize, height: outerSize }}
      >
        <div
          className="absolute inset-0 rounded-full border border-white/10 animate-orbit-ccw"
          style={{ width: outerSize, height: outerSize }}
        >
          {Array.from({ length: outerSatCount }).map((_, idx) => {
            const angle = (idx / outerSatCount) * 2 * Math.PI;
            const r = outerSize / 2;
            const x = r + r * Math.cos(angle) - 3;
            const y = r + r * Math.sin(angle) - 3;
            const isCrimson = idx % 2 === 0;
            return (
              <span
                key={`o-${idx}`}
                style={{ left: x, top: y }}
                className={`absolute w-1.5 h-1.5 rounded-full ${
                  isCrimson
                    ? 'bg-[#E62E2D] shadow-[0_0_6px_#E62E2D]'
                    : 'bg-[#38BDF8] shadow-[0_0_6px_#38BDF8]'
                }`}
              />
            );
          })}
        </div>

        <div
          className="absolute rounded-full border border-white/15 animate-orbit-cw"
          style={{
            width: Math.round(outerSize * 0.72),
            height: Math.round(outerSize * 0.72),
          }}
        >
          {Array.from({ length: innerSatCount }).map((_, idx) => {
            const angle = (idx / innerSatCount) * 2 * Math.PI;
            const r = Math.round(outerSize * 0.72) / 2;
            const x = r + r * Math.cos(angle) - 2.5;
            const y = r + r * Math.sin(angle) - 2.5;
            return (
              <span
                key={`i-${idx}`}
                style={{ left: x, top: y }}
                className="absolute w-1.5 h-1.5 rounded-full bg-white/80 shadow-[0_0_5px_rgba(255,255,255,0.6)]"
              />
            );
          })}
        </div>

        <div
          style={{ width: coreSize, height: coreSize }}
          className="animate-core-pulse relative z-10 rounded-full bg-gradient-to-br from-[#1B2436] to-[#0D131F] border border-[#E62E2D]/60 shadow-[0_0_24px_rgba(230,46,45,0.28)] flex flex-col items-center justify-center"
        >
          <span className="font-mono-label text-xs font-bold text-white leading-none">
            +{totalReactions}
          </span>
          <span className="font-mono-label text-[9px] text-[#94A3B8] mt-0.5">
            {formatNum(c.totalLikes)} ♥
          </span>
        </div>
      </div>

      <div className="mt-2 text-center">
        <div className="text-[11px] font-medium text-[#CBD5E1] group-hover:text-white transition-colors inline-flex items-center gap-1">
          Expand spread <ChevronDown className="w-3 h-3 text-[#38BDF8]" />
        </div>
        <div className="font-mono-label text-[10px] text-[#64748B]">{parts.join(' · ')}</div>
      </div>
    </div>
  );
}

export function MiniPostNode({ data }: NodeProps) {
  const n = data as unknown as GraphNodeData;
  const isExpanded = Boolean(n.expanded);
  const { prose } = splitProseAndLinks(n.text || n.title || '');

  return (
    <div
      className={`animate-node-in bg-[#0D1119]/95 border rounded-xl p-3 shadow-lg transition-all duration-200 cursor-pointer ${
        isExpanded
          ? 'w-[320px] border-white/60 ring-2 ring-white/20 opacity-100'
          : 'w-[228px] border-white/10 hover:border-white/30 opacity-90 hover:opacity-100'
      } ${n.dimmed && !isExpanded ? 'opacity-20' : ''}`}
    >
      <Handle id="top" type="target" position={Position.Top} className="!bg-[#8A94A6] !w-1.5 !h-1.5 !border-0" />
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-xs font-semibold text-white/90 truncate">@{n.author}</span>
        <span className="font-mono-label text-[10px] text-[#8A94A6] inline-flex items-center gap-1 shrink-0">
          <Heart className="w-2.5 h-2.5" /> {formatNum(n.metrics.likes)}
        </span>
      </div>
      <p
        className={`text-xs text-[#CBD5E1] leading-relaxed whitespace-pre-wrap ${
          isExpanded ? '' : 'line-clamp-2'
        }`}
      >
        {isExpanded ? prose : decodeEntities(n.title)}
      </p>
      {isExpanded && (
        <div className="mt-2.5 pt-2 border-t border-white/8 flex items-center justify-between text-[11px] text-[#8A94A6]">
          <span>{formatDate(n.time_iso, true)}</span>
          {n.url && (
            <a
              href={n.url}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline font-medium"
            >
              View on X <ArrowUpRight className="w-3 h-3" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export function MissingNode({ data }: NodeProps) {
  const n = data as unknown as GraphNodeData;
  return (
    <div className="animate-node-in w-[200px] px-3 py-2.5 rounded-xl bg-[#0A0C10] border border-dashed border-white/20 text-[#8A94A6] flex items-center gap-2">
      <Handle id="left" type="target" position={Position.Left} className="!bg-[#8A94A6] !w-1.5 !h-1.5 !border-0" />
      <Trash2 className="w-3.5 h-3.5 shrink-0" />
      <div className="text-xs italic">Deleted or unavailable</div>
      <Handle id="right" type="source" position={Position.Right} className="!bg-[#8A94A6] !w-1.5 !h-1.5 !border-0" />
    </div>
  );
}

export const nodeTypes = {
  stage: StageNode,
  source: SourceNode,
  post: PostNode,
  note: NoteNode,
  cluster: ClusterNode,
  mini: MiniPostNode,
  missing: MissingNode,
};
