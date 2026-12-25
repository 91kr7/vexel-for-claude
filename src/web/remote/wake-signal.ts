import { useEffect } from 'react';
import type { AccessKind } from './access-kind';

const MIN_HIDDEN_MS = 5000;

const listeners = new Set<() => void>();

/** Calls the listener when the live connections of the page may be dead; the result ends the calls. */
export function onWake(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Says that the live connections of the page may be dead. */
export function wake(): void {
  for (const listener of [...listeners]) listener();
}

export function useWakeSignal(kind: AccessKind | null): void {
  useEffect(() => {
    if (kind !== 'remote') return;
    const controller = new AbortController();
    const { signal } = controller;
    const isHidden = () => document.visibilityState === 'hidden';
    let hiddenAt = isHidden() ? Date.now() : undefined;
    document.addEventListener(
      'visibilitychange',
      () => {
        if (isHidden()) {
          hiddenAt = Date.now();
          return;
        }
        const longHidden = hiddenAt !== undefined && Date.now() - hiddenAt >= MIN_HIDDEN_MS;
        hiddenAt = undefined;
        if (longHidden) wake();
      },
      { signal },
    );
    window.addEventListener(
      'pageshow',
      (event) => {
        if (!event.persisted) return;
        hiddenAt = undefined;
        wake();
      },
      { signal },
    );
    window.addEventListener('online', wake, { signal });
    return () => controller.abort();
  }, [kind]);
}
