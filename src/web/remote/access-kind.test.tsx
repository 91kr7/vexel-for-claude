// @vitest-environment jsdom
// Tests of plan-remote_access, batch login: useAccessKind spec.
import { flushSync } from 'react-dom';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadStatus } from '../sessions/live-session-store';
import { type AccessKind, logOut, useAccessKind } from './access-kind';

const answer = (body: unknown, status = 200) => () => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(body), { status }));
const noAnswer = () => Promise.reject(new TypeError('Failed to fetch'));
/** A PC that lost its power: the request ends only when the page stops it. */
const silent = (_url: string, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))));

let root: Root;
let shown: AccessKind | null;
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const replace = vi.fn();

function Probe({ status }: { status: LoadStatus }) {
  shown = useAccessKind(status);
  return null;
}

const render = (status: LoadStatus) => flushSync(() => root.render(<Probe status={status} />));
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('location', { replace, assign: vi.fn(), href: 'https://a.example/' });
  fetchMock.mockReset();
  replace.mockReset();
  shown = null;
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  flushSync(() => root.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('useAccessKind', () => {
  // plan-remote_access/REQ-13
  it.each(['local', 'remote'] as const)('is null at first, then gives %s, read once', async (kind) => {
    fetchMock.mockImplementation(answer({ kind }));
    render('loading');
    expect(shown).toBeNull();
    await pass(0);
    expect(shown).toBe(kind);
    render('ready');
    await pass(60_000);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/access-kind']);
    expect(replace).not.toHaveBeenCalled();
  });

  // spec useAccessKind: no valid answer → asks again every 2 seconds
  it.each([
    ['no answer', noAnswer],
    ['a 500', answer({}, 500)],
    ['an unknown kind', answer({ kind: 'admin' })],
    ['null', answer(null)],
  ])('asks again every 2 seconds after %s, and stays unknown', async (_name, reply) => {
    fetchMock.mockImplementation(reply);
    render('ready');
    await pass(0);
    expect(shown).toBeNull();
    await pass(4100);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    fetchMock.mockImplementation(answer({ kind: 'local' }));
    await pass(2000);
    await pass(0);
    expect(shown).toBe('local');
    expect(replace).not.toHaveBeenCalled();
  });

  // plan-remote_access/REQ-31: the login is over
  it('opens the login page when the list loses its connection and the login is over', async () => {
    fetchMock.mockImplementation(answer({ kind: 'remote' }));
    render('ready');
    await pass(0);
    fetchMock.mockImplementation(answer({ error: 'login_required' }, 401));
    render('error');
    await pass(0);
    expect(replace.mock.calls).toEqual([['/login']]);
  });

  // plan-remote_access/REQ-31: decision "Login end on the page", no answer
  it('keeps the page while the backend does not answer, and stops asking when the list is back', async () => {
    fetchMock.mockImplementation(answer({ kind: 'remote' }));
    render('ready');
    await pass(0);
    fetchMock.mockImplementation(noAnswer);
    render('error');
    await pass(6100);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(shown).toBe('remote');
    expect(replace).not.toHaveBeenCalled();
    render('ready');
    await pass(20_000);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  // plan-remote_access/REQ-33: the local client never goes to the login page
  it('asks nothing more in the local client when the list loses its connection', async () => {
    fetchMock.mockImplementation(answer({ kind: 'local' }));
    render('ready');
    await pass(0);
    fetchMock.mockImplementation(answer({}, 401));
    render('error');
    await pass(20_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
  });

  // spec useAccessKind: requests never overlap, and an unmount stops them; plan-android_install/REQ-16: a request ends after 5 seconds
  it('ends a request with no answer after 5 seconds, asks again 2 seconds later, and stops at the unmount', async () => {
    fetchMock.mockImplementation(silent);
    render('ready');
    await pass(6_900);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await pass(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    flushSync(() => root.render(null));
    expect(fetchMock.mock.calls[1]![1]?.signal?.aborted).toBe(true);
    fetchMock.mockImplementation(answer({}, 401));
    await pass(20_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(replace).not.toHaveBeenCalled();
  });

  // plan-android_install/REQ-16
  it('gives the kind of a PC that answers again after a request with no answer', async () => {
    fetchMock.mockImplementationOnce(silent).mockImplementation(answer({ kind: 'remote' }));
    render('ready');
    await pass(7_100);
    await pass(0);
    expect(shown).toBe('remote');
  });
});

describe('logOut', () => {
  // plan-remote_access/REQ-32
  it.each([204, 401])('opens the login page and gives true after a %i', async (status) => {
    fetchMock.mockImplementation(answer({}, status));
    expect(await logOut()).toBe(true);
    expect(fetchMock.mock.calls[0]).toMatchObject(['/api/logout', { method: 'POST' }]);
    expect(replace.mock.calls).toEqual([['/login']]);
  });

  // plan-remote_access/REQ-32: the page never shows a logout that did not happen
  it.each([
    ['no answer', noAnswer],
    ['a 403', answer({}, 403)],
    ['a 500', answer({}, 500)],
  ])('gives false and keeps the page after %s', async (_name, reply) => {
    fetchMock.mockImplementation(reply);
    expect(await logOut()).toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });
});
