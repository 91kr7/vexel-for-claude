// e2e of plan-windows_native, batches desktop-launch, windows-window, windows-tray and windows-notifications (Electron group, Windows only): launch as the Start menu shortcut does.
// Each launch gets its own user data folder, home, free port and Claude folder: it never touches the user's app, backend or files.
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type ElectronApplication, type Page, _electron, expect, test } from '@playwright/test';

const repoRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const electronBinary = createRequire(import.meta.url)('electron') as string;
const ERROR = 'The backend could not start.';
const list = (page: Page) => page.getByRole('region', { name: 'Session List' });

const apps: ElectronApplication[] = [];
const children: ChildProcess[] = [];
const ports: number[] = [];
const dirs: string[] = [];
const holders: http.Server[] = [];

test.skip(process.platform !== 'win32', 'Windows only');

test.afterEach(async () => {
  for (const app of apps.splice(0)) await quitDesktop(app);
  for (const child of children.splice(0)) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  for (const port of ports.splice(0)) for (const pid of listenerPids(port)) if (pid !== process.pid) killPid(pid);
  for (const server of holders.splice(0)) await new Promise((resolve) => server.close(resolve));
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
});

function killPid(pid: number): void {
  try {
    process.kill(pid, 'SIGKILL');
  } catch {
    // Already gone.
  }
}

function powershell(script: string): string {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], {
    encoding: 'utf8',
    windowsHide: true,
  });
}

function listenerPids(port: number): number[] {
  const out = powershell(`Get-NetTCPConnection -State Listen -LocalPort ${port} -ErrorAction SilentlyContinue | ForEach-Object { $_.OwningProcess }`);
  return [...new Set(out.split(/\s+/).filter(Boolean).map(Number))];
}

/** PIDs of the descendants of a process, read before it quits. */
function descendantPids(root: number): number[] {
  const out = powershell('Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }');
  const childrenOf = new Map<number, number[]>();
  for (const row of out.trim().split(/\r?\n/)) {
    const [pid, ppid] = row.trim().split(' ').map(Number) as [number, number];
    childrenOf.set(ppid, [...(childrenOf.get(ppid) ?? []), pid]);
  }
  const found: number[] = [];
  for (const queue = [...(childrenOf.get(root) ?? [])]; queue.length > 0; ) {
    const pid = queue.shift()!;
    found.push(pid);
    queue.push(...(childrenOf.get(pid) ?? []));
  }
  return found;
}

/** Quits with no question, waits for the backend stop, then ends by PID whatever the app left. */
async function quitDesktop(app: ElectronApplication): Promise<void> {
  const electron = app.process();
  if (electron.exitCode !== null || electron.signalCode !== null) return;
  const started = electron.pid === undefined ? [] : descendantPids(electron.pid);
  const exited = new Promise<void>((resolve) => electron.once('exit', () => resolve()));
  await app
    .evaluate(({ dialog }) => {
      dialog.showMessageBox = (() => Promise.resolve({ response: 1, checkboxChecked: false })) as never;
    })
    .catch(() => undefined);
  await app.evaluate(({ app: electronApp }) => electronApp.quit()).catch(() => undefined);
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 20_000))]);
  if (electron.exitCode === null && electron.signalCode === null) electron.kill('SIGKILL');
  for (const pid of started) killPid(pid);
}

async function freePort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as net.AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  ports.push(port);
  return port;
}

async function healthStatus(port: number): Promise<number | undefined> {
  try {
    return (await fetch(`http://127.0.0.1:${port}/api/health`)).status;
  } catch {
    return undefined;
  }
}

interface Session {
  env: Record<string, string>;
  /** The arguments of the Start menu shortcut (MenuEntry), plus the isolated user data folder. */
  args: string[];
}

async function isolatedSession(port: number): Promise<Session> {
  const home = await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-windows-'));
  dirs.push(home);
  const base = Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined));
  delete base.ELECTRON_RUN_AS_NODE;
  delete base.AI_CLIENT_NODE;
  const env = { ...base, USERPROFILE: home, HOME: home, PORT: String(port), CLAUDE_CONFIG_DIR: path.join(home, '.claude') };
  return { env, args: [repoRoot, `--ai-client-node=${process.execPath}`, `--user-data-dir=${path.join(home, 'user-data')}`] };
}

async function launchDesktop({ env, args }: Session): Promise<ElectronApplication> {
  const app = await _electron.launch({ executablePath: electronBinary, args, cwd: repoRoot, env });
  apps.push(app);
  return app;
}

test.describe('Desktop app on Windows', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeAll(() => {
    execFileSync('npx', ['tsc', '-b', 'tsconfig.desktop.build.json'], { cwd: repoRoot, stdio: 'ignore', shell: true });
    expect(existsSync(path.join(repoRoot, 'dist/web/index.html'))).toBe(true);
  });

  test('plan-windows_native/REQ-19, REQ-24: with no backend, the shortcut launch starts it and shows the session list within 5 seconds', async () => {
    const port = await freePort();
    const session = await isolatedSession(port);
    const start = Date.now();
    const app = await launchDesktop(session);
    const window = await app.firstWindow();
    await expect(list(window)).toBeVisible({ timeout: 20_000 });
    expect(Date.now() - start).toBeLessThan(5000);
    expect(window.url()).toBe(`http://127.0.0.1:${port}/`);
    expect(await healthStatus(port)).toBe(200);
    const logs = await app.evaluate(({ app: electronApp }) => electronApp.getPath('logs'));
    expect(existsSync(path.join(logs, 'backend.log'))).toBe(true);
  });

  test('plan-windows_native/REQ-19: the started backend shows no console window', async () => {
    const port = await freePort();
    const app = await launchDesktop(await isolatedSession(port));
    await expect(list(await app.firstWindow())).toBeVisible({ timeout: 20_000 });
    const [backend] = listenerPids(port);
    expect(backend).toBeDefined();
    const visible = powershell(`
$ids = @(${backend}) + @(Get-CimInstance Win32_Process -Filter "ParentProcessId=${backend}" | ForEach-Object { $_.ProcessId })
@($ids | ForEach-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue } | Where-Object { $_.MainWindowHandle -ne 0 }).Count`);
    expect(visible.trim()).toBe('0');
  });

  test('plan-windows_native/REQ-20: uses the backend that already runs and starts no second one', async () => {
    const port = await freePort();
    const session = await isolatedSession(port);
    const backend = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
      cwd: repoRoot,
      env: { ...session.env, NODE_ENV: 'production' },
      stdio: 'ignore',
      windowsHide: true,
    });
    children.push(backend);
    await expect.poll(() => healthStatus(port), { timeout: 20_000 }).toBe(200);
    const app = await launchDesktop(session);
    const window = await app.firstWindow();
    await expect(list(window)).toBeVisible({ timeout: 20_000 });
    expect(window.url()).toBe(`http://127.0.0.1:${port}/`);
    expect(listenerPids(port)).toEqual([backend.pid]);
    const logs = await app.evaluate(({ app: electronApp }) => electronApp.getPath('logs'));
    expect(existsSync(path.join(logs, 'backend.log'))).toBe(false);
  });

  test('plan-windows_native/REQ-21: a second launch shows the hidden window and opens no second app', async () => {
    const port = await freePort();
    const session = await isolatedSession(port);
    const app = await launchDesktop(session);
    const window = await app.firstWindow();
    await expect(list(window)).toBeVisible({ timeout: 20_000 });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isVisible())).toBe(false);

    const second = spawn(electronBinary, session.args, { cwd: repoRoot, env: session.env, stdio: 'ignore' });
    children.push(second);
    const exitCode = await new Promise<number | null>((resolve) => second.once('exit', (code) => resolve(code)));
    expect(exitCode).not.toBeNull();

    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => [w.isVisible(), w.isMinimized()]))).toEqual([[true, false]]);
    expect(app.windows()).toHaveLength(1);
    expect(listenerPids(port)).toHaveLength(1);
  });

  test('plan-windows_native/REQ-22: the window says that the backend could not start when another program holds the port', async () => {
    const holder = http.createServer((_request, response) => response.writeHead(404).end());
    holders.push(holder);
    await new Promise<void>((resolve) => holder.listen(0, '127.0.0.1', resolve));
    const port = (holder.address() as net.AddressInfo).port;
    const app = await launchDesktop(await isolatedSession(port));
    const window = await app.firstWindow();
    await expect(window.getByText(ERROR, { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(window.getByText(/Backend exited with (code \d+|signal \w+)\./)).toBeVisible();
  });
});

test.describe('Window on Windows', () => {
  test.describe.configure({ timeout: 90_000 });

  const topBar = (page: Page) => page.getByRole('banner');
  const button = (page: Page, name: string) => topBar(page).getByRole('button', { name, exact: true });
  const mainWindow = (app: ElectronApplication) =>
    app.evaluate(({ BrowserWindow }) => {
      const current = BrowserWindow.getAllWindows()[0]!;
      return {
        maximized: current.isMaximized(),
        minimized: current.isMinimized(),
        visible: current.isVisible(),
        resizable: current.isResizable(),
        maximizable: current.isMaximizable(),
        bounds: current.getBounds(),
        content: current.getContentBounds(),
      };
    });

  async function openWindow(): Promise<{ app: ElectronApplication; page: Page }> {
    const app = await launchDesktop(await isolatedSession(await freePort()));
    const page = await app.firstWindow();
    await expect(list(page)).toBeVisible({ timeout: 20_000 });
    return { app, page };
  }

  test.beforeAll(() => {
    execFileSync('npx', ['tsc', '-b', 'tsconfig.desktop.build.json'], { cwd: repoRoot, stdio: 'ignore', shell: true });
  });

  test('plan-windows_native/REQ-25, REQ-26, REQ-30: the first start shows the Windows 11 look, its buttons at the right end, and no native title bar', async () => {
    const { app, page } = await openWindow();
    await expect(page.locator('html')).toHaveAttribute('data-backend-platform', 'windows');
    await expect(page.locator('html')).toHaveAttribute('data-look', 'windows11');
    const width = await page.evaluate(() => window.innerWidth);
    const boxes = [];
    for (const name of ['Minimize', 'Maximize', 'Close']) {
      await expect(button(page, name)).toBeVisible();
      boxes.push((await button(page, name).boundingBox())!);
    }
    expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
    expect(boxes[1]!.x).toBeLessThan(boxes[2]!.x);
    expect(Math.round(boxes[2]!.x + boxes[2]!.width), 'Close is flush with the right edge').toBe(width);
    const state = await mainWindow(app);
    expect(state.content, 'the page fills the whole window: no native title bar').toEqual(state.bounds);
  });

  test('plan-windows_native/REQ-32: the window is resizable and maximizable', async () => {
    const { app } = await openWindow();
    const state = await mainWindow(app);
    expect(state.resizable).toBe(true);
    expect(state.maximizable).toBe(true);
  });

  test('plan-windows_native/REQ-27: the window buttons maximize and restore, minimize, and close the window to the tray', async () => {
    const { app, page } = await openWindow();
    await button(page, 'Maximize').click();
    await expect.poll(async () => (await mainWindow(app)).maximized).toBe(true);
    await button(page, 'Restore').click();
    await expect.poll(async () => (await mainWindow(app)).maximized).toBe(false);
    await button(page, 'Minimize').click();
    await expect.poll(async () => (await mainWindow(app)).minimized).toBe(true);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.restore());
    await expect.poll(async () => (await mainWindow(app)).minimized).toBe(false);
    await button(page, 'Close').click();
    await expect.poll(async () => (await mainWindow(app)).visible).toBe(false);
    expect(app.process().exitCode, 'the app stays in the tray').toBeNull();
  });

  test('plan-windows_native/REQ-33: a maximize right after the launch stays, the app undoes nothing', async () => {
    const app = await launchDesktop(await isolatedSession(await freePort()));
    await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.maximize());
    await expect.poll(async () => (await mainWindow(app)).maximized).toBe(true);
    // Past the 2 s in which the app undoes a maximize on Linux, plus the next second.
    await new Promise((resolve) => setTimeout(resolve, 4000));
    expect((await mainWindow(app)).maximized).toBe(true);
  });
});

test.describe('Tray on Windows', () => {
  test.describe.configure({ timeout: 90_000 });

  const SEPARATOR = '---';
  const TRAY_UPDATE = 10_000;
  const recorder = path.join(repoRoot, 'e2e', 'windows-tray-recorder.cjs');
  const fakeClaude = path.join(repoRoot, 'test-support', 'fake-claude.mjs');

  interface TrayRecordGlobals {
    trayRecord: { trays: Electron.Tray[]; image?: string; tooltip?: string; menu?: Electron.Menu };
  }

  /** The tray as the app last set it: the icon file name, the tooltip and the menu labels. */
  const trayState = (app: ElectronApplication) =>
    app.evaluate(() => {
      const { trays, image, tooltip, menu } = (globalThis as unknown as TrayRecordGlobals).trayRecord;
      return {
        trays: trays.filter((tray) => !tray.isDestroyed()).length,
        icon: image?.split(/[\\/]/).at(-1),
        tooltip,
        menu: menu?.items.map((item) => (item.type === 'separator' ? '---' : item.label)),
      };
    });

  const clickMenuItem = (app: ElectronApplication, label: string) =>
    app.evaluate(({ BrowserWindow }, name) => {
      const item = (globalThis as unknown as TrayRecordGlobals).trayRecord.menu!.items.find((entry) => entry.label === name);
      if (!item) throw new Error(`no tray item ${name}`);
      item.click(undefined, BrowserWindow.getAllWindows()[0], undefined as never);
    }, label);

  const emitTray = (app: ElectronApplication, event: 'click' | 'right-click') =>
    app.evaluate((_electron, name) => {
      const [tray] = (globalThis as unknown as TrayRecordGlobals).trayRecord.trays;
      tray!.emit(name, { altKey: false, shiftKey: false, ctrlKey: false, metaKey: false }, { x: 0, y: 0, width: 16, height: 16 }, { x: 8, y: 8 });
    }, event);

  const windowState = async (app: ElectronApplication) =>
    (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((window) => ({ visible: window.isVisible(), minimized: window.isMinimized() }))))[0];

  const closeWindow = (app: ElectronApplication) => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());

  /** The isolated session of the other tests, with the fake CLI, its own data folders and the tray recorder. */
  async function trayDesktop(preload = recorder): Promise<{ app: ElectronApplication; page: Page; port: number; home: string }> {
    const port = await freePort();
    const { env, args } = await isolatedSession(port);
    const home = env.USERPROFILE!;
    const cli = path.join(home, 'fake-claude.cmd');
    await writeFile(cli, `@"${process.execPath}" "${fakeClaude}" %*\r\n`);
    const app = await launchDesktop({
      env: {
        ...env,
        AI_CLIENT_CLAUDE_CLI: cli,
        AI_CLIENT_DATA_DIR: path.join(home, 'data'),
        APPDATA: path.join(home, 'AppData', 'Roaming'),
        LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
      },
      args: ['-r', preload, ...args],
    });
    const page = await app.firstWindow();
    await expect(list(page)).toBeVisible({ timeout: 20_000 });
    return { app, page, port, home };
  }

  async function startSession(port: number, folder: string): Promise<string> {
    await mkdir(folder, { recursive: true });
    const response = await fetch(`http://127.0.0.1:${port}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: folder }),
    });
    expect(response.status).toBe(201);
    return ((await response.json()) as { id: string }).id;
  }

  async function hook(port: number, id: string, event: Record<string, unknown>): Promise<void> {
    const response = await fetch(`http://127.0.0.1:${port}/api/sessions/${id}/hook-events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
    });
    expect(response.ok).toBe(true);
  }

  async function askPermission(port: number, id: string, prompt: string): Promise<void> {
    await hook(port, id, { hook_event_name: 'UserPromptSubmit', prompt });
    await hook(port, id, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
  }

  const normal = { trays: 1, icon: 'vexel-for-claude.ico', tooltip: 'Vexel for Claude', menu: ['Open Window', 'Quit'] };

  // Scenario "The tray icon signals a session that needs input"
  test('plan-windows_native/REQ-35, REQ-37, REQ-38, REQ-39: with the window closed, the tray icon stays and signals the session that needs input', async () => {
    const { app, port, home } = await trayDesktop();
    await expect.poll(() => trayState(app)).toEqual(normal);
    const id = await startSession(port, path.join(home, 'alpha'));
    await closeWindow(app);
    await expect.poll(async () => (await windowState(app))?.visible).toBe(false);
    expect((await trayState(app)).trays, 'the tray icon stays while the window is closed').toBe(1);

    await askPermission(port, id, 'Fix the login form');
    await expect.poll(() => trayState(app), { timeout: TRAY_UPDATE }).toEqual({
      trays: 1,
      icon: 'vexel-for-claude-attention.ico',
      tooltip: 'Vexel for Claude · 1 session needs input',
      menu: ['alpha · Fix the login form', SEPARATOR, 'Open Window', 'Quit'],
    });

    await hook(port, id, { hook_event_name: 'PostToolUse' });
    await expect.poll(() => trayState(app), { timeout: TRAY_UPDATE }).toEqual(normal);
  });

  // Scenario "The tray icon reopens the window and quits"
  test('plan-windows_native/REQ-36: a left click reopens the closed window, a right click does not, and "Open Window" reopens it too', async () => {
    const { app } = await trayDesktop();
    await closeWindow(app);
    await expect.poll(async () => (await windowState(app))?.visible).toBe(false);

    await emitTray(app, 'right-click');
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect((await windowState(app))?.visible, 'a right click only opens the menu').toBe(false);
    expect((await trayState(app)).menu, 'the right-click menu').toEqual(['Open Window', 'Quit']);

    await emitTray(app, 'click');
    await expect.poll(() => windowState(app)).toEqual({ visible: true, minimized: false });

    await closeWindow(app);
    await expect.poll(async () => (await windowState(app))?.visible).toBe(false);
    await clickMenuItem(app, 'Open Window');
    await expect.poll(() => windowState(app)).toEqual({ visible: true, minimized: false });
  });

  test('plan-windows_native/REQ-36: "Quit" with a working session asks as on Linux; "Cancel" keeps the app, "Quit" stops the backend', async () => {
    const { app, port, home } = await trayDesktop();
    const id = await startSession(port, path.join(home, 'busy'));
    await hook(port, id, { hook_event_name: 'UserPromptSubmit', prompt: 'work' });
    await app.evaluate(({ dialog }) => {
      const globals = globalThis as unknown as { quitDialogs: unknown[]; quitAnswer: number };
      globals.quitDialogs = [];
      globals.quitAnswer = 0;
      dialog.showMessageBox = ((...args: unknown[]) => {
        globals.quitDialogs.push(args.at(-1));
        return Promise.resolve({ response: globals.quitAnswer, checkboxChecked: false });
      }) as never;
    });
    const dialogs = () => app.evaluate(() => (globalThis as unknown as { quitDialogs: Electron.MessageBoxOptions[] }).quitDialogs);

    await clickMenuItem(app, 'Quit');
    await expect.poll(async () => (await dialogs()).length).toBe(1);
    expect((await dialogs())[0]).toMatchObject({
      type: 'warning',
      title: 'Quit Vexel for Claude?',
      message: 'Quit Vexel for Claude?',
      detail: '1 session is working or needs input. Quitting ends it.',
      buttons: ['Cancel', 'Quit'],
      defaultId: 0,
      cancelId: 0,
    });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(app.process().exitCode, 'Cancel keeps the app').toBeNull();
    expect(await healthStatus(port)).toBe(200);

    await app.evaluate(() => {
      (globalThis as unknown as { quitAnswer: number }).quitAnswer = 1;
    });
    const exited = new Promise<void>((resolve) => app.process().once('exit', () => resolve()));
    await clickMenuItem(app, 'Quit').catch(() => undefined);
    await exited;
    await expect.poll(() => healthStatus(port), { timeout: 20_000 }).toBeUndefined();
    expect(listenerPids(port)).toEqual([]);
  });
  test.describe('notifications', () => {
    const notificationRecorder = path.join(repoRoot, 'e2e', 'windows-notification-recorder.cjs');
    const FIVE_SECONDS = 5000;
    const header = (page: Page) => page.getByRole('main').locator('.session-header');

    interface NotificationRecordGlobals {
      notificationRecord: { notifications: (Electron.Notification & { e2eClosed: boolean })[]; windowCalls: string[]; nextFailure?: string };
    }

    /** The notifications the app showed, in order, with the options it gave and whether it closed them. */
    const shownNotifications = (app: ElectronApplication) =>
      app.evaluate(() =>
        (globalThis as unknown as NotificationRecordGlobals).notificationRecord.notifications.map((notification) => ({
          title: notification.title,
          body: notification.body,
          silent: notification.silent,
          timeoutType: notification.timeoutType,
          closed: notification.e2eClosed,
        })),
      );

    const emitNotification = (app: ElectronApplication, index: number, event: 'click' | 'close' | 'failed', error = '') =>
      app.evaluate(
        (_electron, [at, name, message]) => {
          const notification = (globalThis as unknown as NotificationRecordGlobals).notificationRecord.notifications[at as number]!;
          if (name === 'failed') notification.emit('failed', {}, message);
          else notification.emit(name as string, {});
        },
        [index, event, error] as const,
      );

    const windowCalls = (app: ElectronApplication) => app.evaluate(() => [...(globalThis as unknown as NotificationRecordGlobals).notificationRecord.windowCalls]);

    /** Main side: each sound request the app sends to the page. */
    async function recordSoundSends(app: ElectronApplication): Promise<void> {
      await app.evaluate(({ BrowserWindow }) => {
        const contents = BrowserWindow.getAllWindows()[0]!.webContents;
        const sends: number[] = [];
        Object.assign(globalThis, { e2eSoundSends: sends });
        const send = contents.send.bind(contents);
        contents.send = (channel: string, ...args: unknown[]) => {
          if (channel === 'desktop-bridge:play-sound') sends.push(Date.now());
          send(channel, ...args);
        };
      });
    }
    const soundSends = (app: ElectronApplication) => app.evaluate(() => [...(globalThis as unknown as { e2eSoundSends: number[] }).e2eSoundSends]);

    /** The output lines of the app process, from the launch. */
    function captureOutput(app: ElectronApplication): () => string[] {
      let text = '';
      for (const stream of [app.process().stdout, app.process().stderr]) stream?.on('data', (chunk: Buffer) => (text += chunk.toString()));
      return () => text.split(/\r?\n/);
    }

    /** The window state, with its focus. */
    const focusState = async (app: ElectronApplication) =>
      (
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows().map((window) => ({ visible: window.isVisible(), minimized: window.isMinimized(), focused: window.isFocused() })),
        )
      )[0];

    /** The window calls hold setAlwaysOnTop(true), focus, setAlwaysOnTop(false) one after the other. */
    const liftsInFront = (calls: string[]) =>
      calls.some((call, at) => call === 'setAlwaysOnTop(true)' && calls[at + 1] === 'focus' && calls[at + 2] === 'setAlwaysOnTop(false)');

    // Scenario "A session that needs input shows in the Windows notification centre"
    test('plan-windows_native/REQ-41, REQ-42, REQ-45, REQ-46: closed to the tray, a permission request shows a silent notification that never times out and asks for the sound within 5 seconds; it closes when the need is gone', async () => {
      const { app, port, home } = await trayDesktop(notificationRecorder);
      await recordSoundSends(app);
      const id = await startSession(port, path.join(home, 'alpha'));
      await closeWindow(app);
      await expect.poll(async () => (await windowState(app))?.visible).toBe(false);

      const changedAt = Date.now();
      await askPermission(port, id, 'Fix the login form');
      await expect.poll(async () => (await shownNotifications(app)).length, { timeout: FIVE_SECONDS }).toBe(1);
      expect(Date.now() - changedAt).toBeLessThan(FIVE_SECONDS);
      expect((await shownNotifications(app))[0]).toEqual({
        title: 'alpha · Fix the login form',
        body: 'Permission for Bash',
        silent: true,
        timeoutType: 'never',
        closed: false,
      });
      await expect.poll(async () => (await soundSends(app)).length, { timeout: FIVE_SECONDS }).toBe(1);
      expect((await soundSends(app))[0]! - changedAt).toBeLessThan(FIVE_SECONDS);

      // It stays while the session waits.
      await new Promise((resolve) => setTimeout(resolve, 1500));
      expect((await shownNotifications(app))[0]?.closed).toBe(false);

      await hook(port, id, { hook_event_name: 'PostToolUse' });
      await expect.poll(async () => (await shownNotifications(app))[0]?.closed, { timeout: FIVE_SECONDS }).toBe(true);
    });

    test('plan-windows_native/REQ-42: a turn end replaces the needs-input notification of its session and uses the Windows timeout', async () => {
      const { app, port, home } = await trayDesktop(notificationRecorder);
      const id = await startSession(port, path.join(home, 'alpha'));
      await closeWindow(app);
      await expect.poll(async () => (await windowState(app))?.visible).toBe(false);

      await askPermission(port, id, 'Fix the login form');
      await expect.poll(async () => (await shownNotifications(app)).length, { timeout: FIVE_SECONDS }).toBe(1);
      await hook(port, id, { hook_event_name: 'PostToolUse' });
      await hook(port, id, { hook_event_name: 'Stop' });
      await expect.poll(async () => (await shownNotifications(app)).length, { timeout: FIVE_SECONDS }).toBe(2);
      const [needsInput, turnEnd] = await shownNotifications(app);
      expect(turnEnd).toMatchObject({ title: expect.stringMatching(/^alpha · /), silent: true, timeoutType: 'default', closed: false });
      await expect.poll(async () => (await shownNotifications(app))[0]?.closed).toBe(true);
      expect(needsInput?.timeoutType).toBe('never');
    });

    // Scenario "A click on the notification opens the session"
    test('plan-windows_native/REQ-43: a click on the notification brings the window in front of the other apps with that session open', async () => {
      const { app, page, port, home } = await trayDesktop(notificationRecorder);
      const id = await startSession(port, path.join(home, 'alpha'));
      await closeWindow(app);
      await expect.poll(async () => (await windowState(app))?.visible).toBe(false);
      await askPermission(port, id, 'Fix the login form');
      await expect.poll(async () => (await shownNotifications(app)).length, { timeout: FIVE_SECONDS }).toBe(1);

      const before = (await windowCalls(app)).length;
      await emitNotification(app, 0, 'click');
      await expect.poll(() => focusState(app)).toEqual({ visible: true, minimized: false, focused: true });
      expect(liftsInFront((await windowCalls(app)).slice(before)), 'always on top, focus, then not always on top').toBe(true);
      expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isAlwaysOnTop())).toBe(false);
      await expect(header(page).getByRole('heading', { level: 2 })).toHaveText('alpha');
    });

    test('plan-windows_native/REQ-43: a session entry of the tray menu brings the window in front with that session open', async () => {
      const { app, page, port, home } = await trayDesktop(notificationRecorder);
      const id = await startSession(port, path.join(home, 'alpha'));
      await closeWindow(app);
      await expect.poll(async () => (await windowState(app))?.visible).toBe(false);
      await askPermission(port, id, 'Fix the login form');
      await expect.poll(async () => (await trayState(app)).menu, { timeout: TRAY_UPDATE }).toContain('alpha · Fix the login form');

      const before = (await windowCalls(app)).length;
      await clickMenuItem(app, 'alpha · Fix the login form');
      await expect.poll(() => focusState(app)).toEqual({ visible: true, minimized: false, focused: true });
      expect(liftsInFront((await windowCalls(app)).slice(before)), 'always on top, focus, then not always on top').toBe(true);
      await expect(header(page).getByRole('heading', { level: 2 })).toHaveText('alpha');
    });

    // Scenario "Windows blocks the notifications"
    test('plan-windows_native/REQ-44: a notification that Windows refuses writes the failure to the log, and the tray still signals the session', async () => {
      const { app, port, home } = await trayDesktop(notificationRecorder);
      const output = captureOutput(app);
      await app.evaluate(() => {
        (globalThis as unknown as NotificationRecordGlobals).notificationRecord.nextFailure = 'Notifications are turned off for this app';
      });
      const id = await startSession(port, path.join(home, 'alpha'));
      await closeWindow(app);
      await expect.poll(async () => (await windowState(app))?.visible).toBe(false);

      await askPermission(port, id, 'Fix the login form');
      await expect.poll(() => output().filter((line) => line.includes('System notification failed: Notifications are turned off for this app')).length, { timeout: FIVE_SECONDS }).toBe(1);
      await expect.poll(() => trayState(app), { timeout: TRAY_UPDATE }).toMatchObject({
        icon: 'vexel-for-claude-attention.ico',
        menu: ['alpha · Fix the login form', SEPARATOR, 'Open Window', 'Quit'],
      });
      expect(await healthStatus(port)).toBe(200);
      expect(app.process().exitCode).toBeNull();
    });

    test('plan-windows_native/REQ-44: a notification that fails after it showed writes the failure to the log, and the next one still shows', async () => {
      const { app, port, home } = await trayDesktop(notificationRecorder);
      const output = captureOutput(app);
      const id = await startSession(port, path.join(home, 'alpha'));
      await closeWindow(app);
      await expect.poll(async () => (await windowState(app))?.visible).toBe(false);
      await askPermission(port, id, 'Fix the login form');
      await expect.poll(async () => (await shownNotifications(app)).length, { timeout: FIVE_SECONDS }).toBe(1);

      await emitNotification(app, 0, 'failed', 'Toast dropped by Windows');
      await expect.poll(() => output().filter((line) => line.includes('System notification failed: Toast dropped by Windows')).length).toBe(1);

      const other = await startSession(port, path.join(home, 'beta'));
      await askPermission(port, other, 'Write the tests');
      await expect.poll(async () => (await shownNotifications(app)).map((notification) => notification.title), { timeout: FIVE_SECONDS }).toContain('beta · Write the tests');
      expect(app.process().exitCode).toBeNull();
    });
  });
});
