// Tests of plan-mac_title_bar, batch window-buttons (REQ-16, REQ-17, REQ-18, REQ-21, REQ-23), and of plan-macos_support, batch mac-window
// (REQ-27 to REQ-30): WindowActions spec. The platform-specific tests pass the platform, so they run the same on Linux and macOS.
import type { BrowserWindow, IpcMain } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import { connectWindowActions } from './window-actions.js';

type Listener = (...args: unknown[]) => unknown;

function fakeIpc() {
  const on = new Map<string, Listener>();
  const handle = new Map<string, Listener>();
  const ipc = {
    on: (channel: string, listener: Listener) => {
      on.set(channel, listener);
      return ipc;
    },
    handle: (channel: string, listener: Listener) => {
      handle.set(channel, listener);
    },
  };
  return {
    ipc: ipc as unknown as Pick<IpcMain, 'on' | 'handle'>,
    send(channel: string, sender: unknown) {
      const listener = on.get(channel);
      expect(listener, `a listener on ${channel}`).toBeDefined();
      listener!({ sender });
    },
    async invoke(channel: string, sender: unknown) {
      const listener = handle.get(channel);
      expect(listener, `a handler on ${channel}`).toBeDefined();
      return await listener!({ sender });
    },
  };
}

function fakeWindow(maximized = false) {
  const events = new Map<string, Listener[]>();
  const state = { maximized, destroyed: false };
  const webContents = { send: vi.fn() };
  const addListener = (event: string, listener: Listener) => {
    events.set(event, [...(events.get(event) ?? []), listener]);
    return window;
  };
  const window = {
    webContents,
    on: addListener,
    addListener,
    once: addListener,
    isDestroyed: () => state.destroyed,
    isMaximized: () => state.maximized,
    close: vi.fn(),
    minimize: vi.fn(),
    maximize: vi.fn(() => {
      state.maximized = true;
    }),
    unmaximize: vi.fn(() => {
      state.maximized = false;
    }),
    hide: vi.fn(),
    show: vi.fn(),
  };
  return {
    window,
    state,
    asWindow: window as unknown as BrowserWindow,
    emit(event: string) {
      for (const listener of events.get(event) ?? []) listener({});
    },
  };
}

function connected(maximized = false, quitApp?: () => void, platform?: NodeJS.Platform) {
  const ipc = fakeIpc();
  const win = fakeWindow(maximized);
  connectWindowActions(win.asWindow, ipc.ipc, quitApp, platform);
  return { ipc, win, own: win.window.webContents };
}

const CLOSE = 'desktop-bridge:window-close';
const MINIMIZE = 'desktop-bridge:window-minimize';
const TOGGLE = 'desktop-bridge:window-toggle-maximize';
const IS_MAXIMIZED = 'desktop-bridge:window-is-maximized';
const MAXIMIZED = 'desktop-bridge:window-maximized';
const QUIT = 'desktop-bridge:app-quit';

describe('connectWindowActions', () => {
  // WindowActions contract, REQ-16: close asks the window's own close, never hides or shows it
  it('close from the window\'s own page calls window.close() and neither hides nor shows the window', () => {
    const { ipc, win, own } = connected();
    ipc.send(CLOSE, own);
    expect(win.window.close).toHaveBeenCalledTimes(1);
    expect(win.window.hide).not.toHaveBeenCalled();
    expect(win.window.show).not.toHaveBeenCalled();
  });

  // WindowActions contract, REQ-17
  it('minimize from the window\'s own page minimizes the window', () => {
    const { ipc, win, own } = connected();
    ipc.send(MINIMIZE, own);
    expect(win.window.minimize).toHaveBeenCalledTimes(1);
    expect(win.window.hide).not.toHaveBeenCalled();
  });

  // WindowActions contract, REQ-18: a window that is not maximized maximizes
  it('toggle maximize on a window that is not maximized maximizes it', () => {
    const { ipc, win, own } = connected(false);
    ipc.send(TOGGLE, own);
    expect(win.window.maximize).toHaveBeenCalledTimes(1);
    expect(win.window.unmaximize).not.toHaveBeenCalled();
  });

  // WindowActions contract, REQ-18: a maximized window restores
  it('toggle maximize on a maximized window restores it', () => {
    const { ipc, win, own } = connected(true);
    ipc.send(TOGGLE, own);
    expect(win.window.unmaximize).toHaveBeenCalledTimes(1);
    expect(win.window.maximize).not.toHaveBeenCalled();
  });

  // WindowActions contract, REQ-21, REQ-23: the state question answers the current maximized state
  it.each([true, false])('the state question answers the current maximized state (%s)', async (maximized) => {
    const { ipc, own } = connected(maximized);
    expect(await ipc.invoke(IS_MAXIMIZED, own)).toBe(maximized);
  });

  // WindowActions rule: a request from another web contents does nothing, and the state question gets false
  it('requests from another web contents do nothing and the state question answers false', async () => {
    const { ipc, win } = connected(true);
    const other = { send: vi.fn() };
    ipc.send(CLOSE, other);
    ipc.send(MINIMIZE, other);
    ipc.send(TOGGLE, other);
    expect(win.window.close).not.toHaveBeenCalled();
    expect(win.window.minimize).not.toHaveBeenCalled();
    expect(win.window.maximize).not.toHaveBeenCalled();
    expect(win.window.unmaximize).not.toHaveBeenCalled();
    expect(await ipc.invoke(IS_MAXIMIZED, other)).toBe(false);
  });

  // WindowActions contract, REQ-21: each maximize and unmaximize sends isMaximized() to the page
  it('each maximize and unmaximize of the window sends the maximized state to the page', () => {
    const { win, own } = connected(false);
    win.state.maximized = true;
    win.emit('maximize');
    win.state.maximized = false;
    win.emit('unmaximize');
    expect(own.send.mock.calls).toEqual([
      [MAXIMIZED, true],
      [MAXIMIZED, false],
    ]);
  });

  // WindowActions rule: after the window is destroyed, requests and state changes do nothing
  it('after the window is destroyed requests do nothing and state changes send nothing', () => {
    const { ipc, win, own } = connected(false);
    win.state.destroyed = true;
    ipc.send(CLOSE, own);
    ipc.send(MINIMIZE, own);
    ipc.send(TOGGLE, own);
    win.emit('maximize');
    win.emit('unmaximize');
    expect(win.window.close).not.toHaveBeenCalled();
    expect(win.window.minimize).not.toHaveBeenCalled();
    expect(win.window.maximize).not.toHaveBeenCalled();
    expect(win.window.unmaximize).not.toHaveBeenCalled();
    expect(own.send).not.toHaveBeenCalled();
  });

  // plan-app_processes/REQ-26: the quit request of the window's own page runs the quit flow of DesktopApp
  it('the quit request from the window\'s own page runs the quit flow once and touches no window', () => {
    const quitApp = vi.fn();
    const { ipc, win, own } = connected(false, quitApp);
    ipc.send(QUIT, own);
    expect(quitApp).toHaveBeenCalledTimes(1);
    expect(win.window.close).not.toHaveBeenCalled();
    expect(win.window.hide).not.toHaveBeenCalled();
  });

  it('a quit request from another web contents does nothing', () => {
    const quitApp = vi.fn();
    const { ipc } = connected(false, quitApp);
    ipc.send(QUIT, { send: vi.fn() });
    expect(quitApp).not.toHaveBeenCalled();
  });

  it('a quit request after the window is destroyed does nothing', () => {
    const quitApp = vi.fn();
    const { ipc, win, own } = connected(false, quitApp);
    win.state.destroyed = true;
    ipc.send(QUIT, own);
    expect(quitApp).not.toHaveBeenCalled();
  });

  it('a quit request with no quit flow given does nothing', () => {
    const { ipc, win, own } = connected(false);
    expect(() => ipc.send(QUIT, own)).not.toThrow();
    expect(win.window.close).not.toHaveBeenCalled();
  });
});

describe('connectWindowActions on Linux and macOS', () => {
  // plan-macos_support/REQ-27, REQ-28, REQ-29: the actions are the same on both platforms
  it.each(['linux', 'darwin'] as const)('%s: close, minimize, maximize and restore act on the window and never hide or show it', (platform) => {
    const { ipc, win, own } = connected(false, undefined, platform);
    ipc.send(CLOSE, own);
    ipc.send(MINIMIZE, own);
    ipc.send(TOGGLE, own);
    ipc.send(TOGGLE, own);
    expect(win.window.close).toHaveBeenCalledTimes(1);
    expect(win.window.minimize).toHaveBeenCalledTimes(1);
    expect(win.window.maximize).toHaveBeenCalledTimes(1);
    expect(win.window.unmaximize).toHaveBeenCalledTimes(1);
    expect(win.window.maximize.mock.invocationCallOrder[0]).toBeLessThan(win.window.unmaximize.mock.invocationCallOrder[0]!);
    expect(win.window.hide).not.toHaveBeenCalled();
    expect(win.window.show).not.toHaveBeenCalled();
  });

  it.each(['linux', 'darwin'] as const)('%s: each maximize and unmaximize sends the maximized state, also when it repeats', (platform) => {
    const { win, own } = connected(false, undefined, platform);
    win.state.maximized = true;
    win.emit('maximize');
    win.emit('maximize');
    win.state.maximized = false;
    win.emit('unmaximize');
    expect(own.send.mock.calls).toEqual([
      [MAXIMIZED, true],
      [MAXIMIZED, true],
      [MAXIMIZED, false],
    ]);
  });

  // WindowActions contract: on Linux a resize sends nothing
  it('linux: a resize sends nothing, also when the maximized state changed', () => {
    const { win, own } = connected(false, undefined, 'linux');
    win.state.maximized = true;
    win.emit('resize');
    win.state.maximized = false;
    win.emit('resize');
    expect(own.send).not.toHaveBeenCalled();
  });
});

describe('connectWindowActions on macOS: maximized state after a zoom', () => {
  // plan-macos_support/REQ-29, REQ-30: a zoom with no maximize or unmaximize event still reaches the page
  it.each([
    { from: false, to: true },
    { from: true, to: false },
  ])('a resize that changes the state from $from to $to sends $to once', ({ from, to }) => {
    const { win, own } = connected(from, undefined, 'darwin');
    win.state.maximized = to;
    win.emit('resize');
    win.emit('resize');
    expect(own.send.mock.calls).toEqual([[MAXIMIZED, to]]);
  });

  // The first state compared is the state when it connects
  it.each([false, true])('a resize that keeps the state of the connect time (%s) sends nothing', (maximized) => {
    const { win, own } = connected(maximized, undefined, 'darwin');
    win.emit('resize');
    expect(own.send).not.toHaveBeenCalled();
  });

  it('a resize after a maximize event that already sent the same state sends nothing more', () => {
    const { win, own } = connected(false, undefined, 'darwin');
    win.state.maximized = true;
    win.emit('maximize');
    win.emit('resize');
    expect(own.send.mock.calls).toEqual([[MAXIMIZED, true]]);
  });

  it('a maximize event sent before the zoom ends is followed by the final state on the next resize', () => {
    const { win, own } = connected(false, undefined, 'darwin');
    win.emit('maximize');
    win.state.maximized = true;
    win.emit('resize');
    expect(own.send.mock.calls).toEqual([
      [MAXIMIZED, false],
      [MAXIMIZED, true],
    ]);
  });

  it('a zoom back after a restore sends each new state', () => {
    const { win, own } = connected(false, undefined, 'darwin');
    win.state.maximized = true;
    win.emit('resize');
    win.state.maximized = false;
    win.emit('resize');
    win.state.maximized = true;
    win.emit('resize');
    expect(own.send.mock.calls).toEqual([
      [MAXIMIZED, true],
      [MAXIMIZED, false],
      [MAXIMIZED, true],
    ]);
  });

  it('after the window is destroyed a resize sends nothing', () => {
    const { win, own } = connected(false, undefined, 'darwin');
    win.state.destroyed = true;
    win.state.maximized = true;
    win.emit('resize');
    expect(own.send).not.toHaveBeenCalled();
  });
});
