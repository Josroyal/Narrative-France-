import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'no_vigie_sim_on';

let vigieSimOn = (() => {
  try {
    return typeof window !== 'undefined' && window.sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
})();

const listeners = new Set<() => void>();

export function getVigieSim(): boolean {
  return vigieSimOn;
}

export function setVigieSim(next: boolean | ((prev: boolean) => boolean)): void {
  const resolved = typeof next === 'function' ? next(vigieSimOn) : next;
  if (resolved === vigieSimOn) return;
  vigieSimOn = resolved;
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(STORAGE_KEY, vigieSimOn ? '1' : '0');
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
  listeners.forEach((fn) => fn());
}

/**
 * Shared client-side toggle synchronizing Simulated Vigie consensus state
 * between AI Field and AI Case so switching tabs never silently flips a verdict.
 */
export function useVigieSim(): [boolean, (next: boolean | ((prev: boolean) => boolean)) => void] {
  const [on, setOn] = useState<boolean>(() => vigieSimOn);

  useEffect(() => {
    const sync = () => setOn(vigieSimOn);
    listeners.add(sync);
    setOn(vigieSimOn);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const update = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setVigieSim(next);
  }, []);

  return [on, update];
}
