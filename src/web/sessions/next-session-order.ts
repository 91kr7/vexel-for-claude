import type { SessionSummary } from './live-session-store';
import { groupSessions, type SessionOrder } from './session-order';

function keepsPlace(session: SessionSummary, previous: SessionOrder): boolean {
  const homeGroup = session.external ? 'external' : 'running';
  return session.state === 'needs_input' && (previous[homeGroup]?.includes(session.id) ?? false);
}

export function nextSessionOrder(previous: SessionOrder, sessions: readonly SessionSummary[]): SessionOrder {
  // The idle copy of a waiting session holds its place in the home group.
  const placeholders = sessions.filter((session) => keepsPlace(session, previous)).map((session) => ({ ...session, state: 'idle' as const }));
  const next: SessionOrder = {};
  for (const group of groupSessions([...sessions, ...placeholders], previous)) next[group.id] = group.sessions.map((session) => session.id);
  return next;
}
