import { useState } from 'react';

export const NAME_MAX_LENGTH = 200;
export const RENAME_FAILED = 'Could not rename the session.';

export interface SessionRename {
  value: string;
  setValue: (value: string) => void;
  busy: boolean;
  failed: boolean;
  save: () => Promise<void>;
}

/** The name field of a session: its text, and the request that saves it. */
export function useSessionRename(sessionId: string, label: string, onSaved: () => void): SessionRename {
  const [value, setValue] = useState(label);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    if (busy) return;
    if (value === label) {
      onSaved();
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/name`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: value }),
      });
      if (response.ok) {
        onSaved();
        return;
      }
      setFailed(true);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };

  return { value, setValue, busy, failed, save };
}
