// @vitest-environment jsdom
// Tests of plan-remote_access, batch remote-use: the live connections of the page on the wake signal. SessionView has its own file.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTurn } from '../activity/turn-store';
import { ConversationBody } from '../external/ConversationBody';
import { FakeWebSocket } from '../external/conversation-test-support';
import { ProjectMarkLiveStore } from '../folders/project-mark-live-store';
import { LiveSessionStore } from '../sessions/live-session-store';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import { useWakeSignal } from './wake-signal';

const ORIGIN = 'https://vexel.example';
const sockets = () => FakeWebSocket.instances;
const last = () => sockets().at(-1)!;
const wake = () => run(() => window.dispatchEvent(new Event('online')));
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const open = (socket: FakeWebSocket) => {
  socket.readyState = 1;
  const event = new Event('open');
  socket.dispatchEvent(event);
  socket.onopen?.(event);
};

function RemotePage() {
  useWakeSignal('remote');
  return null;
}

let stop: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  FakeWebSocket.instances = [];
  vi.stubGlobal('WebSocket', FakeWebSocket);
  mount(<RemotePage />);
});

afterEach(() => {
  stop?.();
  stop = undefined;
  unmountAll();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** One new connection to the same address in place of the silent one, whose late frames and close count for nothing. */
async function expectReplaced(silent: FakeWebSocket): Promise<void> {
  expect(sockets()).toHaveLength(2);
  expect(last().url).toBe(silent.url);
  expect(silent.closedByPage).toBe(true);
  silent.serverClose();
  await pass(10_000);
  expect(sockets(), 'no further connection').toHaveLength(2);
}

describe('LiveSessionStore on the wake signal', () => {
  const summary = (id: string) => ({ id, folder: `/p/${id}`, label: id, state: 'idle', lastActivity: '2026-12-25T10:00:00.000Z' });
  let served: object[];
  let fetchMock: ReturnType<typeof vi.fn>;

  async function startStore(): Promise<LiveSessionStore> {
    served = [summary('a')];
    fetchMock = vi.fn(async () => new Response(JSON.stringify(served), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new LiveSessionStore(ORIGIN);
    stop = () => store.stop();
    store.start();
    open(last());
    await pass(0);
    expect(store.getSnapshot()).toHaveLength(1);
    return store;
  }

  // plan-remote_access/REQ-35, REQ-36
  it('replaces a silent connection at once and loads the list again, with the old list and status until then', async () => {
    const store = await startStore();
    const silent = last();
    served = [summary('a'), summary('b')];
    wake();
    expect(sockets()).toHaveLength(2);
    expect(store.getSnapshot().map(({ id }) => id)).toEqual(['a']);
    expect(store.getStatus()).toBe('ready');
    open(last());
    await pass(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().map(({ id }) => id)).toEqual(['a', 'b']);
    silent.receive({ type: 'session', session: summary('old') });
    last().receive({ type: 'session', session: summary('c') });
    expect(store.getSnapshot().map(({ id }) => id)).toEqual(['a', 'b', 'c']);
    await expectReplaced(silent);
  });

  // plan-remote_access/REQ-36
  it('does not wait the 2 seconds after a lost connection', async () => {
    const store = await startStore();
    const lost = last();
    lost.serverClose();
    await pass(500);
    wake();
    expect(sockets()).toHaveLength(2);
    open(last());
    await pass(10_000);
    expect(store.getStatus()).toBe('ready');
    expect(sockets()).toHaveLength(2);
  });

  // spec LiveSessionStore: only while the store runs
  it('opens nothing after stop()', async () => {
    (await startStore()).stop();
    wake();
    expect(sockets()).toHaveLength(1);
  });
});

describe('ProjectMarkLiveStore on the wake signal', () => {
  const marks = (store: ProjectMarkLiveStore) => [...store.getSnapshot().favorites];

  function startStore(): ProjectMarkLiveStore {
    const store = new ProjectMarkLiveStore(ORIGIN);
    stop = () => store.stop();
    store.start();
    open(last());
    last().receive({ type: 'project-marks', favorites: ['/a'] });
    return store;
  }

  // plan-remote_access/REQ-35, REQ-36
  it('replaces a silent connection at once and keeps the marks until a frame arrives', async () => {
    const store = startStore();
    const silent = last();
    wake();
    expect(sockets()).toHaveLength(2);
    open(last());
    expect(marks(store)).toEqual(['/a']);
    silent.receive({ type: 'project-marks', favorites: ['/old'] });
    last().receive({ type: 'project-marks', favorites: ['/b'] });
    expect(marks(store)).toEqual(['/b']);
    await expectReplaced(silent);
  });

  // plan-remote_access/REQ-36
  it('does not wait the 2 seconds after a lost connection, and opens nothing after stop()', async () => {
    const store = startStore();
    last().serverClose();
    await pass(500);
    wake();
    expect(sockets()).toHaveLength(2);
    open(last());
    await pass(10_000);
    expect(sockets()).toHaveLength(2);
    store.stop();
    wake();
    expect(sockets()).toHaveLength(2);
  });
});

describe('ConversationBody on the wake signal', () => {
  const user = (text: string) => ({ kind: 'user', text });
  const texts = (host: Element) => [...host.querySelectorAll('article')].map((article) => article.textContent ?? '');

  function show(): HTMLElement {
    const host = mount(<ConversationBody streamPath="/api/streams/one/conversation" contentPath="/api/streams/one/items" />);
    last().receive({ type: 'items', items: [user('first'), user('second')] });
    return host;
  }

  // plan-remote_access/REQ-35, REQ-36: no item shows twice
  it('replaces a silent connection at once, and the first frame replaces all the items', async () => {
    const host = show();
    const silent = last();
    wake();
    expect(sockets()).toHaveLength(2);
    expect(texts(host)).toHaveLength(2);
    last().receive({ type: 'items', items: [user('first'), user('second'), user('third')] });
    silent.receive({ type: 'items', items: [user('late')] });
    last().receive({ type: 'items', items: [user('fourth')] });
    const shown = texts(host);
    expect(shown).toHaveLength(4);
    ['first', 'second', 'third', 'fourth'].forEach((text, index) => expect(shown[index]).toContain(text));
    await expectReplaced(silent);
  });

  // plan-remote_access/REQ-36
  it('does not wait the 2 seconds after a lost connection', async () => {
    show();
    last().serverClose();
    await pass(500);
    wake();
    expect(sockets()).toHaveLength(2);
    last().receive({ type: 'items', items: [user('first')] });
    await pass(10_000);
    expect(sockets()).toHaveLength(2);
  });

  // spec ConversationBody: the signal does nothing when the attempts are over
  it('opens nothing for a conversation that is not available', () => {
    mount(<ConversationBody streamPath="/api/streams/one/conversation" contentPath="/api/streams/one/items" />);
    last().serverClose();
    wake();
    expect(sockets()).toHaveLength(1);
  });

  // spec ConversationBody: the signal does nothing when the attempts are over
  it('opens nothing after an attempt closed with 4404', async () => {
    show();
    last().serverClose();
    await pass(2_000);
    last().serverClose(4404);
    wake();
    expect(sockets()).toHaveLength(2);
  });
});

describe('useTurn on the wake signal', () => {
  const turn = (number: number) => ({ type: 'turn', turn: { number, groups: [], subagents: [] } });

  function Probe() {
    return <output>{JSON.stringify(useTurn('s1'))}</output>;
  }

  function show(): () => unknown {
    const host = mount(<Probe />);
    return () => JSON.parse(host.querySelector('output')!.textContent!) as unknown;
  }

  // plan-remote_access/REQ-35, REQ-36
  it('replaces a silent connection at once, and keeps the tree until its first frame', async () => {
    const state = show();
    last().receive(turn(1));
    const silent = last();
    wake();
    expect(sockets()).toHaveLength(2);
    expect(state()).toMatchObject({ status: 'loaded', turn: { number: 1 } });
    last().receive(turn(2));
    silent.receive(turn(9));
    expect(state()).toMatchObject({ status: 'loaded', turn: { number: 2 } });
    await expectReplaced(silent);
  });

  // plan-remote_access/REQ-36
  it('does not wait the 2 seconds after a lost connection', async () => {
    show();
    last().receive(turn(1));
    last().serverClose();
    await pass(500);
    wake();
    expect(sockets()).toHaveLength(2);
    last().receive(turn(1));
    await pass(10_000);
    expect(sockets()).toHaveLength(2);
  });

  // spec TurnStore: the signal does nothing when the attempts are over
  it('opens nothing when the turn is unavailable', () => {
    const state = show();
    last().serverClose();
    wake();
    expect(state()).toEqual({ status: 'unavailable' });
    expect(sockets()).toHaveLength(1);
  });
});
