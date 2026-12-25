// @vitest-environment jsdom
// Tests of plan-remote_access, batch remote-use: SessionView on the wake signal. The terminal is a real one with no screen.
import type { Terminal as HeadlessTerminal } from '@xterm/headless';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWakeSignal } from '../remote/wake-signal';
import { mount, run, unmountAll } from '../settings/settings-test-support';

const shown: { terminal?: HeadlessTerminal } = {};

vi.mock('@xterm/xterm', async () => {
  const { default: headless } = await import('@xterm/headless');
  return {
    Terminal: class {
      constructor(options: object) {
        const terminal = new headless.Terminal({ ...options, allowProposedApi: true });
        shown.terminal = terminal;
        return new Proxy(terminal, {
          get(target, key) {
            if (!(key in target)) return () => ({ dispose() {} });
            const member = Reflect.get(target, key, target) as unknown;
            return typeof member === 'function' ? member.bind(target) : member;
          },
        });
      }
    },
  };
});
vi.mock('@xterm/xterm/css/xterm.css', () => ({}));
vi.mock('@xterm/addon-search', () => ({
  SearchAddon: class {
    onDidChangeResults = () => ({ dispose() {} });
    activate() {}
    dispose() {}
  },
}));
vi.mock('./web-address-links', () => ({ loadWebAddressLinks: () => ({ dispose() {} }) }));

class FakeSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static all: FakeSocket[] = [];
  readyState = FakeSocket.CONNECTING;
  sent: { type?: string; data?: string }[] = [];
  constructor(readonly url: string) {
    super();
    if (url.endsWith('/attach')) FakeSocket.all.push(this);
  }
  send(payload: string) {
    if (this.readyState !== FakeSocket.OPEN) throw new Error('send on a socket that is not open');
    this.sent.push(JSON.parse(payload) as { type?: string; data?: string });
  }
  close(code = 1000) {
    if (this.readyState === FakeSocket.CLOSED) return;
    this.serverCloses(code);
  }
  serverOpens(snapshot: string) {
    this.readyState = FakeSocket.OPEN;
    run(() => this.dispatchEvent(new Event('open')));
    this.receive(snapshot);
  }
  receive(data: string) {
    run(() => this.dispatchEvent(new MessageEvent('message', { data })));
  }
  serverCloses(code: number) {
    this.readyState = FakeSocket.CLOSED;
    run(() => this.dispatchEvent(Object.assign(new Event('close'), { code })));
  }
}

const { SessionView } = await import('./SessionView');

const LOST = 'Connection to the session lost.';
const wake = () => run(() => window.dispatchEvent(new Event('online')));
const type = (data: string) => shown.terminal!.input(data);
const typed = (socket: FakeSocket) => socket.sent.filter((frame) => frame.type === 'input').map((frame) => frame.data);
let host: HTMLElement;

async function terminalText(): Promise<string> {
  await new Promise<void>((resolve) => shown.terminal!.write('', resolve));
  const buffer = shown.terminal!.buffer.active;
  return Array.from({ length: buffer.length }, (_, row) => buffer.getLine(row)?.translateToString(true) ?? '').filter(Boolean).join('\n');
}

function RemotePage() {
  useWakeSignal('remote');
  return <SessionView sessionId="s1" onLeaveTerminal={() => {}} />;
}

/** The view with its first connection open. */
async function show(snapshot: string): Promise<FakeSocket> {
  host = mount(<RemotePage />);
  await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1));
  const [socket] = FakeSocket.all;
  socket!.serverOpens(snapshot);
  return socket!;
}

beforeEach(() => {
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('fetch', () => new Promise(() => {}));
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: () => Promise.resolve([]) } });
});

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

describe('SessionView on the wake signal', () => {
  // plan-remote_access/REQ-35, REQ-36
  it('attaches again at once in place of a silent connection, and the new snapshot replaces the terminal content', async () => {
    const silent = await show('before\r\n');
    wake();
    expect(FakeSocket.all).toHaveLength(2);
    expect(silent.readyState).toBe(FakeSocket.CLOSED);
    expect(await terminalText(), 'the content stays until the snapshot, with no line').toBe('before');
    FakeSocket.all[1]!.serverOpens('before\r\nafter\r\n');
    silent.receive('late\r\n');
    FakeSocket.all[1]!.receive('live\r\n');
    expect(await terminalText()).toBe('before\nafter\nlive');
    expect(host.textContent).not.toContain(LOST);
    expect(FakeSocket.all[1]!.sent[0]?.type).toBe('resize');
    await new Promise((resolve) => setTimeout(resolve, 2_500));
    expect(FakeSocket.all, 'no further connection').toHaveLength(2);
  });

  // plan-remote_access/REQ-34, REQ-36
  it('keeps the input typed while the new connection opens, and sends it once', async () => {
    const silent = await show('before\r\n');
    wake();
    type('a');
    type('b');
    FakeSocket.all[1]!.serverOpens('before\r\n');
    type('c');
    expect(typed(FakeSocket.all[1]!)).toEqual(['a', 'b', 'c']);
    expect(typed(silent)).toEqual([]);
  });

  // plan-remote_access/REQ-36: also during the 2 s wait
  it('attaches at once after a lost connection, and the error goes with the first frame', async () => {
    (await show('before\r\n')).serverCloses(1006);
    expect(host.textContent).toContain(LOST);
    expect(await terminalText()).toContain('[Session disconnected]');
    wake();
    expect(FakeSocket.all).toHaveLength(2);
    FakeSocket.all[1]!.serverOpens('after\r\n');
    expect(host.textContent).not.toContain(LOST);
    expect(await terminalText()).toBe('after');
  });

  // spec SessionView: a new connection that fails follows the normal rules
  it('shows the lost connection when the new one fails, and tries again', async () => {
    await show('before\r\n');
    wake();
    FakeSocket.all[1]!.serverCloses(1006);
    expect(host.textContent).toContain(LOST);
    expect(await terminalText()).toContain('[Session disconnected]');
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(3), { timeout: 8000, interval: 50 });
  });

  // spec SessionView: the signal does nothing when the session is over
  it.each([1000, 4404])('opens nothing after a close with %i', async (code) => {
    (await show('before\r\n')).serverCloses(code);
    wake();
    expect(FakeSocket.all).toHaveLength(1);
  });
});
