import { useState } from 'react';
import { RunningElsewhereWarning } from '../history/RunningElsewhereWarning';
import { Spinner } from '../feedback/ProgressIndicator';
import { LogInIcon } from '../icons/Icons';
import { useSessionCommand } from '../shortcut-channel';
import { ExitPresence } from '../motion/ExitPresence';

interface ResumeHereButtonProps {
  sessionId: string;
  onResumed: (id: string) => void;
  /** The session has ended: it runs nowhere, so no running-elsewhere warning. */
  ended?: boolean;
  /** The error to show, or `null` when a new attempt starts. */
  onError: (message: string | null) => void;
}

const ERROR_MESSAGES: Record<string, string> = {
  session_not_found: 'The session no longer exists.',
  folder_not_found: 'The project folder does not exist.',
};
const RESUME_FAILED = 'Could not resume the session.';

export function ResumeHereButton({ sessionId, onResumed, ended = false, onError }: ResumeHereButtonProps) {
  const [warning, setWarning] = useState(false);
  const [busy, setBusy] = useState(false);

  const resume = async () => {
    onError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/past-sessions/${encodeURIComponent(sessionId)}/resume`, { method: 'POST' });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        onError(ERROR_MESSAGES[body?.error ?? ''] ?? RESUME_FAILED);
        return;
      }
      const { id } = (await response.json()) as { id: string };
      onResumed(id);
    } catch {
      onError(RESUME_FAILED);
    } finally {
      setBusy(false);
    }
  };

  const start = () => (ended ? void resume() : setWarning(true));

  useSessionCommand('resume', start, !busy);

  return (
    <>
      <button type="button" className="button-primary resume-here-button" disabled={busy} aria-busy={busy || undefined} onClick={start}>
        {busy ? <Spinner /> : <LogInIcon />}
        <span className="button-text">Resume Here</span>
      </button>
      <ExitPresence>
        {warning && (
          <RunningElsewhereWarning
            onConfirm={() => {
              setWarning(false);
              void resume();
            }}
            onCancel={() => setWarning(false)}
          />
        )}
      </ExitPresence>
    </>
  );
}
