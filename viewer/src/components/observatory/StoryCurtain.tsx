import { useEffect, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { Vigie } from '../mascot/Vigie';
import { useT } from '../../i18n/i18n';
import { Title } from '../../i18n/PostTranslation';

/**
 * The landing's hand-off, for a story: an ink circle grows over the story panel with Vigie in it,
 * stays while the story loads, and fades once it is ready. `onOpened` fires once the circle covers
 * the panel: the story only starts loading then, because loading it holds the page still for a moment
 * and would freeze the circle mid-way.
 */
export function StoryCurtain({
  title,
  ready,
  onOpened,
  onDone,
}: {
  title: string;
  ready: boolean;
  onOpened: () => void;
  onDone: () => void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const opened = useRef<Promise<void> | null>(null);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      opened.current = Promise.resolve();
      onOpened();
      return;
    }
    const r = Math.hypot(el.clientWidth, el.clientHeight) / 2 + 20;
    let done: () => void = () => {};
    opened.current = new Promise((resolve) => (done = resolve));
    // a context, so a re-run (React's dev double effects) starts from the original styles, not mid-way
    const ctx = gsap.context(() => {
      gsap
        .timeline({
          onComplete: () => {
            onOpened();
            done();
          },
        })
        .fromTo(el, { clipPath: 'circle(0px at 50% 45%)' }, { clipPath: `circle(${r}px at 50% 45%)`, duration: 0.6, ease: 'power3.inOut' })
        .fromTo('.sc-in', { y: 18, scale: 0.6, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.6)' }, 0.15);
    }, el);
    return () => ctx.revert();
  }, [reduce, onOpened]);

  // never stay up for good if a story fails to load: its own error message is underneath
  useEffect(() => {
    const id = window.setTimeout(onDone, 8000);
    return () => window.clearTimeout(id);
  }, [onDone]);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    let fade: gsap.core.Tween | null = null;
    opened.current?.then(() => {
      if (!live || !ref.current) return;
      if (reduce) return onDone();
      // a short beat on the open circle, then the story shows through
      fade = gsap.to(ref.current, { opacity: 0, duration: 0.4, delay: 0.15, ease: 'power1.out', onComplete: onDone });
    });
    return () => {
      live = false;
      fade?.kill();
    };
  }, [ready, reduce, onDone]);

  return (
    <div ref={ref} className="sc-curtain" role="status" aria-live="polite">
      <div className="sc-in">
        <Vigie mood="following" tone="light" size={84} />
        <span className="sc-label">{t('Opening the story…')}</span>
        {title && (
          <span className="sc-title">
            <Title text={title} />
          </span>
        )}
      </div>
    </div>
  );
}
