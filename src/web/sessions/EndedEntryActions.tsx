import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { Spinner } from '../feedback/ProgressIndicator';
import { RunningElsewhereWarning } from '../history/RunningElsewhereWarning';
import { HistoryIcon, XIcon } from '../icons/Icons';
import { useSessionCommand } from '../shortcut-channel';
import { ExitPresence } from '../motion/ExitPresence';
import { requestResume } from './resume-ended-request';

interface EndedEntryActionsProps {
  sessionId: string;
  resumable: boolean;
  open?: boolean;
  /** `false` when no card shows the session: only the shortcuts, the error and the warning are left. */
  buttons?: boolean;
  onResumed?: (sessionId: string) => void;
  /** Gets the error of a failed request, which then does not show here. */
  onError?: ((message: string) => void) | undefined;
}

type Action = 'dismiss' | 'resume';

const DISMISS_FAILED = 'Could not dismiss the session.';

export function EndedEntryActions({ sessionId, resumable, open = false, buttons = true, onResumed, onError }: EndedEntryActionsProps) {
  const [busy, setBusy] = useState<Action | null>(null);
  const [warning, setWarning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showError = onError ?? setError;

  const run = async (action: Action, request: () => Promise<void>) => {
    if (busy) return;
    setError(null);
    setBusy(action);
    await request();
    setBusy(null);
  };

  const dismiss = () =>
    run('dismiss', async () => {
      const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/dismiss`, { method: 'POST' }).catch(() => null);
      if (!response?.ok) showError(DISMISS_FAILED);
    });

  const resume = (force: boolean) =>
    run('resume', async () => {
      const outcome = await requestResume(sessionId, force);
      if (outcome.kind === 'resumed') onResumed?.(outcome.sessionId);
      else if (outcome.kind === 'running-elsewhere') setWarning(true);
      else showError(outcome.message);
    });

  useSessionCommand('dismiss', () => void dismiss(), open);
  useSessionCommand('resume', () => void resume(false), open && resumable);

  return (
    <>
      {buttons && (
        <div className={busy || warning ? 'ended-entry-actions shown' : 'ended-entry-actions'}>
          {resumable && (
            <button
              type="button"
              className="ended-entry-action"
              aria-label="Resume"
              title="Resume"
              aria-disabled={busy !== null || undefined}
              aria-busy={busy === 'resume' || undefined}
              onClick={() => void resume(false)}
            >
              {busy === 'resume' ? <Spinner /> : <HistoryIcon />}
            </button>
          )}
          <button
            type="button"
            className="ended-entry-action"
            aria-label="Dismiss"
            title="Dismiss"
            aria-disabled={busy !== null || undefined}
            aria-busy={busy === 'dismiss' || undefined}
            onClick={() => void dismiss()}
          >
            {busy === 'dismiss' ? <Spinner /> : <XIcon />}
          </button>
        </div>
      )}
      {error && <ErrorMessage className="ended-entry-error">{error}</ErrorMessage>}
      <ExitPresence>
        {warning &&
          // Outside the draggable list item, so a mouse move on the dialog cannot drag the entry.
          createPortal(
            <RunningElsewhereWarning
              onConfirm={() => {
                setWarning(false);
                void resume(true);
              }}
              onCancel={() => setWarning(false)}
            />,
            document.body,
          )}
      </ExitPresence>
    </>
  );
}
