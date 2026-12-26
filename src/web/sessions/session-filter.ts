import type { SessionSummary } from './live-session-store';

export type SessionFilter = 'all' | 'needs-input' | 'running' | 'favorites';

export function matchesFilter(session: SessionSummary, filter: SessionFilter): boolean {
  if (filter === 'needs-input') return session.state === 'needs_input';
  if (filter === 'running') return session.state === 'working';
  if (filter === 'favorites') return session.favorite === true;
  return true;
}

export function countMatching(sessions: readonly SessionSummary[], filter: SessionFilter): number {
  return sessions.filter((session) => matchesFilter(session, filter)).length;
}
