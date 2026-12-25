import { useState } from 'react';
import { checkReach, showUnreachable } from './reach-check';

export interface SafeReload {
  busy: boolean;
  reload: () => void;
}

/** Loads the page again only when the PC answers, so the browser never shows its own error page. */
export function useSafeReload(): SafeReload {
  const [busy, setBusy] = useState(false);
  const reload = async () => {
    if (busy) return;
    setBusy(true);
    const answered = await checkReach();
    if (answered) {
      window.location.reload();
      return;
    }
    if (answered === false) showUnreachable();
    setBusy(false);
  };
  return { busy, reload: () => void reload() };
}
