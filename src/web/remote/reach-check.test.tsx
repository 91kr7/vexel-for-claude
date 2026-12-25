// @vitest-environment jsdom
// Tests of plan-android_install, batch use-without-browser-bars: ReachCheck spec.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, rerenderLast, run, unmountAll } from '../settings/settings-test-support';
import { checkReach, showUnreachable, useReachCheck } from './reach-check';
import { onWake } from './wake-signal';

type Reply = () => Promise<Response>;
const http = (status: number): Reply => () => Promise.resolve(new Response('{}', { status }));
const refused: Reply = () => Promise.reject(new TypeError('Failed to fetch'));

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const woken = vi.fn();
let visibility: DocumentVisibilityState;
let stopWake: () => void;

/** A PC that lost its power: the request ends only when the page stops it. */
const silent = (_url: string, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))));

function Page({ active }: { active: boolean }) {
  return <output>{useReachCheck(active) ? 'unreachable' : 'reachable'}</output>;
}

const pass = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  run(() => undefined);
};
const state = (host: HTMLElement) => host.textContent;
const requests = () => fetchMock.mock.calls.length;

function show(next: DocumentVisibilityState): void {
  visibility = next;
  run(() => document.dispatchEvent(new Event('visibilitychange')));
}

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(http(200));
  woken.mockReset();
  stopWake = onWake(woken);
});

afterEach(() => {
  stopWake();
  unmountAll();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('checkReach', () => {
  // plan-android_install: decision "Reach check"
  it.each([200, 401, 404, 500])('counts a %i as an answer', async (status) => {
    fetchMock.mockImplementation(http(status));
    await expect(checkReach()).resolves.toBe(true);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/access-kind']);
  });

  // plan-android_install/REQ-14
  it('gives false after a network error', async () => {
    fetchMock.mockImplementation(refused);
    await expect(checkReach()).resolves.toBe(false);
  });

  // plan-android_install/REQ-14: a PC that lost its power never answers
  it('gives false after 5 seconds with no answer', async () => {
    fetchMock.mockImplementation(silent);
    const ended = vi.fn();
    void checkReach().then(ended);
    await pass(4_900);
    expect(ended).not.toHaveBeenCalled();
    await pass(200);
    expect(ended.mock.calls).toEqual([[false]]);
  });

  // spec ReachCheck: a call during a check gets the result of that check
  it('joins the running check', async () => {
    fetchMock.mockImplementation(silent);
    const both = Promise.all([checkReach(), checkReach()]);
    await pass(5_000);
    await expect(both).resolves.toEqual([false, false]);
    expect(requests()).toBe(1);
  });
});

describe('useReachCheck', () => {
  // plan-android_install: decision "Reach check"
  it('checks at once, then every 10 seconds', async () => {
    const host = mount(<Page active />);
    expect(requests()).toBe(1);
    await pass(9_900);
    expect(requests()).toBe(1);
    await pass(200);
    expect(requests()).toBe(2);
    await pass(10_000);
    expect(requests()).toBe(3);
    expect(state(host)).toBe('reachable');
  });

  // plan-android_install: decision "Where the new controls appear"
  it('does nothing while it is not active', async () => {
    fetchMock.mockImplementation(refused);
    const host = mount(<Page active={false} />);
    await pass(60_000);
    show('hidden');
    show('visible');
    await pass(60_000);
    expect(requests()).toBe(0);
    expect(state(host)).toBe('reachable');
  });

  // plan-android_install/REQ-14: two failures in a row
  it.each([
    ['refuses', refused],
    ['never answers', silent],
  ])('says that the PC cannot be reached at the second failure, when the PC %s', async (_name, reply) => {
    fetchMock.mockImplementation(reply);
    const host = mount(<Page active />);
    await pass(9_900);
    expect(state(host)).toBe('reachable');
    await pass(5_200);
    expect(state(host)).toBe('unreachable');
  });

  // spec ReachCheck: two failures in a row, so an answer between them starts the count again
  it('forgets a failure after an answer', async () => {
    fetchMock.mockImplementationOnce(refused).mockImplementationOnce(http(401)).mockImplementationOnce(refused);
    const host = mount(<Page active />);
    await pass(20_100);
    expect(requests()).toBe(3);
    expect(state(host)).toBe('reachable');
    expect(woken).not.toHaveBeenCalled();
  });

  // plan-android_install/REQ-16: the first answer ends the state and opens the live connections again
  it('goes back to reachable at the first answer, and wakes the live connections once', async () => {
    fetchMock.mockImplementation(refused);
    const host = mount(<Page active />);
    await pass(10_100);
    expect(state(host)).toBe('unreachable');
    expect(woken).not.toHaveBeenCalled();
    fetchMock.mockImplementation(http(401));
    await pass(10_000);
    expect(state(host)).toBe('reachable');
    await pass(20_000);
    expect(woken).toHaveBeenCalledTimes(1);
  });

  // spec ReachCheck: showUnreachable needs no second failure
  it('says that the PC cannot be reached at showUnreachable, until the next answer', async () => {
    const host = mount(<Page active />);
    await pass(0);
    run(showUnreachable);
    expect(state(host)).toBe('unreachable');
    await pass(10_000);
    expect(state(host)).toBe('reachable');
  });

  // plan-android_install: decision "Reach check": only while the page is visible, and at once when it becomes visible
  it('stops while the page is hidden, and checks at once when it shows again', async () => {
    mount(<Page active />);
    await pass(0);
    show('hidden');
    await pass(60_000);
    expect(requests()).toBe(1);
    show('visible');
    expect(requests()).toBe(2);
    await pass(10_000);
    expect(requests()).toBe(3);
  });

  // spec ReachCheck: a page that becomes visible starts the count of the failures again
  it('counts again from zero when the page shows again', async () => {
    fetchMock.mockImplementation(refused);
    const host = mount(<Page active />);
    await pass(0);
    show('hidden');
    show('visible');
    await pass(0);
    expect(state(host)).toBe('reachable');
    await pass(10_000);
    expect(state(host)).toBe('unreachable');
  });

  // spec ReachCheck: a check of a page that gets hidden counts for nothing
  it('gives undefined for a check stopped by a hidden page', async () => {
    fetchMock.mockImplementation(silent);
    const host = mount(<Page active />);
    const answer = checkReach();
    show('hidden');
    await expect(answer).resolves.toBeUndefined();
    await pass(60_000);
    expect(requests()).toBe(1);
    expect(state(host)).toBe('reachable');
  });

  // spec ReachCheck: not active, or the page goes → no check, and the state is reachable
  it('ends the checks and the state when it is no longer active', async () => {
    fetchMock.mockImplementation(refused);
    const host = mount(<Page active />);
    await pass(10_100);
    expect(state(host)).toBe('unreachable');
    rerenderLast(<Page active={false} />);
    expect(state(host)).toBe('reachable');
    await pass(60_000);
    expect(requests()).toBe(2);
    rerenderLast(<Page active />);
    await pass(0);
    expect(state(host), 'the old failures do not count').toBe('reachable');
    unmountAll();
    await pass(60_000);
    expect(requests()).toBe(3);
  });
});
