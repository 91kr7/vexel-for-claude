import { useCallback, useState } from 'react';

export const LIST_HIDDEN_KEY = 'ai-client.list-hidden';

function readListHidden(): boolean {
  try {
    return window.localStorage.getItem(LIST_HIDDEN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function useListHidden(): [hidden: boolean, setHidden: (hidden: boolean) => void] {
  const [hidden, setHidden] = useState(readListHidden);
  const saveHidden = useCallback((next: boolean) => {
    setHidden(next);
    try {
      window.localStorage.setItem(LIST_HIDDEN_KEY, String(next));
    } catch {
      // The choice still applies to this page when the browser refuses to store it.
    }
  }, []);
  return [hidden, saveHidden];
}
