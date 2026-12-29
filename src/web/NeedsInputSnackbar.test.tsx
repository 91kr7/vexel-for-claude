// @vitest-environment jsdom
import { flushSync } from 'react-dom';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { latestUnopenedRequest, NeedsInputSnackbar, useNeedsInputSnackbar } from './NeedsInputSnackbar';
import type { SessionSummary } from './sessions/live-session-store';
import type { ArrivedRequest } from './sessions/request-follower';

const session = (id: string, extra: Partial<SessionSummary> = {}): SessionSummary => ({
  id,
  folder: `/home/dev/progetti/${id}`,
  label: `etichetta ${id}`,
  state: 'needs_input',
  lastActivity: '2026-12-29T10:00:00.000Z',
  ...extra,
});
const request = (sessionId: string, arrival: number): ArrivedRequest => ({ sessionId, arrival });

describe('latestUnopenedRequest', () => {
  const two = [request('a', 1), request('b', 2)];

  // plan-needs_input_signal/REQ-20, REQ-21, REQ-22, REQ-23
  it.each<[string, ArrivedRequest[], SessionSummary[], number[], number | undefined]>([
    ['the latest arrival, also when another session was active later', two, [session('a', { lastActivity: '2026-12-29T10:09:00.000Z' }), session('b')], [], 2],
    ['the earlier request when the latest one is opened', two, [session('a'), session('b')], [2], 1],
    ['the earlier request when the session of the latest one works again', two, [session('a'), session('b', { state: 'working' })], [], 1],
    ['the earlier request when the session of the latest one left the list', two, [session('a')], [], 1],
    ['a new request of a session whose earlier one was opened', [request('b', 2), request('a', 3)], [session('a'), session('b')], [1, 2], 3],
    ['nothing when every request is opened', two, [session('a'), session('b')], [1, 2], undefined],
    ['nothing for a session that waits with no request since the page loaded', [], [session('a')], [], undefined],
  ])('gives %s', (_name, requests, sessions, opened, expected) => {
    expect(latestUnopenedRequest(requests, sessions, new Set(opened))?.arrival).toBe(expected);
  });
});

describe('NeedsInputSnackbar', () => {
  let root: Root;
  let host: HTMLElement;
  const onOpen = vi.fn();

  function Page({ sessions, requests, open }: { sessions: SessionSummary[]; requests: ArrivedRequest[]; open: string | null }) {
    return <NeedsInputSnackbar request={useNeedsInputSnackbar(sessions, requests, open)} onOpen={onOpen} />;
  }
  const show = (sessions: SessionSummary[], requests: ArrivedRequest[], open: string | null = null) =>
    flushSync(() => root.render(<Page sessions={sessions} requests={requests} open={open} />));
  const texts = () => [...host.querySelectorAll('p, button')].map((element) => element.textContent);
  const press = (detail: number) => flushSync(() => host.querySelector('button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail })));

  beforeEach(() => {
    vi.useFakeTimers();
    onOpen.mockReset();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(() => {
    root.unmount();
    host.remove();
    vi.useRealTimers();
  });

  // plan-needs_input_signal/REQ-17, REQ-18
  it.each<[string, Partial<SessionSummary>, string[]]>([
    ['a permission', { waitingTool: 'Bash' }, ['web-dashboard needs your input', 'Permission for Bash', 'Reply']],
    ['a question', { requestKind: 'question' }, ['web-dashboard needs your input', 'Claude has a question', 'Reply']],
    ['a hosted session with nothing known', {}, ['web-dashboard needs your input', 'Reply']],
    ['an external session', { external: true, waitingTool: 'Bash' }, ['web-dashboard needs your input', 'Open']],
  ])('says what is needed and names its button for %s', (_name, extra, expected) => {
    show([session('web-dashboard', extra)], [request('web-dashboard', 1)]);
    expect(texts()).toEqual(expected);
  });

  // plan-needs_input_signal/REQ-20, REQ-22, REQ-23
  it('does not come back for a request that the user opened and left, nor for one that arrived in the open session', () => {
    const sessions = [session('a'), session('b')];
    const titleAfter = (requests: ArrivedRequest[], open: string | null) => {
      show(sessions, requests, open);
      vi.advanceTimersByTime(1000);
      flushSync(() => {});
      return texts()[0];
    };
    expect(titleAfter([request('a', 1)], null)).toBe('a needs your input');
    expect(titleAfter([request('a', 1)], 'a'), 'opened').toBeUndefined();
    expect(titleAfter([request('a', 1)], null), 'left with no answer').toBeUndefined();
    expect(titleAfter([request('a', 1), request('b', 2)], 'b'), 'arrived in the open session').toBeUndefined();
    expect(titleAfter([request('a', 1), request('b', 2)], null), 'the open session is left').toBeUndefined();
    expect(titleAfter([request('b', 2), request('a', 3)], null), 'a new request').toBe('a needs your input');
  });

  // plan-needs_input_signal/REQ-20
  it('is still there after an hour', () => {
    show([session('a')], [request('a', 1)]);
    flushSync(() => vi.advanceTimersByTime(3_600_000));
    expect(texts()[0]).toBe('a needs your input');
  });

  // NeedsInputSnackbar spec: a double click opens only the first session
  it('opens the session that it shows, and a double click does not open the one that takes its place', () => {
    const sessions = [session('a'), session('b')];
    const requests = [request('a', 1), request('b', 2)];
    show(sessions, requests);
    press(1);
    show(sessions, requests, 'b');
    expect(texts()[0]).toBe('a needs your input');
    press(2);
    expect(onOpen.mock.calls).toEqual([['b']]);
    press(1);
    expect(onOpen.mock.calls).toEqual([['b'], ['a']]);
  });

  // plan-needs_input_signal/REQ-27
  it('puts each new request, also with the same text, in a status region that was on the page before it', () => {
    show([session('a', { state: 'working' })], []);
    const region = host.querySelector('[role="status"]')!;
    expect(region.textContent).toBe('');
    const announced = new MutationObserver(() => {});
    announced.observe(region, { childList: true, subtree: true, characterData: true });
    const newTexts = () => announced.takeRecords().flatMap(({ addedNodes }) => [...addedNodes].map((node) => node.textContent));

    show([session('a', { waitingTool: 'Bash' })], [request('a', 1)]);
    expect(newTexts().join()).toContain('a needs your inputPermission for Bash');
    show([session('a', { waitingTool: 'Bash' })], [request('a', 2)]);
    expect(newTexts().join()).toContain('a needs your inputPermission for Bash');
    expect(region.closest('[aria-hidden="true"]')).toBeNull();
  });
});
