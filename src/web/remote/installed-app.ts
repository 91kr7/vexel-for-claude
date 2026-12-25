import { useLayoutEffect, useSyncExternalStore } from 'react';
import type { AccessKind } from './access-kind';

/** Also the one condition of the login page, which is always remote. */
export const INSTALLED_APP_QUERY = '(display-mode: standalone) and (pointer: coarse)';

const MARK = 'data-installed-app';

const listeners = new Set<() => void>();
let installed = false;

function setInstalled(value: boolean): void {
  if (value === installed) return;
  installed = value;
  document.documentElement.toggleAttribute(MARK, value);
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether the page runs in the app installed on the phone. */
export function isInstalledApp(): boolean {
  return installed;
}

export function useInstalledApp(): boolean {
  return useSyncExternalStore(subscribe, isInstalledApp, () => false);
}

/** Keeps the rule up to date. The page calls it once. */
export function useInstalledAppRule(kind: AccessKind | null): boolean {
  useLayoutEffect(() => {
    const media = window.matchMedia?.(INSTALLED_APP_QUERY);
    if (!media || kind === 'local') return;
    const follow = () => setInstalled(media.matches);
    follow();
    media.addEventListener('change', follow);
    return () => {
      media.removeEventListener('change', follow);
      setInstalled(false);
    };
  }, [kind]);
  return useInstalledApp();
}
