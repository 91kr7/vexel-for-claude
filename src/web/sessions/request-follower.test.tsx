// @vitest-environment jsdom
// Tests of plan-needs_input_signal, batch session-card-state: RequestFollower.
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import type { LoadStatus, SessionState, SessionSummary } from './live-session-store';
import { type ArrivedRequest, type FollowedRequests, followRequests, useRequestFollower } from './request-follower';

const session = (id: string, state: SessionState, requestMark?: number, extra: Partial<SessionSummary> = {}): SessionSummary => ({
  id,
  folder: `/home/dev/${id}`,
  label: id,
  state,
  lastActivity: '2026-12-29T10:00:00.000Z',
  ...(requestMark === undefined ? {} : { requestMark }),
  ...extra,
});
const external = (id: string, state: SessionState) => session(id, state, undefined, { external: true });

/** Follows the lists one after the other, and gives each result. */
const follow = (...lists: SessionSummary[][]) => {
  const results: FollowedRequests[] = [];
  for (const list of lists) results.push(followRequests(results.at(-1), list));
  return results;
};
const idsOf = (result: FollowedRequests | undefined) => result?.arrived.map(({ sessionId }) => sessionId);
const arrivalOf = (result: FollowedRequests | undefined, id: string) => result?.arrived.find(({ sessionId }) => sessionId === id)?.arrival;

describe('followRequests', () => {
  // plan-needs_input_signal/REQ-5, REQ-6: how many requests of session "a" count as new, over a series of lists
  it.each<[string, SessionSummary[][], number]>([
    ['a hosted session that waits in the first list', [[session('a', 'needs_input', 1)], [session('a', 'needs_input', 1)]], 0],
    ['an external session that waits in the first list', [[external('a', 'needs_input')], [external('a', 'needs_input')]], 0],
    ['a hosted session that starts to wait', [[session('a', 'working')], [session('a', 'needs_input', 1)]], 1],
    ['an external session that starts to wait', [[external('a', 'working')], [external('a', 'needs_input')]], 1],
    ['a refresh while it waits', [[session('a', 'working')], [session('a', 'needs_input', 1)], [session('a', 'needs_input', 1, { label: 'New name' })]], 1],
    ['a second mark while the state stays', [[session('a', 'needs_input', 1)], [session('a', 'needs_input', 2)], [session('a', 'needs_input', 3)]], 2],
    ['the same mark again after another state', [[session('a', 'working')], [session('a', 'needs_input', 1)], [session('a', 'working')], [session('a', 'needs_input', 1)]], 1],
    ['an external session that waits twice', [[external('a', 'idle')], [external('a', 'needs_input')], [external('a', 'working')], [external('a', 'needs_input')]], 2],
    ['a hosted session that is not in the list before', [[], [session('a', 'needs_input', 1)]], 1],
    ['an external session that is not in the list before', [[], [external('a', 'needs_input')]], 1],
  ])('%s', (_name, lists, expected) => {
    const arrivals = follow(...lists).map((result) => arrivalOf(result, 'a'));
    expect(new Set(arrivals.filter((arrival) => arrival !== undefined)).size).toBe(expected);
  });

  // RequestFollower: one request per session, the latest last
  it('gives the latest request of each session in order of arrival, and a new one goes to the end', () => {
    const results = follow(
      [session('a', 'working'), session('b', 'working')],
      [session('a', 'needs_input', 1), session('b', 'working')],
      [session('a', 'needs_input', 1), session('b', 'needs_input', 1)],
      [session('a', 'needs_input', 2), session('b', 'needs_input', 1)],
    );
    expect(results.map(idsOf)).toEqual([[], ['a'], ['a', 'b'], ['b', 'a']]);
    const last = results.at(-1);
    expect(arrivalOf(last, 'a')).toBeGreaterThan(arrivalOf(last, 'b')!);
  });

  it('orders the requests that come in one list by their last activity', () => {
    const at = (time: string) => ({ lastActivity: `2026-12-29T${time}.000Z` });
    const [, result] = follow(
      [session('a', 'working'), session('b', 'working')],
      [session('a', 'needs_input', 1, at('10:00:09')), session('b', 'needs_input', 1, at('10:00:05'))],
    );
    expect(idsOf(result)).toEqual(['b', 'a']);
  });

  it('keeps a request after its session stops waiting, and drops it when the session leaves the list', () => {
    const results = follow([session('a', 'working')], [session('a', 'needs_input', 1)], [session('a', 'working')], []);
    expect(results.map(idsOf)).toEqual([[], ['a'], ['a'], []]);
  });

  // A new array would run the effects of its readers again.
  it('gives the same array when nothing arrives and no session goes', () => {
    const [, second, third] = follow([session('a', 'working')], [session('a', 'needs_input', 1)], [session('a', 'needs_input', 1), session('b', 'idle')]);
    expect(third?.arrived).toBe(second?.arrived);
  });
});

describe('useRequestFollower', () => {
  // plan-needs_input_signal/REQ-5, REQ-6
  it('takes the first ready list as the start, and gives a request that came while the connection was lost', () => {
    let given: readonly ArrivedRequest[] = [];
    const Reader = ({ sessions, status }: { sessions: SessionSummary[]; status: LoadStatus }) => {
      given = useRequestFollower(sessions, status);
      return null;
    };
    const root = createRoot(document.createElement('div'));
    const show = (status: LoadStatus, ...sessions: SessionSummary[]) => {
      flushSync(() => root.render(<Reader sessions={sessions} status={status} />));
      return given.map(({ sessionId }) => sessionId);
    };
    expect(show('loading')).toEqual([]);
    expect(show('ready', session('a', 'needs_input', 1), session('b', 'working'))).toEqual([]);
    expect(show('error', session('a', 'needs_input', 1), session('b', 'working'))).toEqual([]);
    expect(show('ready', session('a', 'needs_input', 1), session('b', 'needs_input', 1))).toEqual(['b']);
    root.unmount();
  });
});
