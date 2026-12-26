import { useState } from 'react';
import { WarningDialog } from '../dialogs/WarningDialog';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { useSessionCommand } from '../shortcut-channel';
import type { SessionState } from './live-session-store';
import { ExitPresence } from '../motion/ExitPresence';

const STILL_WORKING = ' is still working. The current turn will be interrupted. You can resume the conversation from the history.';

interface StopSessionButtonProps {
  sessionId: string;
  state: SessionState | undefined;
  folderName?: string | undefined;
  /** A stop has left, or has failed. */
  onBusyChange?: (busy: boolean) => void;
}

/** The terminate action of an open session: it goes on, and shows its error, when the menu that starts it is closed. */
export function StopSessionButton({ sessionId, state, folderName, onBusyChange }: StopSessionButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [failed, setFailed] = useState(false);

  const changeBusy = (busy: boolean) => {
    setStopping(busy);
    onBusyChange?.(busy);
  };

  const stop = async () => {
    setConfirming(false);
    setFailed(false);
    changeBusy(true);
    // On success the action stays busy until the state becomes "ended".
    try {
      const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/stop`, { method: 'POST' });
      if (!response.ok) throw new Error(String(response.status));
    } catch {
      changeBusy(false);
      setFailed(true);
    }
  };
  const terminate = () => (state === 'working' ? setConfirming(true) : void stop());

  useSessionCommand('stop', terminate, state !== 'ended' && !stopping);

  if (state === 'ended') return null;

  return (
    <>
      {failed && <ErrorMessage className="session-alert">Could not terminate the session.</ErrorMessage>}
      <ExitPresence>
        {confirming && (
          <WarningDialog
            title="Terminate the Session?"
            description={
              <>
                {folderName ? <b>{folderName}</b> : 'The session'}
                {STILL_WORKING}
              </>
            }
            primaryLabel="Terminate"
            onPrimary={() => void stop()}
            onCancel={() => setConfirming(false)}
          />
        )}
      </ExitPresence>
    </>
  );
}
