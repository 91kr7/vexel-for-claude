import { type MouseEvent, useState } from 'react';
import { BellIcon } from './icons/Icons';
import { ExitPresence, useLeaving } from './motion/ExitPresence';
import type { SessionSummary } from './sessions/live-session-store';
import type { ArrivedRequest } from './sessions/request-follower';
import { isRequestKnown, RequestText } from './sessions/RequestText';

export interface WaitingRequest {
  session: SessionSummary;
  arrival: number;
}

/** `opened` holds the arrivals of the requests that the user has opened. */
export function markOpened(
  opened: ReadonlySet<number>,
  requests: readonly ArrivedRequest[],
  openSessionId: string | null,
): ReadonlySet<number> {
  const request = requests.find(({ sessionId }) => sessionId === openSessionId);
  return !request || opened.has(request.arrival) ? opened : new Set([...opened, request.arrival]);
}

export function latestUnopenedRequest(
  requests: readonly ArrivedRequest[],
  sessions: readonly SessionSummary[],
  opened: ReadonlySet<number>,
): WaitingRequest | undefined {
  for (const { sessionId, arrival } of [...requests].reverse()) {
    const session = sessions.find(({ id }) => id === sessionId);
    if (session?.state === 'needs_input' && !opened.has(arrival)) return { session, arrival };
  }
  return undefined;
}

const NONE: ReadonlySet<number> = new Set();

export function useNeedsInputSnackbar(
  sessions: readonly SessionSummary[],
  requests: readonly ArrivedRequest[],
  openSessionId: string | null,
): WaitingRequest | undefined {
  const [savedOpened, setSavedOpened] = useState(NONE);
  const opened = markOpened(savedOpened, requests, openSessionId);
  if (opened !== savedOpened) setSavedOpened(opened);
  return latestUnopenedRequest(requests, sessions, opened);
}

function projectName(folder: string): string {
  const segments = folder.split('/').filter(Boolean);
  return segments[segments.length - 1] ?? folder;
}

function SnackbarBox({ request: { session, arrival }, onOpen }: { request: WaitingRequest; onOpen: (sessionId: string) => void }) {
  const leaving = useLeaving();
  // The second press of a double click would open the session of the next notice.
  const open = (event: MouseEvent) => {
    if (!leaving && event.detail <= 1) onOpen(session.id);
  };
  return (
    <div className={leaving ? 'snackbar vx-surface-2 vx-popup-glass is-leaving' : 'snackbar vx-surface-2 vx-popup-glass'} aria-hidden={leaving || undefined}>
      <BellIcon />
      {/* A new element for each request: the same text is announced again. */}
      <div key={arrival} className="snackbar-text">
        <p className="snackbar-title">
          <b>{projectName(session.folder)}</b> needs your input
        </p>
        {!session.external && isRequestKnown(session) && (
          <p className="snackbar-request">
            <RequestText session={session} />
          </p>
        )}
      </div>
      <button type="button" className="button-primary snackbar-action" onClick={open}>
        {session.external ? 'Open' : 'Reply'}
      </button>
    </div>
  );
}

interface NeedsInputSnackbarProps {
  request: WaitingRequest | undefined;
  onOpen: (sessionId: string) => void;
}

// The status region stays on the page while it is empty: a region that comes with its text is often not announced.
export function NeedsInputSnackbar({ request, onOpen }: NeedsInputSnackbarProps) {
  return (
    <div className="snackbar-region" role="status">
      <ExitPresence>{request && <SnackbarBox request={request} onOpen={onOpen} />}</ExitPresence>
    </div>
  );
}
