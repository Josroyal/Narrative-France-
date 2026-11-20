import { useEffect } from 'react';
import { ArrowUpRight, Globe, Heart, MessageCircle, Repeat2, ShieldCheck, X } from 'lucide-react';
import type { CaseGraph, GraphNodeData } from '../types';

interface SideDrawerProps {
  node: GraphNodeData | null;
  caseData: CaseGraph['case'] | null;
  onClose: () => void;
}

const URL_RE = /https?:\/\/[^\s<>")]+/g;

function decodeEntities(text: string): string {
  return text
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function formatHumanDate(iso: string | null): string {
  if (!iso) return 'Date unavailable';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }) + ' UTC';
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
  // Strip raw URLs and dangling footnote markers like "¹ :" or "² :"
  const cleaned = decoded
    .replace(URL_RE, '')
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+\s*:\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { prose: cleaned, links: uniqueLinks };
}

export function SideDrawer({ node, caseData, onClose }: SideDrawerProps) {
  useEffect(() => {
    if (!node) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [node, onClose]);

  if (!node) return null;

  const isNote = node.kind === 'note';
  const isSource = node.kind === 'source';
  const isPost = node.kind === 'post' || node.kind === 'mini';

  const { prose, links } = splitProseAndLinks(node.text || node.title || '');
  const noteParts =
    isPost && node.has_note && caseData?.note?.text
      ? splitProseAndLinks(caseData.note.text)
      : null;

  const accentBorder = isNote
    ? 'border-[#2997FF]/45'
    : isSource
    ? 'border-[#2997FF]/35'
    : node.has_note
    ? 'border-[#E62E2D]/45'
    : 'border-white/15';

  return (
    <div
      role="dialog"
      aria-label="Inspect item"
      className={`animate-sheet-rise fixed bottom-6 left-1/2 -translate-x-1/2 z-30 w-[min(680px,calc(100vw-32px))] max-h-[62vh] flex flex-col rounded-2xl bg-[#111622]/96 backdrop-blur-xl border ${accentBorder} shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden`}
    >
      {/* Clean Editorial Header */}
      <div className="px-6 pt-5 pb-3.5 flex items-start justify-between gap-4 border-b border-white/8">
        <div className="flex items-center gap-3 min-w-0">
          {isNote ? (
            <div className="w-9 h-9 rounded-full bg-[#2997FF]/15 text-[#38BDF8] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
          ) : isSource ? (
            <div className="w-9 h-9 rounded-full bg-[#2997FF]/15 text-[#38BDF8] flex items-center justify-center shrink-0">
              <Globe className="w-4.5 h-4.5" />
            </div>
          ) : (
            <div className="w-9 h-9 rounded-full bg-white/8 text-white/90 flex items-center justify-center text-sm font-bold shrink-0">
              𝕏
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold text-white truncate">
                {isNote
                  ? 'Community Note'
                  : isSource
                  ? node.author
                  : `@${node.author}`}
              </span>
              {isPost && node.has_note && (
                <span className="px-2 py-0.5 rounded-full bg-[#E62E2D]/18 text-[#FF7B7B] text-[11px] font-medium">
                  Noted claim
                </span>
              )}
            </div>
            <div className="text-xs text-[#94A3B8] mt-0.5">{formatHumanDate(node.time_iso)}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {node.url && (
            <a
              href={node.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/14 text-xs font-medium text-white/90 transition-colors"
            >
              {isSource ? `Read on ${node.author}` : 'View on X'}
              <ArrowUpRight className="w-3.5 h-3.5 text-[#38BDF8]" />
            </a>
          )}
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#94A3B8] hover:text-white transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Editorial Body */}
      <div className="px-6 py-5 overflow-y-auto space-y-4">
        <div className="flex gap-5 items-start">
          <div className="flex-1 min-w-0 space-y-3">
            {isSource && node.title && (
              <h3 className="font-editorial text-[20px] font-medium text-white leading-snug">
                {decodeEntities(node.title)}
              </h3>
            )}

            <p
              className={
                isNote || isSource
                  ? 'font-editorial text-[17px] text-white/92 leading-relaxed whitespace-pre-wrap'
                  : 'text-[15px] text-white/92 leading-relaxed whitespace-pre-wrap'
              }
            >
              {isSource && prose.startsWith(node.title)
                ? prose.slice(node.title.length).trim() || prose
                : prose}
            </p>
          </div>

          {node.image && (
            <img
              src={node.image}
              alt=""
              className="w-28 h-28 rounded-xl object-cover shrink-0 border border-white/10 shadow-md"
            />
          )}
        </div>

        {/* Clean Clickable Reference Chips (extracted from raw URLs in note/post) */}
        {links.length > 0 && (
          <div className="pt-1">
            <div className="text-[11px] font-medium text-[#94A3B8] mb-2">
              {isNote ? 'Cited references' : 'Referenced links'}
            </div>
            <div className="flex flex-wrap gap-2">
              {links.map((href, idx) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#2997FF]/12 hover:bg-[#2997FF]/22 border border-[#2997FF]/25 text-xs font-medium text-[#93C5FD] transition-colors"
                >
                  <span className="text-[10px] text-[#38BDF8] font-semibold">{idx + 1}</span>
                  <span>{domainFromUrl(href)}</span>
                  <ArrowUpRight className="w-3 h-3 opacity-80" />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Subtle Inline Engagement Bar (Posts only — never on Notes or Sources) */}
        {isPost && (
          <div className="pt-3 border-t border-white/8 flex items-center gap-6 text-xs text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-white/50" />
              <strong className="text-white font-semibold">{node.metrics.likes.toLocaleString()}</strong> likes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Repeat2 className="w-3.5 h-3.5 text-white/50" />
              <strong className="text-white font-semibold">
                {(node.metrics.retweets + node.metrics.quotes).toLocaleString()}
              </strong>{' '}
              reposts & quotes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-white/50" />
              <strong className="text-white font-semibold">{node.metrics.replies.toLocaleString()}</strong> replies
            </span>
          </div>
        )}

        {/* Inline Community Note summary ONLY when inspecting the Noted Claim itself (never duplicated on the Note card) */}
        {noteParts && (
          <div className="p-4 rounded-xl bg-[#0D1E31]/90 border border-[#2997FF]/30 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#38BDF8]">
              <ShieldCheck className="w-4 h-4" /> Attached Community Note
            </div>
            <p className="font-editorial text-[15px] text-white/90 leading-relaxed">
              {noteParts.prose}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
