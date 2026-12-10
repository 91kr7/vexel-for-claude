import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type CenterNotification,
  type CenterNotificationOptions,
  createNotificationCenterServer,
} from './notification-center-server.js';
import { type NotificationServer, type ServerNotification, SystemNotifications } from './system-notifications.js';

type Listener = (...args: never[]) => void;

/** Stands in for an Electron notification: the test emits its events. */
class FakeNotification implements CenterNotification {
  shows = 0;
  closes = 0;
  private readonly listeners = new Map<string, Listener[]>();

  constructor(readonly options: CenterNotificationOptions) {}

  on(event: string, listener: Listener): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }

  show(): void {
    this.shows += 1;
  }

  close(): void {
    this.closes += 1;
  }

  emit(event: 'show' | 'click' | 'close'): void {
    for (const listener of this.listeners.get(event) ?? []) (listener as () => void)();
  }

  fail(error: string): void {
    for (const listener of this.listeners.get('failed') ?? []) (listener as (event: unknown, error: string) => void)({}, error);
  }
}

let created: FakeNotification[];
let server: NotificationServer;
let clicks: [number, string][];
let closes: number[];

const createNotification = (options: CenterNotificationOptions) => {
  const notification = new FakeNotification(options);
  created.push(notification);
  return notification;
};

const serverNotification = (replacesId: number, summary = 'ai-client · Fix the login form', body = 'Permission for Bash') =>
  ({
    replacesId,
    appName: 'Vexel for Claude',
    appIcon: '/opt/vexel/icons/vexel-for-claude.png',
    summary,
    body,
    actions: ['default', 'Open'],
    urgency: 'critical',
    expireTimeoutMs: 0,
  }) satisfies ServerNotification;

const last = () => created[created.length - 1]!;
const flush = () => new Promise((resolve) => setImmediate(resolve));

/** Calls notify and reports `show` on the new notification: resolves with its id. */
async function shown(replacesId = 0): Promise<number> {
  const pending = server.notify(serverNotification(replacesId));
  last().emit('show');
  return pending;
}

beforeEach(() => {
  created = [];
  clicks = [];
  closes = [];
  server = createNotificationCenterServer(createNotification);
  server.onActionInvoked((id, actionKey) => clicks.push([id, actionKey]));
  server.onNotificationClosed((id) => closes.push(id));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('NotificationCenterServer', () => {
  it('lists no capabilities, so the body is never escaped', async () => {
    await expect(server.capabilities()).resolves.toEqual([]);
  });

  // plan-macos_support/REQ-42, REQ-47: same text as on Linux, silent so the app's own chime is the only sound
  it('creates a silent notification with the summary as title and the body as given, then shows it', async () => {
    const pending = server.notify(serverNotification(0, 'ai-client · Fix the login form', 'Permission for <mcp> & co'));
    expect(created).toHaveLength(1);
    expect(last().options).toEqual({ title: 'ai-client · Fix the login form', body: 'Permission for <mcp> & co', silent: true });
    expect(last().shows).toBe(1);
    last().emit('show');
    await pending;
  });

  it('resolves notify only when the notification reports show', async () => {
    let settled = false;
    const pending = server.notify(serverNotification(0)).finally(() => {
      settled = true;
    });
    await flush();
    expect(settled).toBe(false);
    last().emit('show');
    await expect(pending).resolves.toBe(1);
  });

  it('gives the ids 1, 2, 3 and never reuses one', async () => {
    const first = await shown();
    await server.closeNotification(first);
    const second = await shown();
    const third = await shown(second);
    expect([first, second, third]).toEqual([1, 2, 3]);
  });

  // plan-macos_support/REQ-45
  it('rejects notify with the message of failed', async () => {
    const pending = server.notify(serverNotification(0));
    last().fail('Notifications are turned off for this app');
    await expect(pending).rejects.toThrow(new Error('Notifications are turned off for this app'));
  });

  it('rejects notify after 5 seconds with no show and no failed, and closes that notification', async () => {
    vi.useFakeTimers();
    let settled = false;
    const pending = server.notify(serverNotification(0));
    pending.catch(() => {}).finally(() => (settled = true));
    const assertion = expect(pending).rejects.toThrow(new Error('No reply from Notification Center.'));

    await vi.advanceTimersByTimeAsync(4_900);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    await assertion;
    expect(last().closes).toBe(1);

    // A late show is not reported as a notification of the app.
    last().emit('show');
    last().emit('click');
    expect(clicks).toEqual([]);
    expect(closes).toEqual([]);
  });

  // plan-macos_support/REQ-43: replacement as on Linux
  it('closes the replaced notification only after the new one shows, with no close report', async () => {
    const old = await shown();
    const oldNotification = last();

    const pending = server.notify(serverNotification(old));
    await flush();
    expect(oldNotification.closes).toBe(0);
    last().emit('show');
    await pending;
    expect(oldNotification.closes).toBe(1);

    oldNotification.emit('close');
    expect(closes).toEqual([]);
  });

  it('keeps the old notification when the replacing one fails', async () => {
    const old = await shown();
    const oldNotification = last();

    const pending = server.notify(serverNotification(old));
    last().fail('Notifications are turned off for this app');
    await expect(pending).rejects.toThrow();
    expect(oldNotification.closes).toBe(0);

    await server.closeNotification(old);
    expect(oldNotification.closes).toBe(1);
  });

  it('closes nothing when replacesId is 0 or not known', async () => {
    await shown();
    await shown(0);
    await shown(99);
    expect(created.map((notification) => notification.closes)).toEqual([0, 0, 0]);
  });

  it('closes the notification of an id with no close report, and does nothing for an unknown id', async () => {
    const id = await shown();
    await expect(server.closeNotification(99)).resolves.toBeUndefined();
    expect(last().closes).toBe(0);

    await server.closeNotification(id);
    expect(last().closes).toBe(1);
    last().emit('close');
    expect(closes).toEqual([]);
  });

  // plan-macos_support/REQ-44: the click rules of Linux
  it('reports a click as the default action, then a close with the same id', async () => {
    const order: string[] = [];
    server.onActionInvoked((id, actionKey) => order.push(`action ${id} ${actionKey}`));
    server.onNotificationClosed((id) => order.push(`closed ${id}`));
    await shown();
    const id = await shown();

    last().emit('click');
    expect(order).toEqual([`action ${id} default`, `closed ${id}`]);
  });

  it('ignores later events of a clicked notification', async () => {
    const id = await shown();
    last().emit('click');
    last().emit('click');
    last().emit('close');
    expect(clicks).toEqual([[id, 'default']]);
    expect(closes).toEqual([id]);
  });

  it('reports a close when the user clears the notification, and ignores its later events', async () => {
    const id = await shown();
    last().emit('close');
    last().emit('click');
    last().emit('close');
    expect(closes).toEqual([id]);
    expect(clicks).toEqual([]);
  });

  it('reports nothing of a notification before its notify resolved', async () => {
    const pending = server.notify(serverNotification(0));
    last().emit('click');
    last().emit('close');
    expect(clicks).toEqual([]);
    expect(closes).toEqual([]);
    last().emit('show');
    await pending.catch(() => {});
  });

  it('replaces the previous listener at each on… call', async () => {
    const newClicks: number[] = [];
    const newCloses: number[] = [];
    server.onActionInvoked((id) => newClicks.push(id));
    server.onNotificationClosed((id) => newCloses.push(id));

    const clicked = await shown();
    last().emit('click');
    const cleared = await shown();
    last().emit('close');

    expect(clicks).toEqual([]);
    expect(closes).toEqual([]);
    expect(newClicks).toEqual([clicked]);
    expect(newCloses).toEqual([clicked, cleared]);
  });

  it('keeps the notifications and their ids on disconnect', async () => {
    const id = await shown();
    server.disconnect();
    expect(last().closes).toBe(0);

    await server.closeNotification(id);
    expect(last().closes).toBe(1);
    await expect(shown()).resolves.toBe(2);
  });

  it('imports no Electron value, only Electron types', () => {
    const source = readFileSync(new URL('./notification-center-server.ts', import.meta.url), 'utf8');
    const electronImports = source.split('\n').filter((line) => /from ['"]electron['"]/.test(line));
    for (const line of electronImports) expect(line).toMatch(/^import type /);
  });
});

/** SystemNotifications as DesktopApp wires it on macOS: one server, given again at each connect. */
describe('SystemNotifications on the Notification Center server', () => {
  const APP = { appName: 'Vexel for Claude', iconPath: '/opt/vexel/icons/vexel-for-claude.png' };
  const request = (sessionId: string, body = 'Permission for Bash') => ({
    sessionId,
    kind: 'needs_input' as const,
    title: `${sessionId} · Fix the login form`,
    body,
  });

  let notifications: SystemNotifications;
  let connect: ReturnType<typeof vi.fn<() => Promise<NotificationServer>>>;
  let clickedSessions: string[];
  let closedSessions: string[];

  /** Calls show and reports `show` on the notification it creates. */
  async function showShown(...args: Parameters<SystemNotifications['show']>): Promise<FakeNotification> {
    const count = created.length;
    const pending = notifications.show(...args);
    await vi.waitFor(() => expect(created.length).toBe(count + 1));
    last().emit('show');
    await pending;
    return last();
  }

  const logLines = () =>
    (['error', 'warn', 'log', 'info'] as const).flatMap((method) => vi.mocked(console[method]).mock.calls.map((args) => args.map(String).join(' ')));

  beforeEach(() => {
    for (const method of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, method).mockImplementation(() => {});
    connect = vi.fn(async () => server);
    notifications = new SystemNotifications({ ...APP, connect });
    clickedSessions = [];
    closedSessions = [];
    notifications.onClick((sessionId) => clickedSessions.push(sessionId));
    notifications.onClosed((sessionId) => closedSessions.push(sessionId));
  });

  // plan-macos_support/REQ-42
  it('shows the title and the body as given, with no markup escaping', async () => {
    const shownNotification = await showShown(request('a', 'Permission for <mcp> & co'));
    expect(shownNotification.options).toEqual({ title: 'a · Fix the login form', body: 'Permission for <mcp> & co', silent: true });
  });

  // plan-macos_support/REQ-43: a session has at most one notification
  it('replaces the notification of a session: the old one closes once the new one shows', async () => {
    const first = await showShown(request('a'));
    const second = await showShown({ ...request('a', 'Claude finished'), kind: 'turn_end' });
    expect(first.closes).toBe(1);
    expect(second.closes).toBe(0);
    expect(closedSessions).toEqual([]);
  });

  // plan-macos_support/REQ-43: grouping moves the notification to another session
  it('moves a notification to another session with replaces', async () => {
    const first = await showShown(request('a'));
    const grouped = await showShown({ ...request('b', 'Claude finished'), kind: 'turn_end', replaces: 'a' });
    expect(first.closes).toBe(1);

    await notifications.close('a');
    expect(grouped.closes).toBe(0);
    await notifications.close('b');
    expect(grouped.closes).toBe(1);
  });

  // plan-macos_support/REQ-43: removal
  it('closes the notification of a session, with no closed report', async () => {
    const shownNotification = await showShown(request('a'));
    await notifications.close('a');
    expect(shownNotification.closes).toBe(1);
    shownNotification.emit('close');
    await flush();
    expect(closedSessions).toEqual([]);
  });

  // plan-macos_support/REQ-44
  it('reports a click on the notification of a session, and forgets that notification', async () => {
    const clicked = await showShown(request('a'));
    clicked.emit('click');
    await vi.waitFor(() => expect(clickedSessions).toEqual(['a']));

    const next = await showShown(request('a'));
    expect(clicked.closes).toBe(0);
    expect(next.closes).toBe(0);
  });

  it('reports a notification the user cleared, and forgets it', async () => {
    const cleared = await showShown(request('a'));
    cleared.emit('close');
    await vi.waitFor(() => expect(closedSessions).toEqual(['a']));

    await notifications.close('a');
    expect(cleared.closes).toBe(0);
  });

  // plan-macos_support/REQ-45
  it('never rejects when the user refused notifications, and logs the failure once', async () => {
    const first = notifications.show(request('a'));
    await vi.waitFor(() => expect(created).toHaveLength(1));
    last().fail('Notifications are turned off for this app');
    await expect(first).resolves.toBeUndefined();

    const second = notifications.show(request('b'));
    await vi.waitFor(() => expect(created).toHaveLength(2));
    last().fail('Notifications are turned off for this app');
    await expect(second).resolves.toBeUndefined();

    expect(logLines()).toEqual(['System notification failed: Notifications are turned off for this app']);
  });

  it('keeps the notifications on screen after a failure: the next connect gives the same server', async () => {
    const kept = await showShown(request('a'));

    const failing = notifications.show(request('b'));
    await vi.waitFor(() => expect(created).toHaveLength(2));
    last().fail('Notifications are turned off for this app');
    await failing;
    expect(kept.closes).toBe(0);

    await notifications.close('a');
    expect(kept.closes).toBe(1);
  });

  it('counts no show within 5 seconds as a failure: show resolves and that notification closes', async () => {
    vi.useFakeTimers();
    const pending = notifications.show(request('a'));
    await vi.advanceTimersByTimeAsync(0);
    expect(created).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(6_000);
    await expect(pending).resolves.toBeUndefined();
    expect(created[0]!.closes).toBe(1);
    expect(logLines()).toHaveLength(1);
    expect(logLines()[0]).toMatch(/^System notification failed: /);
  });
});

/** The server as DesktopApp wires it on Windows (`windows: true`). */
describe('NotificationCenterServer on Windows', () => {
  let windowsServer: NotificationServer;

  const logLines = () =>
    (['error', 'warn', 'log', 'info'] as const).flatMap((method) => vi.mocked(console[method]).mock.calls.map((args) => args.map(String).join(' ')));

  async function shownOn(target: NotificationServer, expireTimeoutMs = 0): Promise<number> {
    const pending = target.notify({ ...serverNotification(0), expireTimeoutMs });
    last().emit('show');
    return pending;
  }

  beforeEach(() => {
    for (const method of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, method).mockImplementation(() => {});
    windowsServer = createNotificationCenterServer(createNotification, { windows: true });
    windowsServer.onActionInvoked((id, actionKey) => clicks.push([id, actionKey]));
    windowsServer.onNotificationClosed((id) => closes.push(id));
  });

  // plan-windows_native/REQ-42: a needs-input notification stays until it is closed
  it('gives a notification with no expire timeout the timeout type "never"', async () => {
    await shownOn(windowsServer, 0);
    expect(last().options).toEqual({ title: 'ai-client · Fix the login form', body: 'Permission for Bash', silent: true, timeoutType: 'never' });
  });

  it('gives the other notifications the Windows timeout ("default")', async () => {
    await shownOn(windowsServer, -1);
    expect(last().options).toEqual({ title: 'ai-client · Fix the login form', body: 'Permission for Bash', silent: true, timeoutType: 'default' });
  });

  it('keeps the macOS options with no timeout type when windows is not set', async () => {
    await shownOn(server, -1);
    expect(last().options).toEqual({ title: 'ai-client · Fix the login form', body: 'Permission for Bash', silent: true });
    await shownOn(createNotificationCenterServer(createNotification, {}), 0);
    expect(last().options).not.toHaveProperty('timeoutType');
  });

  // plan-windows_native/REQ-44
  it('logs a failure after the show once, reports it as a close, and forgets the id', async () => {
    const id = await shownOn(windowsServer);
    const failedNotification = last();
    failedNotification.fail('Toast dropped by Windows');
    expect(logLines()).toEqual(['System notification failed: Toast dropped by Windows']);
    expect(closes).toEqual([id]);

    failedNotification.fail('Toast dropped by Windows');
    failedNotification.emit('click');
    failedNotification.emit('close');
    await windowsServer.closeNotification(id);
    expect(failedNotification.closes).toBe(0);
    expect(clicks).toEqual([]);
    expect(closes).toEqual([id]);
    expect(logLines()).toHaveLength(1);
  });

  it('rejects notify on a failure before the show, with no log line and no close report', async () => {
    const pending = windowsServer.notify(serverNotification(0));
    last().fail('Notifications are turned off for this app');
    await expect(pending).rejects.toThrow(new Error('Notifications are turned off for this app'));
    expect(logLines()).toEqual([]);
    expect(closes).toEqual([]);
  });

  it('ignores a failure of a notification that was clicked, cleared or closed by the app', async () => {
    const clicked = await shownOn(windowsServer);
    const clickedNotification = last();
    clickedNotification.emit('click');
    await shownOn(windowsServer);
    const clearedNotification = last();
    clearedNotification.emit('close');
    const closedByApp = await shownOn(windowsServer);
    const closedNotification = last();
    await windowsServer.closeNotification(closedByApp);

    for (const notification of [clickedNotification, clearedNotification, closedNotification]) notification.fail('Toast dropped by Windows');
    expect(logLines()).toEqual([]);
    expect(closes).toEqual([clicked, 2]);
  });

  it('ignores a failure after the show when windows is not set', async () => {
    const id = await shownOn(server);
    last().fail('Toast dropped by Windows');
    expect(logLines()).toEqual([]);
    expect(closes).toEqual([]);
    await server.closeNotification(id);
    expect(last().closes).toBe(1);
  });
});

/** SystemNotifications as DesktopApp wires it on Windows: the needs-input kind maps to a notification that never times out. */
describe('SystemNotifications on the Windows notification centre server', () => {
  const APP = { appName: 'Vexel for Claude', iconPath: 'C:\\vexel\\icons\\vexel-for-claude.png' };
  let notifications: SystemNotifications;
  let closedSessions: string[];

  const logLines = () =>
    (['error', 'warn', 'log', 'info'] as const).flatMap((method) => vi.mocked(console[method]).mock.calls.map((args) => args.map(String).join(' ')));

  async function showShown(kind: 'needs_input' | 'turn_end' | 'session_end', sessionId = 'a'): Promise<FakeNotification> {
    const count = created.length;
    const pending = notifications.show({ sessionId, kind, title: `${sessionId} · Fix the login form`, body: 'Permission for Bash' });
    await vi.waitFor(() => expect(created.length).toBe(count + 1));
    last().emit('show');
    await pending;
    return last();
  }

  beforeEach(() => {
    for (const method of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, method).mockImplementation(() => {});
    const windowsServer = createNotificationCenterServer(createNotification, { windows: true });
    notifications = new SystemNotifications({ ...APP, connect: async () => windowsServer });
    closedSessions = [];
    notifications.onClosed((sessionId) => closedSessions.push(sessionId));
  });

  // plan-windows_native/REQ-41, REQ-42
  it('shows a needs-input notification that never times out, and the other kinds with the Windows timeout', async () => {
    expect((await showShown('needs_input', 'a')).options.timeoutType).toBe('never');
    expect((await showShown('turn_end', 'b')).options.timeoutType).toBe('default');
    expect((await showShown('session_end', 'c')).options.timeoutType).toBe('default');
  });

  // plan-windows_native/REQ-42: replacement as on Linux
  it('replaces the notification of a session in place', async () => {
    const first = await showShown('needs_input');
    const second = await showShown('turn_end');
    expect(first.closes).toBe(1);
    expect(second.closes).toBe(0);
    expect(closedSessions).toEqual([]);
  });

  // plan-windows_native/REQ-44
  it('reports a notification that fails after the show as closed for its session, and logs the failure', async () => {
    const failed = await showShown('needs_input');
    failed.fail('Toast dropped by Windows');
    await vi.waitFor(() => expect(closedSessions).toEqual(['a']));
    expect(logLines()).toEqual(['System notification failed: Toast dropped by Windows']);

    await notifications.close('a');
    expect(failed.closes).toBe(0);
  });
});
