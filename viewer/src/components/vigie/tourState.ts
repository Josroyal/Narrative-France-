import { useSyncExternalStore } from 'react';

/* Tours speak as Vigie, so while one is open the docked Vigie steps aside (one Vigie per screen). */
let open = 0;
const listeners = new Set<() => void>();

export function markTourOpen(isOpen: boolean): void {
  open = Math.max(0, open + (isOpen ? 1 : -1));
  listeners.forEach((l) => l());
}

export function useAnyTourOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open > 0
  );
}

/* A view opened by one of Vigie's moves is already being explained by Vigie: its first-visit tour waits. */
let quietUntil = 0;
export function quietAutoTours(ms: number): void {
  quietUntil = Date.now() + ms;
}
export function autoToursQuiet(): boolean {
  return Date.now() < quietUntil;
}
