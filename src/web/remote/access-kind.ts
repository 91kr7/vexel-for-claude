import { useEffect, useState } from 'react';
import type { LoadStatus } from '../sessions/live-session-store';

export type AccessKind = 'local' | 'remote';

const RETRY_DELAY_MS = 2000;
const REQUEST_LIMIT_MS = 5000;

function openLoginPage(): void {
  window.location.replace('/login');
}

async function readAccessKind(signal: AbortSignal): Promise<AccessKind | 'logged-out' | 'unknown'> {
  try {
    const response = await fetch('/api/access-kind', { signal });
    if (response.status === 401) return 'logged-out';
    if (response.status !== 200) return 'unknown';
    const kind = ((await response.json()) as Record<string, unknown> | null)?.kind;
    return kind === 'local' || kind === 'remote' ? kind : 'unknown';
  } catch {
    return 'unknown';
  }
}

export function useAccessKind(listStatus: LoadStatus): AccessKind | null {
  const [kind, setKind] = useState<AccessKind | null>(null);
  const asking = kind === null || (kind === 'remote' && listStatus === 'error');

  useEffect(() => {
    if (!asking) return;
    let over = false;
    let request: AbortController | undefined;
    let limit: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      const current = new AbortController();
      request = current;
      limit = setTimeout(() => current.abort(), REQUEST_LIMIT_MS);
      const answer = await readAccessKind(current.signal);
      clearTimeout(limit);
      if (over) return;
      if (answer === 'logged-out') {
        openLoginPage();
        return;
      }
      if (answer !== 'unknown') setKind(answer);
      retry = setTimeout(() => void ask(), RETRY_DELAY_MS);
    };
    void ask();
    return () => {
      over = true;
      request?.abort();
      clearTimeout(limit);
      clearTimeout(retry);
    };
  }, [asking]);

  return kind;
}

/** `true` when the login is over; the login page then replaces the page. */
export async function logOut(): Promise<boolean> {
  try {
    const { status } = await fetch('/api/logout', { method: 'POST' });
    if (status !== 204 && status !== 401) return false;
  } catch {
    return false;
  }
  openLoginPage();
  return true;
}
