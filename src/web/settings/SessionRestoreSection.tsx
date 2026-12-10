import { useEffect, useId, useRef, useState } from 'react';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { loadSessionRestore, saveSessionRestore, type SessionRestoreChoices } from './session-restore-client';

interface SwitchProps {
  label: string;
  hint: string;
  on: boolean;
  disabled: boolean;
  onToggle: () => void;
}

function RestoreSwitch({ label, hint, on, disabled, onToggle }: SwitchProps) {
  const hintId = useId();
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-describedby={hintId}
        className="sound-switch"
        disabled={disabled}
        onClick={onToggle}
      >
        <span className="sound-switch-label">{label}</span>
        <span className="sound-switch-track" aria-hidden="true">
          <span className="sound-switch-knob" />
        </span>
      </button>
      <p id={hintId} className="session-restore-hint">
        {hint}
      </p>
    </>
  );
}

export function SessionRestoreSection() {
  const [choices, setChoices] = useState<SessionRestoreChoices | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void loadSessionRestore(controller.signal).then((loaded) => {
      if (controller.signal.aborted) return;
      setChoices(loaded);
      if (loaded === null) setError('Could not read these settings.');
    });
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, []);

  const change = (patch: Partial<SessionRestoreChoices>) => {
    if (choices === null || saving.current) return;
    saving.current = true;
    setChoices({ ...choices, ...patch });
    setError(null);
    void saveSessionRestore(patch).then((saved) => {
      saving.current = false;
      if (!mounted.current) return;
      setChoices(saved ?? choices);
      if (saved === null) setError('Could not save this setting. Try again.');
    });
  };

  const enabled = choices?.enabled === true;
  const startDistributions = choices?.startDistributions;
  return (
    <section className="sound-card" aria-label="Session Restore">
      <RestoreSwitch
        label="Restore open sessions at startup"
        hint="The sessions that are open when you quit resume at the next start. Work in progress stops when you quit."
        on={enabled}
        disabled={choices === null}
        onToggle={() => change({ enabled: !enabled })}
      />
      {startDistributions !== undefined && (
        <RestoreSwitch
          label="Start WSL to restore its sessions"
          hint="Starts a stopped WSL distribution when it had open sessions. When off, those sessions stay in the history."
          on={startDistributions}
          disabled={!enabled}
          onToggle={() => change({ startDistributions: !startDistributions })}
        />
      )}
      {error !== null && (
        <div className="session-restore-error">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </section>
  );
}
