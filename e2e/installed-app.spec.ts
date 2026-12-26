// e2e of plan-android_install, batch use-without-browser-bars: Vexel in the app installed on the phone, with no browser bars.
// Each test starts its own server, with its own data folder and its remote port on 127.0.0.1 only.
/// <reference lib="dom" />
import { type ChildProcess, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type BrowserContext, type Locator, type Page, type WebSocketRoute, expect, test } from '@playwright/test';
import { currentView, pageSettled } from './motion';
import { chooseInSessionMenu, moreActions, openSessionMenu, sessionMenu } from './session-menu';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const fakeClaude = fileURLToPath(new URL('../test-support/fake-claude.mjs', import.meta.url));
const PASSWORD = 'correct horse battery';
const PORTRAIT = { width: 375, height: 667 };
const LANDSCAPE = { width: 844, height: 390 };
const LANDSCAPE_KEYBOARD_OPEN = 190;
const LAYOUTS = [
  { name: 'portrait', viewport: PORTRAIT, insets: { top: 24, left: 0, bottom: 48, right: 0 } },
  { name: 'landscape', viewport: LANDSCAPE, insets: { top: 24, left: 30, bottom: 20, right: 48 } },
];
// Two checks 10 s apart, each with a limit of 5 s, on a loaded machine.
const NOTICED = { timeout: 60_000 };
const TOLERANCE = 1;

let home: string;
let project: string;
let port: number;
let localPort: number;
let local: string;
let remote: string;
let server: ChildProcess | undefined;
const watchers: WebSocket[] = [];

const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const reloadButton = (page: Page) => button(page, 'Reload');
const message = (page: Page) => page.getByRole('alertdialog', { name: 'Cannot reach the PC.', exact: true });
const tryAgain = (page: Page) => button(message(page), 'Try Again');
const username = (page: Page) => page.getByLabel('Username', { exact: true });
const password = (page: Page) => page.getByLabel('Password', { exact: true });
const logInButton = (page: Page) => button(page, 'Log In');
const topBar = (page: Page) => page.getByRole('banner').first();
const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page) => list(page).getByTitle(project, { exact: true });
const header = (page: Page) => currentView(page).locator('.session-header');
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');
const terminalPanel = (page: Page) => currentView(page).getByRole('region', { name: /^Terminal/ });

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port: free } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return free;
}

async function startServer(folder = repoRoot): Promise<void> {
  server = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
    cwd: folder,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(localPort),
      AI_CLIENT_REMOTE_HOST: '127.0.0.1',
      AI_CLIENT_DATA_DIR: path.join(home, 'data'),
      CLAUDE_CONFIG_DIR: path.join(home, 'claude'),
      AI_CLIENT_CLAUDE_CLI: fakeClaude,
    },
    stdio: 'ignore',
  });
  await expect.poll(() => fetch(`${local}/api/health`).then((answer) => answer.status, () => 0), { timeout: 60_000 }).toBe(200);
}

async function stopServer(): Promise<void> {
  const child = server;
  server = undefined;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGCONT');
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
  await exited;
  clearTimeout(timer);
}

/** A PC that lost its power: the connections stay open, and nothing answers. */
const freezePc = () => server!.kill('SIGSTOP');
const wakePc = () => server!.kill('SIGCONT');

const send = (route: string, method: string, body: unknown) =>
  fetch(`${local}${route}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function startOnPc(): Promise<string> {
  const answer = await send('/api/sessions', 'POST', { path: project });
  expect(answer.status).toBe(201);
  return ((await answer.json()) as { id: string }).id;
}

/** The raw output of a session, read by a client that sends no size. */
function watch(id: string) {
  const socket = new WebSocket(`${local.replace('http', 'ws')}/api/sessions/${id}/attach`);
  watchers.push(socket);
  let text = '';
  socket.addEventListener('message', (event) => (text += String(event.data)));
  return {
    text: () => text,
    sizes: () => [...text.matchAll(/WINCH:(\d+x\d+)/g)].map((match) => match[1]!),
    send: (line: string) => socket.send(JSON.stringify({ type: 'input', data: `${line}\r` })),
  };
}

/** Chromium has no installed app here and does not simulate the display mode: the page gets its files with the mode of a tab in the rule. */
async function asInstalledApp(context: BrowserContext): Promise<void> {
  await context.route(/\.(js|css)$/, async (route) => {
    try {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace(/display-mode:\s*standalone/g, 'display-mode: browser') });
    } catch {
      await route.abort().catch(() => undefined);
    }
  });
}

async function logIn(page: Page): Promise<void> {
  await page.goto(remote);
  await username(page).fill('anna');
  await password(page).fill(PASSWORD);
  await logInButton(page).tap();
  await expect(list(page)).toBeVisible();
}

async function open(page: Page): Promise<void> {
  await entry(page).tap();
  await expect(terminal(page)).toContainText('READY');
  await pageSettled(page);
}

async function typeLine(page: Page, text: string): Promise<void> {
  await terminalPanel(page).tap();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

/** Replaces the orientation lock of the browser with one that records each request and refuses it, as Chrome does outside full screen. */
async function refuseLock(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const asked: string[] = [];
    Object.assign(window, { askedOrientations: asked });
    Object.defineProperty(ScreenOrientation.prototype, 'lock', {
      configurable: true,
      value: (orientation: string) => {
        asked.push(orientation);
        return Promise.reject(new DOMException('Refused', 'NotSupportedError'));
      },
    });
  });
  return () => page.evaluate(() => (window as unknown as { askedOrientations: string[] }).askedOrientations);
}

/** Follows the pages that the phone loads: an error page of the browser is one of them. */
function loadedPages(page: Page): string[] {
  const loaded: string[] = [];
  page.on('framenavigated', (frame) => frame === page.mainFrame() && loaded.push(frame.url()));
  return loaded;
}

async function box(target: Locator) {
  const found = await target.boundingBox();
  expect(found, 'the element is on screen').not.toBeNull();
  return found!;
}

/** Stands in for the on-screen keyboard: Chromium has no real one. `null` closes it. */
async function setKeyboard(page: Page, visibleHeight: number | null): Promise<void> {
  await page.evaluate((height) => {
    const viewport = window.visualViewport!;
    if (height === null) Reflect.deleteProperty(viewport, 'height');
    else Object.defineProperty(viewport, 'height', { configurable: true, get: () => height });
    viewport.dispatchEvent(new Event('resize'));
  }, visibleHeight);
  await pageSettled(page);
}

async function setInsets(page: Page, insets: { top: number; left: number; bottom: number; right: number }): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
}

/** The visible controls that are, even in part, outside the free area. A control in a box that scrolls can be scrolled into view. */
const controlsOutside = (page: Page, area: { top: number; left: number; bottom: number; right: number }) =>
  page.evaluate(({ top, left, bottom, right }) => {
    const scrolls = (el: Element) => {
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(up);
        if (['auto', 'scroll'].includes(overflowY) && up.scrollHeight > up.clientHeight) return true;
        if (['auto', 'scroll'].includes(overflowX) && up.scrollWidth > up.clientWidth) return true;
      }
      return false;
    };
    return [...document.querySelectorAll('button, input, [role="tab"], .xterm-screen')]
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || !el.checkVisibility({ visibilityProperty: true }) || scrolls(el)) return false;
        return rect.top < top - 1 || rect.left < left - 1 || rect.bottom > bottom + 1 || rect.right > right + 1;
      })
      .map((el) => `${el.getAttribute('aria-label') ?? el.textContent!.slice(0, 30)} ${JSON.stringify(el.getBoundingClientRect())}`);
  }, area);

// The certificate has its own tests: here the browser accepts it as a phone that trusts it.
test.use({ viewport: PORTRAIT, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true });

test.beforeEach(async () => {
  home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-installed-app-')));
  project = path.join(home, 'a-project-with-quite-a-long-folder-name');
  await mkdir(project);
  localPort = await freePort();
  port = await freePort();
  local = `http://127.0.0.1:${localPort}`;
  remote = `https://127.0.0.1:${port}`;
  await startServer();
  await send('/api/remote-access/settings', 'PUT', { port: String(port), username: 'anna', password: PASSWORD, publicAddress: '127.0.0.1' });
  const on = await send('/api/remote-access/settings', 'PUT', { enabled: true });
  expect(((await on.json()) as { status: string }).status).toBe('active');
});

test.afterEach(async () => {
  for (const socket of watchers.splice(0)) socket.close();
  await stopServer();
  await rm(home, { recursive: true, force: true });
});

test.describe('in the installed app', () => {
  test.beforeEach(({ context }) => asInstalledApp(context));

  // Scenario "The user reloads from every screen"
  for (const { name, viewport } of LAYOUTS) {
    test(`REQ-12: "Reload" loads the page again from the login page, the list and an open session, in ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await startOnPc();
      await page.goto(remote);
      const loaded = loadedPages(page);
      const reloads = async (step: string, address: string, back: Locator, inMenu = false) => {
        await expect(reloadButton(page), step).toHaveCount(inMenu ? 0 : 1);
        if (inMenu) await openSessionMenu(page);
        const { x, width, height } = await box(reloadButton(page));
        expect(width, `${step}: touch area`).toBeGreaterThanOrEqual(44);
        expect(height, step).toBeGreaterThan(0);
        expect(x + width, step).toBeLessThanOrEqual(viewport.width);
        loaded.length = 0;
        await reloadButton(page).tap();
        await expect.poll(() => loaded, { message: step }).toEqual([address]);
        await expect(back, step).toBeVisible();
        await expect(message(page), step).toHaveCount(0);
      };
      await expect(logInButton(page)).toBeVisible();
      await reloads('login page', `${remote}/login`, logInButton(page));
      await logIn(page);
      await reloads('session list', `${remote}/`, list(page));
      await open(page);
      // plan-unified_ui/REQ-16: on the phone interface it is an entry of the "⋯" menu
      await reloads('open session', `${remote}/`, list(page), viewport === PORTRAIT);
      await expect(topBar(page).getByRole('button', { name: 'Reload' })).toBeVisible();
    });
  }

  // Scenario "The user goes back to the list"
  test('REQ-11, plan-unified_ui/REQ-16: a hosted and an external session have "Back to the List" in the first row and "Reload" in the menu, inside the screen', async ({ page }) => {
    await startOnPc();
    await logIn(page);
    const expectFirstRow = async (step: string) => {
      await expect(reloadButton(page), step).toHaveCount(0);
      const back = await box(button(header(page), 'Back to the List'));
      const menuButton = await box(moreActions(page));
      expect(back.x, step).toBeGreaterThanOrEqual(0);
      expect(back.width, step).toBeGreaterThanOrEqual(44);
      expect(Math.abs(menuButton.y + menuButton.height / 2 - back.y - back.height / 2), `${step}: same row`).toBeLessThanOrEqual(4);
      await openSessionMenu(page);
      await pageSettled(page);
      await expect(button(sessionMenu(page), 'Reload'), step).toBeInViewport({ ratio: 1 });
      expect(await controlsOutside(page, { top: 0, left: 0, bottom: PORTRAIT.height, right: PORTRAIT.width }), step).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(sessionMenu(page), step).toHaveCount(0);
      await button(header(page), 'Back to the List').tap();
      await expect(list(page), step).toBeVisible();
      await expect(rail(page), step).toBeVisible();
    };
    await open(page);
    await expectFirstRow('hosted session');

    const external = { id: 'external-1', folder: project, label: 'main', state: 'ended', lastActivity: new Date().toISOString(), external: true };
    await page.route(
      (url) => url.pathname === '/api/sessions',
      (route) => (route.request().method() === 'GET' ? route.fulfill({ json: [external] }) : route.fallback()),
    );
    let socket: WebSocketRoute | undefined;
    await page.routeWebSocket(/\/api\/external-sessions\/[^/]+\/conversation$/, (ws) => {
      socket = ws;
    });
    await page.reload();
    await entry(page).tap();
    await expect.poll(() => socket !== undefined).toBe(true);
    socket!.send(JSON.stringify({ type: 'items', items: [{ kind: 'assistant', text: 'Hello from Claude' }] }));
    await expect(currentView(page)).toContainText('Hello from Claude');
    await pageSettled(page);
    await expectFirstRow('external session');
    await entry(page).tap();
    await expect(currentView(page)).toBeVisible();
    const loaded = loadedPages(page);
    await chooseInSessionMenu(page, 'Reload');
    await expect.poll(() => loaded).toEqual([`${remote}/`]);
  });

  // Scenario "The PC goes off and comes back while the app is open": the PC lost its power, the login is still valid
  test('REQ-14, REQ-15, REQ-16: the message comes by itself over an open dialog when the PC stops to answer, and "Try Again" brings the session back', async ({ page }) => {
    const session = watch(await startOnPc());
    await logIn(page);
    await open(page);
    await button(header(page), 'Back to the List').tap();
    await button(rail(page), 'Resume').tap();
    const search = page.getByRole('dialog', { name: 'Resume Session' }).getByLabel('Search Past Sessions');
    await search.fill('typed text');
    const loaded = loadedPages(page);

    freezePc();
    await expect(message(page)).toBeVisible(NOTICED);
    expect(await box(message(page))).toEqual({ x: 0, y: 0, ...PORTRAIT });
    await expect(tryAgain(page)).toBeInViewport({ ratio: 1 });
    const topmost = await page.evaluate(() => [
      document.elementFromPoint(5, 5)?.closest('[role="alertdialog"]') !== null,
      document.elementFromPoint(370, 660)?.closest('[role="alertdialog"]') !== null,
      document.activeElement?.closest('[role="alertdialog"]') !== null,
    ]);
    expect(topmost, 'the message is over the page and has the focus').toEqual([true, true, true]);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(message(page)).toBeVisible();

    await tryAgain(page).tap();
    await expect(tryAgain(page)).toHaveAttribute('aria-busy', 'true');
    await expect(tryAgain(page)).not.toHaveAttribute('aria-busy', 'true', NOTICED);
    await expect(message(page)).toBeVisible();
    expect(loaded, 'no page was loaded').toEqual([]);

    wakePc();
    await tryAgain(page).tap();
    await expect.poll(() => loaded).toEqual([`${remote}/`]);
    await expect(message(page)).toHaveCount(0);
    await open(page);
    await typeLine(page, 'hello again');
    await expect.poll(session.text).toContain('LINE:hello again');
  });

  // Decision "Unreachable message": it goes by itself, and the page under it is kept
  test('REQ-14, REQ-16: the message goes by itself when the PC answers again, and the page keeps its text and its live session', async ({ page }) => {
    const session = watch(await startOnPc());
    await logIn(page);
    await open(page);
    await typeLine(page, 'PROMPT');
    await page.keyboard.type('half a message');
    const loaded = loadedPages(page);
    freezePc();
    await expect(message(page)).toBeVisible(NOTICED);
    wakePc();
    await expect(message(page)).toHaveCount(0, NOTICED);
    expect(loaded, 'the page was not loaded again').toEqual([]);
    await expect(terminal(page)).toContainText('> half a message');
    await expect.poll(() => page.evaluate(() => document.activeElement?.className)).toBe('xterm-helper-textarea');
    await expect(async () => {
      await page.keyboard.press('Enter');
      expect(session.text()).toContain('LINE:half a message');
    }).toPass();
    await expect(terminal(page)).toContainText('LINE:half a message');
  });

  // Scenarios "The PC is still off" and "The PC goes off and comes back while the app is open": Vexel restarted
  test('REQ-14, REQ-15, REQ-16: "Reload" and "Try Again" never show an error page while Vexel is off, then the login page shows', async ({ page }) => {
    await logIn(page);
    const loaded = loadedPages(page);
    await stopServer();
    await reloadButton(page).tap();
    await expect(message(page)).toBeVisible();
    for (let press = 0; press < 2; press++) {
      await tryAgain(page).tap();
      await expect(tryAgain(page)).not.toHaveAttribute('aria-busy', 'true');
      await expect(message(page)).toBeVisible();
    }
    expect(loaded, 'no page was loaded').toEqual([]);
    expect(page.url()).toBe(`${remote}/`);

    await startServer();
    await expect(async () => {
      if (await message(page).isVisible()) await tryAgain(page).tap({ timeout: 1000 });
      await expect(logInButton(page)).toBeVisible({ timeout: 2000 });
    }).toPass();
    await expect(page).toHaveURL(`${remote}/login`);
    await logIn(page);
  });

  // Scenario "The PC is still off", on the login page
  test('REQ-14, REQ-15, REQ-16: the login page says that the PC cannot be reached, and works again after "Try Again"', async ({ page }) => {
    await page.goto(remote);
    await expect(logInButton(page)).toBeVisible();
    const loaded = loadedPages(page);
    await stopServer();
    await reloadButton(page).tap();
    await expect(message(page)).toBeVisible();
    await expect(tryAgain(page)).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(message(page)).toBeVisible();
    await tryAgain(page).tap();
    await expect(tryAgain(page)).not.toHaveAttribute('aria-busy', 'true');
    await expect(message(page)).toBeVisible();
    expect(loaded).toEqual([]);
    await startServer();
    await expect(async () => {
      if (await message(page).isVisible()) await tryAgain(page).tap({ timeout: 1000 });
      await expect(message(page)).toBeHidden({ timeout: 2000 });
    }).toPass();
    await logIn(page);
  });

  // Decision "Login page": the message comes by itself, and "Log In" with no answer shows it too
  test('REQ-14, REQ-16: on the login page, "Log In" with no answer from the PC shows the message and keeps the typed text', async ({ page }) => {
    await page.goto(remote);
    await username(page).fill('anna');
    await password(page).fill(PASSWORD);
    freezePc();
    const pressed = Date.now();
    await logInButton(page).tap();
    await expect(message(page)).toBeVisible(NOTICED);
    expect(Date.now() - pressed, 'not before the limit of 5 seconds').toBeGreaterThan(4500);
    wakePc();
    await expect(message(page)).toBeHidden(NOTICED);
    await expect(username(page)).toHaveValue('anna');
    await expect(password(page)).toHaveValue(PASSWORD);
    await expect(page.locator('body')).not.toContainText('Could not log in. Try again.');
    await logInButton(page).tap();
    await expect(list(page)).toBeVisible();
  });

  // Decision "Login page": the reach check runs there too
  test('REQ-14: the login page shows the message by itself when the PC stops to answer', async ({ page }) => {
    await page.goto(remote);
    await expect(logInButton(page)).toBeVisible();
    freezePc();
    await expect(message(page)).toBeVisible(NOTICED);
    wakePc();
    await expect(message(page)).toBeHidden(NOTICED);
  });

  // Scenario "The user gets a new version"
  test('REQ-13: after an update of Vexel, "Reload" and a login show the new version', async ({ page }) => {
    const updated = path.join(home, 'updated');
    await mkdir(path.join(updated, 'src'), { recursive: true });
    await cp(path.join(repoRoot, 'src', 'server'), path.join(updated, 'src', 'server'), { recursive: true });
    await cp(path.join(repoRoot, 'dist', 'web'), path.join(updated, 'dist', 'web'), { recursive: true });
    await symlink(path.join(repoRoot, 'node_modules'), path.join(updated, 'node_modules'));
    const description = JSON.parse(await readFile(path.join(repoRoot, 'package.json'), 'utf8')) as { version: string };
    await writeFile(path.join(updated, 'package.json'), JSON.stringify({ ...description, version: '98.7.6' }));
    const start = path.join(updated, 'dist', 'web', 'index.html');
    await writeFile(start, (await readFile(start, 'utf8')).replace('</head>', '<meta name="new-page" /></head>'));

    // The top bar shows the version on the PC interface only.
    await page.setViewportSize(LANDSCAPE);
    await logIn(page);
    await expect(topBar(page)).toContainText(`v${description.version}`);
    await stopServer();
    await startServer(updated);
    await expect(async () => {
      if (page.url() !== `${remote}/login`) await (await message(page).isVisible() ? tryAgain(page) : reloadButton(page)).tap({ timeout: 1000 });
      await expect(logInButton(page)).toBeVisible({ timeout: 2000 });
    }).toPass();
    await logIn(page);
    await expect(topBar(page)).toContainText('v98.7.6');
    await expect(page.locator('meta[name="new-page"]')).toHaveCount(1);
  });

  // Scenario "The bars and the keyboard hide nothing": the Android bars
  for (const { name, viewport, insets } of LAYOUTS) {
    test(`REQ-5: no control is under the Android bars in ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await startOnPc();
      await logIn(page);
      await setInsets(page, insets);
      const free = { top: insets.top, left: insets.left, bottom: viewport.height - insets.bottom, right: viewport.width - insets.right };
      const expectFree = async (step: string) => {
        await pageSettled(page);
        expect(await controlsOutside(page, free), step).toEqual([]);
      };
      await expectFree('session list');
      await button(topBar(page), 'Plan Usage').tap();
      await expectFree('plan usage');
      // On the phone the view is a sheet over the page (plan-unified_ui/REQ-20): its own button closes it.
      const usage = page.getByRole('dialog', { name: 'Plan Usage', exact: true });
      const sheetClose = button(usage, 'Close (Esc)');
      await ((await sheetClose.count()) === 1 ? sheetClose : button(topBar(page), 'Plan Usage')).tap();
      await expect(usage).toHaveCount(0);
      await button(rail(page), 'Settings').tap();
      const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
      await expect(settings).toBeVisible();
      await expectFree('settings');
      await button(settings, 'Close (Esc)').tap();
      await expect(settings).toHaveCount(0);
      await open(page);
      await expectFree('open session');
      freezePc();
      if (viewport === PORTRAIT) {
        // plan-unified_ui/REQ-16: the menu closes, and its button is busy while the check of the PC runs
        await chooseInSessionMenu(page, 'Reload');
        await expect(sessionMenu(page)).toHaveCount(0);
        await expect(moreActions(page)).toHaveAttribute('aria-busy', 'true');
      } else {
        await reloadButton(page).tap();
      }
      await expect(message(page)).toBeVisible(NOTICED);
      await expectFree('message');
      wakePc();
    });
  }

  // Scenario "The bars and the keyboard hide nothing": the keyboard in landscape
  test('REQ-5: in landscape the rows where the user types stay above the keyboard, and the terminal gets its rows back after', async ({ page }) => {
    await page.setViewportSize(LANDSCAPE);
    const session = watch(await startOnPc());
    await logIn(page);
    await open(page);
    expect(await page.evaluate(() => document.activeElement?.className), 'opening a session opens no keyboard').not.toBe('xterm-helper-textarea');
    await typeLine(page, 'PROMPT');
    await expect(terminal(page)).toContainText('? for shortcuts');
    const full = session.sizes().at(-1)!;
    await setKeyboard(page, LANDSCAPE_KEYBOARD_OPEN);
    await expect.poll(() => session.sizes().at(-1)).not.toBe(full);
    await expect(header(page)).toBeHidden();
    await expect(currentView(page).locator('.session-footer')).toBeHidden();
    const text = 'a message with some words '.repeat(8);
    for (const word of text.match(/\S+ /g)!) await page.keyboard.insertText(word);
    await expect.poll(async () => (await terminal(page).textContent())!.replaceAll('\u00a0', ' ').match(/some words/g)?.length ?? 0).toBeGreaterThanOrEqual(6);
    const typedRow = await box(terminal(page).locator('> div').filter({ has: page.locator('.xterm-cursor') }));
    expect(typedRow.y).toBeGreaterThanOrEqual((await box(terminalPanel(page))).y);
    expect(typedRow.y + typedRow.height).toBeLessThanOrEqual(LANDSCAPE_KEYBOARD_OPEN + TOLERANCE);
    const places = () =>
      page.evaluate(() => {
        const scrolled: string[] = [];
        for (let el = document.querySelector('.xterm-helper-textarea')!.parentElement; el; el = el.parentElement) {
          if (el.scrollTop !== 0 || el.scrollLeft !== 0) scrolled.push(el.className);
        }
        return { scrolled, page: window.scrollY };
      });
    expect(await places()).toEqual({ scrolled: [], page: 0 });
    const composed = 'una frase lunga scritta tutta di seguito dalla tastiera del telefono ok';
    const cdp = await page.context().newCDPSession(page);
    for (let length = 1; length <= composed.length; length++) {
      await cdp.send('Input.imeSetComposition', { text: composed.slice(0, length), selectionStart: length, selectionEnd: length });
    }
    expect(await places(), 'a long composition').toEqual({ scrolled: [], page: 0 });
    await cdp.send('Input.insertText', { text: composed });
    await expect(terminal(page)).toContainText(/telefono\sok/);
    await setKeyboard(page, null);
    await expect.poll(() => session.sizes().at(-1)).toBe(full);
    await expect(header(page)).toBeVisible();
    await page.keyboard.press('Enter');
    await expect.poll(session.text).toContain(`LINE:${text}${composed}\r`);
  });

  // InstalledApp spec: a dialog stays above the keyboard
  test('REQ-5: in landscape the field of a dialog stays above the keyboard', async ({ page }) => {
    await page.setViewportSize(LANDSCAPE);
    await logIn(page);
    await button(rail(page), 'Resume').tap();
    const dialog = page.getByRole('dialog', { name: 'Resume Session' });
    const search = dialog.getByLabel('Search Past Sessions');
    await search.tap();
    await setKeyboard(page, LANDSCAPE_KEYBOARD_OPEN);
    for (const target of [search, button(dialog, 'Close (Esc)')]) {
      const { y, height } = await box(target);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y + height).toBeLessThanOrEqual(LANDSCAPE_KEYBOARD_OPEN + TOLERANCE);
    }
  });

  // SessionView spec, "Installed app": the swipe and the focus only with a tap, as in the phone layout
  test('REQ-5: in landscape a swipe scrolls the terminal and opens no keyboard, and only a tap gives it the focus', async ({ page }) => {
    await page.setViewportSize(LANDSCAPE);
    const session = watch(await startOnPc());
    await expect.poll(session.text).toContain('READY');
    session.send('COUNT');
    await expect.poll(session.text).toContain('COUNT-DONE');
    await logIn(page);
    await entry(page).tap();
    await expect(terminal(page)).toContainText('COUNT-DONE');
    await pageSettled(page);
    const { x, y, height } = await box(terminalPanel(page));
    const cdp = await page.context().newCDPSession(page);
    const point = (at: number) => [{ x: x + 120, y: at, id: 0 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(y + 30) });
    for (let step = 1; step <= 10; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(y + 30 + ((height - 60) * step) / 10) });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(terminal(page)).not.toContainText('COUNT-DONE');
    await expect(terminal(page)).toContainText(/L003\d\d/);
    const focused = () => page.evaluate(() => document.activeElement?.classList.contains('xterm-helper-textarea'));
    expect(await focused()).toBe(false);
    await terminalPanel(page).tap();
    expect(await focused()).toBe(true);
  });

  // SessionView spec, "Rules and invariants": only a finished layout is measured
  test('REQ-5: a phone that rotates many times never sends a size of a half-changed page', async ({ page }) => {
    const session = watch(await startOnPc());
    await logIn(page);
    await open(page);
    await expect.poll(() => session.sizes().length).toBeGreaterThan(0);
    const portrait = session.sizes().at(-1)!;
    await page.setViewportSize(LANDSCAPE);
    await expect.poll(() => session.sizes().at(-1)).not.toBe(portrait);
    await page.waitForTimeout(1000);
    const landscape = session.sizes().at(-1)!;
    for (let turn = 0; turn < 12; turn++) {
      for (const [size, viewport] of [[portrait, PORTRAIT], [landscape, LANDSCAPE]] as const) {
        await page.setViewportSize(viewport);
        await expect.poll(() => session.sizes().at(-1), { message: `turn ${turn}` }).toBe(size);
      }
    }
    expect([...new Set(session.sizes())].sort()).toEqual([portrait, landscape].sort());
  });

  // plan-unified_ui/REQ-17, REQ-96: the lock is asked, and a refusal shows nothing
  test('plan-unified_ui/REQ-96: the app asks for portrait once, and a refused request gives no error and no message', async ({ page }) => {
    const asked = await refuseLock(page);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await logIn(page);
    await expect.poll(asked).toEqual(['portrait']);
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  });

  // plan-unified_ui/REQ-94, REQ-95 — scenario "the status bar follows the theme"
  test('plan-unified_ui/REQ-94, REQ-95: the declared colour is the one of the top of the screen, in each theme and look, and follows a change of theme with no reload', async ({ page, context }) => {
    const pixels = await context.newPage();
    const declared = () => page.evaluate(() => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content);
    /** The colours of both, read by the browser as red, green, blue and opacity. */
    const colors = async () => {
      await pageSettled(page);
      const picture = await page.screenshot({ clip: { x: 0, y: 0, width: PORTRAIT.width, height: 4 } });
      return pixels.evaluate(
        async ({ source, color }) => {
          const image = new Image();
          image.src = source;
          await image.decode();
          const drawing = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: 4 }).getContext('2d')!;
          drawing.drawImage(image, 0, 0);
          const seen = [4, 120, 370].map((x) => [...drawing.getImageData(x, 2, 1, 1).data]);
          drawing.clearRect(0, 0, 10, 4);
          drawing.fillStyle = color;
          drawing.fillRect(0, 0, 10, 4);
          return { seen, declared: CSS.supports('color', color) ? [...drawing.getImageData(1, 1, 1, 1).data] : [] };
        },
        { source: `data:image/png;base64,${picture.toString('base64')}`, color: await declared() },
      );
    };
    const expectSame = async (step: string, limit = 10) => {
      const { seen, declared: given } = await colors();
      expect(given[3], `${step}: an opaque colour`).toBe(255);
      // The soft light of the page moves a channel by a few units.
      for (const pixel of seen) expect(Math.max(...pixel.map((channel, index) => Math.abs(channel - given[index]!))), `${step}: declared ${given}, seen ${pixel}`).toBeLessThanOrEqual(limit);
    };

    await startOnPc();
    await page.goto(remote);
    await expect(logInButton(page)).toBeVisible();
    // Its light is the strongest at the top edge, and the declared colour is the page background (decision "Which colour").
    await expectSame('login page', 30);
    await logIn(page);
    const lists = new Set<string>();
    for (const look of ['vexel', 'windows11']) {
      for (const theme of ['light', 'dark', 'dark-blue']) {
        await page.evaluate(([nextLook, nextTheme]) => {
          localStorage.setItem('ai-client.look', nextLook!);
          localStorage.setItem('ai-client.theme', nextTheme!);
        }, [look, theme]);
        await page.reload();
        await expect(page.locator(`html[data-look="${look}"][data-theme="${theme}"]`)).toBeAttached();
        await expect(entry(page)).toBeVisible();
        await expectSame(`${look}, ${theme}, list`);
        lists.add(await declared());
        await open(page);
        await expectSame(`${look}, ${theme}, session`);
        const session = await declared();
        await openSessionMenu(page);
        expect(await declared(), 'a sheet changes nothing').toBe(session);
        await page.keyboard.press('Escape');
        await expect(sessionMenu(page)).toHaveCount(0);
        await button(header(page), 'Back to the List').tap();
        await expect(list(page)).toBeVisible();
        await expectSame(`${look}, ${theme}, back to the list`);
      }
    }
    expect(lists.size, 'each theme has its colour').toBe(3);

    const loaded = loadedPages(page);
    await button(rail(page), 'Settings').tap();
    const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
    const before = await declared();
    await settings.getByText('Light', { exact: true }).tap();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect.poll(declared).not.toBe(before);
    await button(settings, 'Close (Esc)').tap();
    await expect(settings).toHaveCount(0);
    await expectSame('after the change of theme');
    expect(loaded, 'no reload').toEqual([]);
  });

  // Decision "Pull to reload"
  test('REQ-15: the pull gesture does not load the page again, on the login page and after the login', async ({ page }) => {
    const pull = () => page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY);
    await page.goto(remote);
    await expect(logInButton(page)).toBeVisible();
    expect(await pull()).toBe('none');
    await logIn(page);
    expect(await pull(), 'portrait').toBe('none');
    await page.setViewportSize(LANDSCAPE);
    expect(await pull(), 'landscape').toBe('none');
  });
});

// Decision "Where the new controls appear"
test('REQ-12, REQ-14: the same phone in a browser tab has no "Reload" and no message, on the login page and after the login', async ({ page }) => {
  const askedOrientations = await refuseLock(page);
  await page.goto(remote);
  await expect(logInButton(page)).toBeVisible();
  await expect(reloadButton(page)).toHaveCount(0);
  await startOnPc();
  await logIn(page);
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await expect(reloadButton(page)).toHaveCount(0);
  await open(page);
  await openSessionMenu(page);
  await expect(reloadButton(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  // plan-unified_ui/REQ-17: a browser page turns with the phone
  expect(await askedOrientations()).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-installed-app'))).toBe(false);
  await page.waitForTimeout(12_000);
  expect(asked, 'no reach check').not.toContain('/api/access-kind');
  freezePc();
  await page.waitForTimeout(27_000);
  await expect(message(page)).toHaveCount(0);
  wakePc();
});
