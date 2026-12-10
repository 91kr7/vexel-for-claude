// @vitest-environment jsdom
// SessionView, a file dropped on a hosted WSL session: plan-windows_native/REQ-76.
import { flushSync } from 'react-dom';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const disposable = () => ({ dispose() {} });

class FakeTerminal {
  static last: FakeTerminal | undefined;
  cols = 100;
  rows = 30;
  options: Record<string, unknown> = {};
  pasted: string[] = [];
  constructor() {
    // Members the test does not care about answer with a disposable.
    const proxy = new Proxy(this, {
      get: (target, key, receiver) => (key in target ? Reflect.get(target, key, receiver) : () => disposable()),
    });
    FakeTerminal.last = proxy;
    return proxy;
  }
  paste(text: string) {
    this.pasted.push(text);
  }
}

vi.mock('@xterm/xterm', () => ({ Terminal: FakeTerminal }));
vi.mock('@xterm/xterm/css/xterm.css', () => ({}));
vi.mock('@xterm/addon-search', () => ({
  SearchAddon: class {
    onDidChangeResults = () => disposable();
    activate() {}
    dispose() {}
  },
}));
vi.mock('./web-address-links', () => ({ loadWebAddressLinks: () => disposable() }));

class FakeSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = FakeSocket.CONNECTING;
  binaryType = 'blob';
  constructor(readonly url: string) {
    super();
  }
  send() {}
  close() {
    this.readyState = FakeSocket.CLOSED;
  }
}

const { SessionView } = await import('./SessionView');

const DROPPED = 'C:\\Users\\me\\My Docs\\plan.md';
let root: Root | undefined;
let routeAnswer: () => Response;
let calls: { url: string; body: unknown }[];

beforeEach(() => {
  calls = [];
  routeAnswer = () => new Response(JSON.stringify({ paths: ['/mnt/c/Users/me/My Docs/plan.md'] }), { status: 200, headers: { 'content-type': 'application/json' } });
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/dropped-paths')) {
        calls.push({ url, body: JSON.parse(String(init?.body)) });
        return Promise.resolve(routeAnswer());
      }
      return new Promise(() => {});
    }),
  );
  vi.stubGlobal('navigator', { ...navigator, platform: 'Win32' });
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: () => Promise.resolve([]) } });
  window.desktopBridge = { reportOpenSession() {}, onOpenSession: () => () => {}, getPathForFile: (file: File) => file.name };
  document.documentElement.setAttribute('data-backend-platform', 'windows');
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  document.documentElement.removeAttribute('data-backend-platform');
  delete window.desktopBridge;
  vi.unstubAllGlobals();
});

const summary = (environment: string, state: 'idle' | 'ended' = 'idle') => ({
  id: 's1',
  folder: '/home/me/demo',
  label: 'demo',
  state,
  lastActivity: '2026-12-09T10:00:00.000Z',
  environment,
});

async function show(environment: string, state: 'idle' | 'ended' = 'idle') {
  flushSync(() => root?.render(<SessionView sessionId="s1" session={summary(environment, state) as never} onLeaveTerminal={() => {}} />));
  await vi.waitFor(() => expect(FakeTerminal.last).toBeDefined());
  await vi.waitFor(() => expect(document.querySelector('.session-terminal-panel')).not.toBeNull());
}

function drop(path: string) {
  const panel = document.querySelector('.session-terminal-panel')!;
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files: [new File(['x'], path)] } });
  flushSync(() => panel.dispatchEvent(event));
}

const settle = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

describe('SessionView drop on a Windows backend', () => {
  it('a hosted WSL session asks the dropped path route and pastes the path the distribution sees, in Linux quoting', async () => {
    await show('Ubuntu');
    FakeTerminal.last!.pasted = [];
    drop(DROPPED);
    await settle();
    expect(calls).toEqual([{ url: '/api/sessions/s1/dropped-paths', body: { paths: [DROPPED] } }]);
    expect(FakeTerminal.last!.pasted).toEqual(["'/mnt/c/Users/me/My Docs/plan.md' "]);
  });

  it('pastes nothing when the route answers an error', async () => {
    routeAnswer = () => new Response(JSON.stringify({ error: 'not_wsl_session' }), { status: 409, headers: { 'content-type': 'application/json' } });
    await show('Ubuntu');
    FakeTerminal.last!.pasted = [];
    drop(DROPPED);
    await settle();
    expect(calls).toHaveLength(1);
    expect(FakeTerminal.last!.pasted).toEqual([]);
  });

  it('a Windows session pastes the Windows path with no route call', async () => {
    await show('Windows');
    FakeTerminal.last!.pasted = [];
    drop(DROPPED);
    await settle();
    expect(calls).toEqual([]);
    expect(FakeTerminal.last!.pasted).toEqual([`"${DROPPED}" `]);
  });
});
