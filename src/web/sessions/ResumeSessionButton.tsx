import { type ReactNode, useState } from 'react';
import { Spinner } from '../feedback/ProgressIndicator';
import { RunningElsewhereWarning } from '../history/RunningElsewhereWarning';
import { HistoryIcon } from '../icons/Icons';
import { ExitPresence } from '../motion/ExitPresence';
import { requestResume } from './resume-ended-request';

export interface SessionResume {
  busy: boolean;
  error: string | null;
  start: () => void;
  warning: ReactNode;
}

export function useSessionResume(sessionId: string, onResumed?: (sessionId: string) => void): SessionResume {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resume = async (force: boolean) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    const outcome = await requestResume(sessionId, force);
    setBusy(false);
    if (outcome.kind === 'resumed') onResumed?.(outcome.sessionId);
    else if (outcome.kind === 'running-elsewhere') setAsking(true);
    else setError(outcome.message);
  };

  return {
    busy,
    error,
    start: () => void resume(false),
    warning: (
      <ExitPresence>
        {asking && (
          <RunningElsewhereWarning
            onConfirm={() => {
              setAsking(false);
              void resume(true);
            }}
            onCancel={() => setAsking(false)}
          />
        )}
      </ExitPresence>
    ),
  };
}

export function ResumeSessionButton({ resume }: { resume: SessionResume }) {
  return (
    <button
      type="button"
      className="button-primary resume-session-button"
      aria-disabled={resume.busy || undefined}
      aria-busy={resume.busy || undefined}
      onClick={resume.start}
    >
      {resume.busy ? <Spinner /> : <HistoryIcon />}
      <span className="button-text">Resume session</span>
    </button>
  );
}
