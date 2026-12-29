import { useState } from 'react';
import type { LoadStatus, SessionSummary } from './live-session-store';

/** The latest request of a session that arrived after the first loaded list. */
export interface ArrivedRequest {
  sessionId: string;
  /** Grows with each arrival in the page. */
  arrival: number;
}

interface SeenSession {
  needsInput: boolean;
  /** Kept while the session needs no input: the same mark can come back with a late event. */
  mark: number | undefined;
}

export interface FollowedRequests {
  seen: ReadonlyMap<string, SeenSession>;
  /** In order of arrival, one per session. */
  arrived: readonly ArrivedRequest[];
  arrivals: number;
}

function isNewRequest(session: SessionSummary, before: SeenSession | undefined): boolean {
  if (session.state !== 'needs_input') return false;
  if (session.requestMark !== undefined) return session.requestMark !== before?.mark;
  return before?.needsInput !== true;
}

export function followRequests(previous: FollowedRequests | undefined, sessions: readonly SessionSummary[]): FollowedRequests {
  const seen = new Map(
    sessions.map((session) => [
      session.id,
      { needsInput: session.state === 'needs_input', mark: session.requestMark ?? previous?.seen.get(session.id)?.mark },
    ]),
  );
  if (!previous) return { seen, arrived: [], arrivals: 0 };
  const fresh = sessions
    .filter((session) => isNewRequest(session, previous.seen.get(session.id)))
    .sort((a, b) => Date.parse(a.lastActivity) - Date.parse(b.lastActivity));
  const freshIds = new Set(fresh.map((session) => session.id));
  const kept = previous.arrived.filter(({ sessionId }) => seen.has(sessionId) && !freshIds.has(sessionId));
  if (fresh.length === 0 && kept.length === previous.arrived.length) return { ...previous, seen };
  return {
    seen,
    arrived: [...kept, ...fresh.map((session, index) => ({ sessionId: session.id, arrival: previous.arrivals + index + 1 }))],
    arrivals: previous.arrivals + fresh.length,
  };
}

const NONE: readonly ArrivedRequest[] = [];

export function useRequestFollower(sessions: readonly SessionSummary[], status: LoadStatus): readonly ArrivedRequest[] {
  const [followed, setFollowed] = useState<{ source?: readonly SessionSummary[]; requests?: FollowedRequests }>({});
  let current = followed;
  // While rendering, so a card starts to need input and pulses in the same frame.
  if (status === 'ready' && followed.source !== sessions) {
    current = { source: sessions, requests: followRequests(followed.requests, sessions) };
    setFollowed(current);
  }
  return current.requests?.arrived ?? NONE;
}
