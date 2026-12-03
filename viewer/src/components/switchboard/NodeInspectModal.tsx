import React, { useEffect, useId, useMemo, useRef } from 'react';
import { normalizeWord } from '../../switchboard/data';
import { SoundFX } from '../../switchboard/sfx';
import type { InspectableNode } from '../../switchboard/types';
import { PixelIcon, PixelText } from './PixelIcon';
import { useT } from '../../i18n/i18n';

export interface NodeInspectModalProps {
  node: InspectableNode | null;
  onClose: () => void;
}

/**
 * Native `<dialog>` 8-bit archival evidence clipping inspector.
 * Uses `showModal()`, declarative `closedby="any"` + Safari pointer fallback,
 * styled as an authentic Papers-Please `.paper-slip` inside a `.console-panel`.
 */
export const NodeInspectModal: React.FC<NodeInspectModalProps> = ({ node, onClose }) => {
  const tx = useT();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const descId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Sync open/closed state with native top-layer showModal() / close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (node) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [node]);

  // Native `close` listener (handles Esc, closedby="any", form[method="dialog"], and fallback close)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onCloseRef.current();
    };

    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('close', handleClose);
    };
  }, []);

  // Safari light-dismiss fallback when `closedby` is unsupported.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === 'undefined') return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (event: PointerEvent): boolean => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;

    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event) && dialog.open) {
        SoundFX.keyClick();
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  // Tokenize text so twisted / bull's-eye words render highlighted inline on the archival slip
  const highlightedParts = useMemo(() => {
    if (!node) return [];
    const userSet = new Set((node.highlightedWords ?? []).map(normalizeWord).filter(Boolean));
    const bullseyeSet = new Set((node.bullseyeWords ?? []).map(normalizeWord).filter(Boolean));
    if (userSet.size === 0 && bullseyeSet.size === 0) {
      return [{ text: node.text, kind: 'plain' as const }];
    }

    return node.text.split(/(\s+)/).map((segment) => {
      if (/^\s+$/.test(segment)) {
        return { text: segment, kind: 'plain' as const };
      }
      const norm = normalizeWord(segment);
      if (userSet.has(norm) && bullseyeSet.has(norm)) {
        return { text: segment, kind: 'bullseye' as const };
      }
      if (userSet.has(norm)) {
        return { text: segment, kind: 'user' as const };
      }
      if (bullseyeSet.has(norm)) {
        return { text: segment, kind: 'target' as const };
      }
      return { text: segment, kind: 'plain' as const };
    });
  }, [node]);

  const badgeTextDark =
    node?.badgeColor === '#1C1C1C' ||
    node?.badgeColor === '#1C1C1C' ||
    node?.badgeColor === '#0E7C55' ||
    node?.badgeColor === '#0E7C55' ||
    node?.badgeColor === '#1C1C1C' ||
    node?.badgeColor === '#1C1C1C';

  const closedByProps = { closedby: 'any' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      {...closedByProps}
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="sb-dialog m-auto p-0 bg-transparent border-0 text-[#1C1C1C] w-[min(520px,calc(100vw-28px))] max-h-[calc(100vh-44px)] overflow-visible"
    >
      {node && (
        <div className="console-panel animate-board-in p-3.5 sm:p-4 flex flex-col max-h-[calc(100vh-44px)]">
          {/* 8-Bit Evidence Header Bar */}
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b-2 border-[#C9C4B8] shrink-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                className="font-arcade text-[8px] sm:text-[9px] px-2.5 py-1.5 rounded border-2 border-[#1C1C1C] shadow-[2px_2px_0_#1C1C1C] shrink-0 uppercase"
                style={{
                  backgroundColor: node.badgeColor,
                  color: badgeTextDark ? '#F7F6F1' : '#1C1C1C',
                }}
              >
                {node.badge}
              </span>
              <h1
                id={titleId}
                className="font-arcade text-[8px] sm:text-[9px] text-[#1C1C1C] truncate m-0 uppercase"
              >
                {tx('CLIPPING #{n}', { n: String(node.nodeIdx + 1).padStart(2, '0') })}
              </h1>
            </div>

            <form method="dialog" className="shrink-0">
              <button
                type="submit"
                autoFocus
                onClick={() => SoundFX.keyClick()}
                aria-label={tx('Close evidence slip dialog')}
                className="mech-key bg-[#F8F7F4] text-[#1C1C1C] px-2.5 py-1.5 font-arcade text-[8px] whitespace-nowrap"
              >
                {tx('✕ CLOSE [ESC]')}
              </button>
            </form>
          </div>

          {/* Scrollable Archival Evidence Clipping */}
          <div className="overflow-y-auto overscroll-contain space-y-3 pr-0.5">
            {/* Warm Archival 8-Bit Paper Slip */}
            <article className="paper-slip p-3.5 sm:p-4 relative">
              {/* Top colored evidence tape bar */}
              <div
                aria-hidden="true"
                className="h-1.5 -mx-3.5 sm:-mx-4 -mt-3.5 sm:-mt-4 mb-3 border-b-2 border-[#1C1C1C]"
                style={{ backgroundColor: node.badgeColor }}
              />

              <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b-2 border-dashed border-[#DFDACE]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg leading-none shrink-0" aria-hidden="true">
                    <PixelText text={node.icon} />
                  </span>
                  <span className="font-pixel font-bold text-[15px] sm:text-base text-[#1C1C1C] truncate">
                    {tx(node.source)}
                  </span>
                </div>
                <span className="font-arcade text-[8px] text-[#1C1C1C] bg-[#ECE9E0] border-2 border-[#1C1C1C] px-2 py-1 rounded shrink-0">
                  <PixelIcon g="🕒" /> {node.time}
                </span>
              </div>

              <p
                id={descId}
                className="font-pixel text-[17px] sm:text-[18px] font-medium leading-snug text-[#1C1C1C] m-0"
              >
                {highlightedParts.map((part, idx) => {
                  if (part.kind === 'bullseye') {
                    return (
                      <mark
                        key={idx}
                        className="bg-[#E1000F] text-[#F7F6F1] px-1.5 py-0.5 mx-0.5 rounded border-2 border-[#1C1C1C] shadow-[2px_2px_0_#1C1C1C] font-bold"
                        title={tx('Bull’s-eye twisted word')}
                      >
                        {part.text}
                      </mark>
                    );
                  }
                  if (part.kind === 'user') {
                    return (
                      <mark
                        key={idx}
                        className="bg-[#FCE4E5] text-[#A8000B] px-1 mx-0.5 rounded border-2 border-[#E1000F] font-bold"
                        title={tx('Highlighted by you')}
                      >
                        {part.text}
                      </mark>
                    );
                  }
                  if (part.kind === 'target') {
                    return (
                      <mark
                        key={idx}
                        className="bg-[#EFEBE0] text-[#1C1C1C] px-1 mx-0.5 rounded border-2 border-[#1C1C1C] font-bold"
                        title={tx('Key twisted word')}
                      >
                        {part.text}
                      </mark>
                    );
                  }
                  return <React.Fragment key={idx}>{part.text}</React.Fragment>;
                })}
              </p>

              {/* Highlighted / Bull's-Eye Twisted Words Legend */}
              {((node.highlightedWords && node.highlightedWords.length > 0) ||
                (node.bullseyeWords && node.bullseyeWords.length > 0)) && (
                <div className="mt-3.5 pt-2.5 border-t-2 border-dashed border-[#DFDACE] flex flex-wrap items-center gap-1.5">
                  <span className="font-arcade text-[7px] text-[#A8000B] uppercase mr-1">
                    <PixelIcon g="🖍" /> {tx('TWISTED:')}
                  </span>
                  {(node.bullseyeWords ?? []).map((w) => {
                    const matched = (node.highlightedWords ?? []).some(
                      (hw) => normalizeWord(hw) === normalizeWord(w),
                    );
                    return (
                      <span
                        key={w}
                        className={`font-pixel text-xs font-bold px-2 py-0.5 rounded border-2 border-[#1C1C1C] shadow-[2px_2px_0_#1C1C1C] ${
                          matched
                            ? 'bg-[#E1000F] text-[#F7F6F1]'
                            : 'bg-[#1C1C1C] text-[#F7F6F1]'
                        }`}
                      >
                        <PixelText text={matched ? '🎯 ' : ''} />&ldquo;{w}&rdquo;
                      </span>
                    );
                  })}
                </div>
              )}
            </article>

            {/* Recessed CRT Verdict Readout */}
            <div className="crt-well p-3 border-l-4" style={{ borderLeftColor: node.badgeColor }}>
              <div className="font-arcade text-[7px] text-[#55534D] mb-1">
                {tx('SWITCHBOARD STAMP LOG')}
              </div>
              <div
                className="font-pixel text-sm sm:text-[15px] font-bold leading-snug"
                style={{ color: node.badgeColor }}
              >
                <PixelText text={node.metaText} />
              </div>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
};
