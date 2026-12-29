// e2e of plan-remote_access, batch phone-screen: the main flow, the key bar, the keyboard and the other screens on an iPhone in portrait.
// Each test starts its own server, with its own data folder and its remote port on 127.0.0.1 only.
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { appendFile, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Locator, type Page, type WebSocketRoute, expect, test } from '@playwright/test';
import { clientKey } from './client-keys';
import { contrastOf, READABLE } from './contrast';
import { currentView, pageSettled } from './motion';
import { chooseInSessionMenu, moreActions, openSessionMenu, sessionMenu } from './session-menu';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const fakeClaude = fileURLToPath(new URL('../test-support/fake-claude.mjs', import.meta.url));
const PASSWORD = 'correct horse battery';
const PHONE = { width: 375, height: 667 };
const KEYBOARD_OPEN = 360;
const KEYS = ['Esc', 'Tab', 'Enter', 'Send now', '↑', '↓', '←', '→', 'Ctrl+C'];
// Longer than the time in which a new answer key takes no tap (spec TerminalKeyBar).
const ANSWER_KEYS_READY_MS = 700;
// Rounding of fractional layout sizes.
const TOLERANCE = 1;

let home: string;
let project: string;
let local: string;
let remote: string;
let server: ChildProcess | undefined;
const watchers: WebSocket[] = [];

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder = project) => list(page).locator('.session-entry').filter({ has: page.getByTitle(folder, { exact: true }) });
const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const railButton = (page: Page, name: string) => rail(page).getByRole('button', { name, exact: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');
const terminalPanel = (page: Page) => currentView(page).getByRole('region', { name: /^Terminal/ });
const header = (page: Page) => currentView(page).locator('.session-header');
const footer = (page: Page) => currentView(page).locator('.session-footer');
const keyBar = (page: Page) => page.getByRole('group', { name: 'Terminal Keys' });
const tapKey = (page: Page, name: string) => button(keyBar(page), name).tap();
const messageField = (page: Page) => page.getByRole('textbox', { name: 'Message Claude', exact: true });
const messageProblem = (page: Page) => currentView(page).getByRole('alert');
const sheet = (page: Page, name: 'Git Explorer' | 'Subagents') => currentView(page).getByRole('dialog', { name, exact: true });
const tapSend = (page: Page) => button(currentView(page), 'Send').tap();
const hexOf = (text: string) => Buffer.from(text).toString('hex');

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

const send = (route: string, method: string, body: unknown) =>
  fetch(`${local}${route}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function startOnPc(folder = project): Promise<string> {
  const answer = await send('/api/sessions', 'POST', { path: folder });
  expect(answer.status).toBe(201);
  return ((await answer.json()) as { id: string }).id;
}

/** The raw output of a session, read by a client that sends no size. */
function watch(id: string) {
  const socket = new WebSocket(`${local.replace('http', 'ws')}/api/sessions/${id}/attach`);
  watchers.push(socket);
  let text = '';
  socket.addEventListener('message', (event) => (text += String(event.data)));
  const inputs = () => [...text.matchAll(/IN:([0-9a-f]+)/g)].map((match) => match[1]);
  return {
    id,
    text: () => text,
    inputs,
    sizes: () => [...text.matchAll(/WINCH:(\d+)x(\d+)/g)].map((match) => ({ columns: Number(match[1]), rows: Number(match[2]) })),
    type: (data: string) => socket.send(JSON.stringify({ type: 'input', data })),
    send: (line: string) => socket.send(JSON.stringify({ type: 'input', data: `${line}\r` })),
    resize: (cols: number, rows: number) => socket.send(JSON.stringify({ type: 'resize', cols, rows })),
  };
}
type Watched = ReturnType<typeof watch>;

async function logIn(page: Page): Promise<void> {
  await page.goto(remote);
  await page.getByLabel('Username', { exact: true }).tap();
  await page.keyboard.type('anna');
  await page.getByLabel('Password', { exact: true }).tap();
  await page.keyboard.type(PASSWORD);
  await button(page, 'Log In').tap();
  await expect(list(page)).toBeVisible();
}

async function open(page: Page, folder = project): Promise<void> {
  await entry(page, folder).getByTitle(folder, { exact: true }).tap();
  await expect(terminal(page)).toContainText('READY');
  await pageSettled(page);
}

/** A login, and the session of `project` started on the PC and open on the phone. */
async function openSession(page: Page): Promise<Watched> {
  const session = watch(await startOnPc());
  await logIn(page);
  await open(page);
  return session;
}

/** With nothing open in Claude Code, the tap starts the writing in the message field. */
async function typeLine(page: Page, text: string): Promise<void> {
  await terminalPanel(page).tap();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

const terminalFocused = (page: Page) => page.evaluate(() => document.activeElement?.classList.contains('xterm-helper-textarea') ?? false);

/** Claude asks a question that shows no list, so the terminal takes typed text and still echoes it. An Enter or a digit answers it. */
async function askAndTapTerminal(page: Page, session: Watched): Promise<void> {
  const event = { hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion' };
  expect((await send(`/api/sessions/${session.id}/hook-events`, 'POST', event)).status).toBe(204);
  await expect(header(page)).toContainText('Needs Input');
  await terminalPanel(page).tap();
  expect(await terminalFocused(page)).toBe(true);
}

async function box(target: Locator) {
  const found = await target.boundingBox();
  expect(found, 'the element is on screen').not.toBeNull();
  return found!;
}

/** plan-remote_access/REQ-41: no zoom, no sideways scroll, and no control past the edges, unless its own row scrolls sideways. The terminal fits a frame after its panel. */
async function expectFits(page: Page, step: string, width = PHONE.width): Promise<void> {
  await pageSettled(page);
  const measure = () => page.evaluate(() => {
    const right = document.documentElement.clientWidth;
    const scrollsInside = (el: Element) => {
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
        if (['auto', 'scroll'].includes(getComputedStyle(up).overflowX) && up.scrollWidth > up.clientWidth) return true;
      }
      return false;
    };
    window.scrollTo(500, 0);
    const scrolled = window.scrollX;
    window.scrollTo(0, 0);
    const past = [...document.querySelectorAll('button, input, h2, [role="tab"], .xterm-screen, .session-entry')].filter((el) => {
      const { left, right: end, width: wide } = el.getBoundingClientRect();
      return wide > 0 && el.checkVisibility({ visibilityProperty: true }) && (left < -0.5 || end > right + 0.5) && !scrollsInside(el);
    });
    return {
      scrolled,
      pageWidth: document.documentElement.scrollWidth,
      windowWidth: window.innerWidth,
      zoom: window.visualViewport!.scale,
      past: past.map((el) => el.getAttribute('aria-label') ?? el.textContent?.slice(0, 40) ?? el.className),
    };
  });
  await expect.poll(measure, { message: step }).toEqual({ scrolled: 0, pageWidth: width, windowWidth: width, zoom: 1, past: [] });
}

/** iOS zooms the page on the focus of a field under 16 px. */
async function expectNoZoomFields(page: Page, step: string): Promise<void> {
  const fields = await page
    .locator('input:not([type="radio"], [type="checkbox"]), textarea, select')
    .evaluateAll((all) => all.map((el) => ({ name: el.getAttribute('aria-label') ?? el.className, size: parseFloat(getComputedStyle(el).fontSize) })));
  expect(fields.length, `${step}: fields on the page`).toBeGreaterThan(0);
  expect(fields.filter(({ size }) => size < 16), step).toEqual([]);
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

/** The columns and rows Claude Code has now. */
async function sizeNow(session: Watched, tag: string): Promise<{ columns: number; rows: number }> {
  session.send(`RULER ${tag}`);
  const done = new RegExp(`RULER-DONE ${tag} (\\d+)x(\\d+)`);
  await expect.poll(session.text).toMatch(done);
  const [, columns, rows] = session.text().match(done)!;
  return { columns: Number(columns), rows: Number(rows) };
}

async function swipe(page: Page, fromY: number, toY: number, fingers = 1): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const points = (y: number) => Array.from({ length: fingers }, (_, id) => ({ x: 120 + id * 100, y, id }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(fromY) });
  for (let step = 1; step <= 10; step++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(fromY + ((toY - fromY) * step) / 10) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/** A gesture that opens two fingers over the element, as a phone gets it. */
async function pinch(page: Page, target: Locator): Promise<void> {
  const { x, y, width, height } = await box(target);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.synthesizePinchGesture', { x: x + width / 2, y: y + height / 2, scaleFactor: 2, gestureSourceType: 'touch' });
  await cdp.detach();
}

/** The places of the terminal and of its hidden field, and every container around the field that has scrolled. */
const terminalPlaces = (page: Page) =>
  page.evaluate(() => {
    const field = document.querySelector('.xterm-helper-textarea')!;
    const scrolled: string[] = [];
    for (let el = field.parentElement; el; el = el.parentElement) {
      if (el.scrollTop !== 0 || el.scrollLeft !== 0) scrolled.push(`${el.className} ${el.scrollLeft},${el.scrollTop}`);
    }
    const y = (selector: string) => Math.round(document.querySelector(selector)!.getBoundingClientRect().y);
    return { scrolled, page: window.scrollY, screenY: y('.xterm-screen'), fieldY: Math.round(field.getBoundingClientRect().y), cursorY: document.querySelector('.xterm-cursor') ? y('.xterm-cursor') : null };
  });

const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: project });

test.use({ viewport: PHONE, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true });

test.beforeEach(async () => {
  home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-phone-')));
  project = path.join(home, 'a-project-with-quite-a-long-folder-name');
  await mkdir(project);
  const history = path.join(home, 'claude', 'projects', 'past');
  await mkdir(history, { recursive: true });
  for (let n = 1; n <= 25; n++) {
    const common = { cwd: project, sessionId: `past-${n}`, isSidechain: false };
    const lines = [
      { ...common, type: 'user', message: { role: 'user', content: `Old message ${n} with a text that is longer than the width of the phone` } },
      { ...common, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] } },
    ];
    await writeFile(path.join(history, `past-${n}.jsonl`), lines.map((line) => `${JSON.stringify(line)}\n`).join(''));
  }
  const localPort = await freePort();
  const port = await freePort();
  local = `http://127.0.0.1:${localPort}`;
  remote = `https://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
    cwd: repoRoot,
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
  await send('/api/remote-access/settings', 'PUT', { port: String(port), username: 'anna', password: PASSWORD, publicAddress: '127.0.0.1' });
  const on = await send('/api/remote-access/settings', 'PUT', { enabled: true });
  expect(((await on.json()) as { status: string }).status).toBe('active');
});

test.afterEach(async () => {
  for (const socket of watchers.splice(0)) socket.close();
  const child = server;
  server = undefined;
  if (child && child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
    await exited;
    clearTimeout(timer);
  }
  await rm(home, { recursive: true, force: true });
});

for (const width of [375, 320]) {
  // Scenario "The user answers a permission from the iPhone in portrait"
  test(`REQ-41, REQ-43: from the login to an answered permission, the page never zooms nor scrolls sideways at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ ...PHONE, width });
    const session = watch(await startOnPc());
    await page.goto(remote);
    await expect(button(page, 'Log In')).toBeVisible();
    await expectFits(page, 'login page', width);
    await expectNoZoomFields(page, 'login page');
    await logIn(page);
    await expect(entry(page)).toBeVisible();
    await expectFits(page, 'session list', width);

    session.send('MENU');
    await expect(entry(page)).toContainText('Needs Input');
    await open(page);
    await expectFits(page, 'open session', width);
    await expectNoZoomFields(page, 'open session');
    for (const key of ['↓', '↓', '↑']) await tapKey(page, key);
    await expect.poll(() => session.inputs().length).toBeGreaterThanOrEqual(4);
    await terminalPanel(page).tap();
    await page.keyboard.press('Enter');
    await expect(terminal(page)).toContainText('CHOICE:2');
    await expect(header(page)).toContainText('Idle');
    await typeLine(page, 'thanks');
    await expect(terminal(page)).toContainText('LINE:thanks');
    await expectFits(page, 'answered permission', width);
  });
}

const BAR = ['Sessions', 'Projects', 'New Claude Code Session', 'Resume', 'Settings'];
const topTitle = (page: Page) => page.getByRole('banner').getByRole('heading', { level: 1 });

// plan-remote_access/REQ-41: decision "One view at a time", "Rail" and "Session header"; plan-unified_ui/REQ-13, REQ-14, REQ-15
test('REQ-41: the phone shows the list with a bottom bar of five entries, or the open session without them', async ({ page }) => {
  await startOnPc();
  await logIn(page);
  await expect(rail(page).getByRole('button')).toHaveCount(BAR.length);
  for (const screen of [320, PHONE.width]) {
    await page.setViewportSize({ width: screen, height: PHONE.height });
    let edge = 0;
    for (const name of BAR) {
      await expect(railButton(page, name)).toBeInViewport({ ratio: 1 });
      const { x, y, width, height } = await box(railButton(page, name));
      expect(Math.min(width, height), `${screen} px: ${name} is a touch target`).toBeGreaterThanOrEqual(44);
      expect(x, `${screen} px: ${name} comes after the one before`).toBeGreaterThanOrEqual(edge - TOLERANCE);
      expect(y, `${screen} px: ${name} is at the bottom`).toBeGreaterThan(PHONE.height / 2);
      edge = x + width;
    }
    const bar = await box(rail(page));
    const edges = [bar.x, bar.x + bar.width - screen, bar.y + bar.height - PHONE.height];
    expect(Math.max(...edges.map(Math.abs)), `${screen} px: the bar is attached to the left, right and bottom edges`).toBeLessThanOrEqual(TOLERANCE);
  }
  await expect(topTitle(page)).toHaveText('Sessions');
  await railButton(page, 'Projects').tap();
  await expect(topTitle(page)).toHaveText('Projects');
  await railButton(page, 'Sessions').tap();
  await expect(topTitle(page)).toHaveText('Sessions');
  await expect(page.getByRole('tooltip').filter({ visible: true })).toHaveCount(0);

  await open(page);
  await expect(rail(page)).toBeHidden();
  await expect(list(page)).toBeHidden();
  await button(header(page), 'Back to the List').tap();
  await expect(list(page)).toBeVisible();
});

// plan-unified_ui/REQ-46, REQ-50, REQ-89, REQ-90
test('plan-unified_ui/REQ-46, REQ-50: the header is one row of touch targets, and "More actions" holds the rest of the session', async ({ page }) => {
  git('init', '-q', '-b', 'main');
  const id = await startOnPc();
  const label = 'Write the summary of the release and send it to the team before noon';
  for (const event of [{ hook_event_name: 'UserPromptSubmit', prompt: label }, { hook_event_name: 'Stop' }]) {
    expect((await send(`/api/sessions/${id}/hook-events`, 'POST', event)).status).toBe(204);
  }
  await logIn(page);
  await open(page);
  for (const width of [320, PHONE.width]) {
    await page.setViewportSize({ width, height: PHONE.height });
    await expectFits(page, 'open session', width);
    await expect(header(page).getByText('Idle', { exact: true })).toBeAttached();
    await expect(header(page).getByRole('button')).toHaveCount(2);
    let edge = 0;
    const middles: number[] = [];
    for (const part of [
      button(header(page), 'Back to the List'),
      header(page).getByRole('heading', { name: path.basename(project) }),
      button(header(page), 'More actions'),
    ]) {
      const { x, y, width: wide, height } = await box(part);
      expect(x, `${width} px: left to right with no overlap`).toBeGreaterThanOrEqual(edge - TOLERANCE);
      edge = x + wide;
      middles.push(y + height / 2);
    }
    expect(Math.max(...middles) - Math.min(...middles), `${width} px: one row`).toBeLessThanOrEqual(4);
    for (const target of await header(page).getByRole('button').all()) {
      const { width: wide, height } = await box(target);
      expect(Math.min(wide, height), `${width} px: ${await target.getAttribute('aria-label')} is a touch target`).toBeGreaterThanOrEqual(44);
    }
    await expect(footer(page)).toHaveCount(0);

    await button(header(page), 'More actions').tap();
    const menu = sessionMenu(page);
    await expect(menu).toContainText(label);
    await expect(menu).toContainText(project);
    await expectFits(page, 'session menu', width);
    for (const name of ['Interrupt', 'Search', 'Git changes', 'Subagents', 'Smaller text', 'Larger text', 'Rename session', 'Terminate session']) {
      // On a low screen the menu scrolls to its last entries.
      if (name === 'Rename session') await swipe(page, 600, 300);
      await expect(button(menu, name)).toBeInViewport({ ratio: 1 });
      expect((await box(button(menu, name))).height, `${width} px: ${name} is a touch target`).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
  }
});

// plan-unified_ui/REQ-99 — scenario "the user stops Claude from the "⋯" menu"
test('plan-unified_ui/REQ-99: "Interrupt" in the menu stops the turn, and the focus is on "More actions", not in the terminal', async ({ page }) => {
  const session = await openSession(page);
  await typeLine(page, 'WORK');
  await expect(header(page).getByText('Running', { exact: true })).toBeAttached();
  const before = session.inputs().length;
  await chooseInSessionMenu(page, 'Interrupt');
  await expect(sessionMenu(page)).toHaveCount(0);
  await expect(header(page).getByText('Idle', { exact: true })).toBeAttached();
  await expect(moreActions(page)).toBeFocused();
  expect(session.inputs().slice(before)).toEqual([hexOf('\x1b')]);
});

// plan-unified_ui/REQ-98 — scenario "the user searches in the terminal"
test('plan-unified_ui/REQ-98: "Search" in the menu opens the search ready to type, and its close gives the focus to "More actions"', async ({ page }) => {
  await openSession(page);
  const search = currentView(page).getByRole('search', { name: 'Terminal search' });
  await chooseInSessionMenu(page, 'Search');
  await expect(sessionMenu(page)).toHaveCount(0);
  await pageSettled(page);
  await expect(search.getByRole('textbox', { name: 'Search in terminal' })).toBeFocused();
  await page.keyboard.type('READY');
  await expect(search.getByRole('status')).toHaveText(/ of \d+$/);
  await expectFits(page, 'search open');
  await button(search, 'Close search').tap();
  await expect(search).toHaveCount(0);
  await expect(moreActions(page)).toBeFocused();
});

// plan-unified_ui/REQ-97 — scenario "the user pinches the screen"
test('plan-unified_ui/REQ-97: the zoom gesture enlarges nothing on the login page, the list and the terminal, and in landscape', async ({ page }) => {
  const expectNoZoom = async (step: string, target: Locator) => {
    await pageSettled(page);
    await pinch(page, target);
    expect(await page.evaluate(() => window.visualViewport!.scale), step).toBe(1);
  };
  await startOnPc();
  await page.goto(remote);
  await expect(button(page, 'Log In')).toBeVisible();
  await expectNoZoom('login page', page.locator('body'));
  await logIn(page);
  await expectNoZoom('list', list(page));
  await open(page);
  await expectNoZoom('terminal', terminalPanel(page));
  await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
  await expectNoZoom('landscape', terminalPanel(page));
});

const confirmation = (page: Page) => page.getByRole('alertdialog').or(page.getByRole('dialog')).filter({ hasText: 'Terminate the Session?' });

async function expectOpenAsEnded(page: Page): Promise<void> {
  await expect(header(page).getByText('Ended', { exact: true })).toBeAttached();
  await expect(list(page)).toBeHidden();
  await expect(terminalPanel(page)).toBeVisible();
  await button(header(page), 'More actions').tap();
  await expect(button(sessionMenu(page), 'Rename session')).toBeVisible();
  // plan-unified_ui/REQ-63, REQ-98, REQ-99
  for (const name of ['Subagents', 'Search']) await expect(button(sessionMenu(page), name)).toBeVisible();
  await expect(button(sessionMenu(page), 'Interrupt')).toHaveCount(0);
  await expect(button(sessionMenu(page), 'Terminate session')).toHaveCount(0);
}

test('plan-unified_ui/REQ-49, REQ-51: "Terminate session" stops an idle session at once, and the session stays open as ended', async ({ page }) => {
  await openSession(page);
  await button(header(page), 'More actions').tap();
  await button(sessionMenu(page), 'Terminate session').tap();
  await expectOpenAsEnded(page);
  await expect(confirmation(page)).toHaveCount(0);
});

test('plan-unified_ui/REQ-49, REQ-51: "Terminate session" asks first while Claude is working', async ({ page }) => {
  await openSession(page);
  await typeLine(page, 'WORK');
  await expect(header(page).getByText('Running', { exact: true })).toBeAttached();
  await button(header(page), 'More actions').tap();
  await button(sessionMenu(page), 'Terminate session').tap();
  await expect(confirmation(page)).toBeVisible();
  await expectFits(page, 'confirmation');
  await expect(header(page).getByText('Running', { exact: true })).toBeAttached();
  await button(confirmation(page), 'Terminate').tap();
  await expectOpenAsEnded(page);
});

test('plan-unified_ui/REQ-52: "Resume session" shows in an open ended session, and resumes it', async ({ page }) => {
  const id = await startOnPc();
  for (const event of [{ hook_event_name: 'UserPromptSubmit', prompt: 'Old message 1', session_id: 'past-1' }, { hook_event_name: 'Stop', session_id: 'past-1' }]) {
    expect((await send(`/api/sessions/${id}/hook-events`, 'POST', event)).status).toBe(204);
  }
  await logIn(page);
  await open(page);
  const resume = button(currentView(page), 'Resume session');
  await expect(resume).toHaveCount(0);
  await button(header(page), 'More actions').tap();
  await button(sessionMenu(page), 'Terminate session').tap();
  await expect(resume).toBeInViewport({ ratio: 1 });
  expect((await box(resume)).height).toBeGreaterThanOrEqual(44);
  await expectFits(page, 'ended session');
  await resume.tap();
  await expect(terminal(page)).toContainText('"--resume","past-1"');
  await expect(resume).toHaveCount(0);
});

test('plan-unified_ui/REQ-48: "Rename session" on the phone opens a window, and the list shows the new name', async ({ page }) => {
  await openSession(page);
  await button(header(page), 'More actions').tap();
  await button(sessionMenu(page), 'Rename session').tap();
  const dialog = page.getByRole('dialog', { name: 'Rename session' });
  const field = dialog.getByRole('textbox', { name: 'Session Name' });
  await expect(field).toBeFocused();
  await expectFits(page, 'rename window');
  await expectNoZoomFields(page, 'rename window');
  await field.fill('Release notes');
  await button(dialog, 'Rename').tap();
  await expect(dialog).toHaveCount(0);
  await button(header(page), 'Back to the List').tap();
  await expect(entry(page)).toContainText('Release notes');
});

// plan-unified_ui/REQ-91, AppLayout "Phone layout"
test('plan-unified_ui/REQ-91: the last row of a long list scrolls free of the bottom bar, and a focused row is never under it', async ({ page }) => {
  for (let count = 0; count < 9; count++) await startOnPc();
  await logIn(page);
  const rows = list(page).locator('.session-entry');
  await expect(rows).toHaveCount(9);
  const barTop = (await box(rail(page))).y;
  expect((await box(rows.last())).y, 'the list is longer than the screen').toBeGreaterThan(barTop);
  const bottomOf = async (index: number) => {
    const { y, height } = await box(rows.nth(index));
    return y + height;
  };
  await swipe(page, 450, 60);
  await expect(async () => {
    await swipe(page, 450, 60);
    expect(await bottomOf(8)).toBeLessThanOrEqual(barTop + TOLERANCE);
  }).toPass({ timeout: 20_000 });

  await railButton(page, 'Sessions').focus();
  for (let index = 0; index < 9; index++) {
    await rows.nth(index).focus();
    await expect.poll(() => bottomOf(index), { message: `row ${index}` }).toBeLessThanOrEqual(barTop + TOLERANCE);
  }
});

// plan-unified_ui/REQ-86 — scenario "The user logs out from the phone"
test('plan-unified_ui/REQ-86: "Log Out" is in Appearance on the phone, says when it fails, and shows the login page', async ({ page }) => {
  await logIn(page);
  await railButton(page, 'Settings').tap();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(settings.getByRole('tab', { name: 'Appearance', exact: true })).toHaveAttribute('aria-selected', 'true');
  const logOut = button(settings, 'Log Out');
  await logOut.scrollIntoViewIfNeeded();
  expect((await box(logOut)).height).toBeGreaterThanOrEqual(44);

  await page.route('**/api/logout', (route) => route.fulfill({ status: 500, json: {} }));
  await logOut.tap();
  const failure = page.getByText('Could not log out. Try again.', { exact: true });
  await expect(failure).toBeVisible();
  // The toast takes no tap, so it is not hit: it is made a target here to see what is drawn over it.
  const onTop = await failure.evaluate((el) => {
    (el as HTMLElement).style.pointerEvents = 'auto';
    const { left, top, width, height } = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });
  expect(onTop, 'the message is above the sheet').toBe(true);
  await expect(settings).toBeVisible();

  await page.unroute('**/api/logout');
  await logOut.tap();
  await expect(button(page, 'Log In')).toBeVisible();
  await expect(page).toHaveURL(`${remote}/login`);
});

// plan-unified_ui/REQ-86: a remote client only
test('plan-unified_ui/REQ-86: the local client has no "Log Out" in Appearance', async ({ page }) => {
  await page.goto(local);
  await railButton(page, 'Settings').tap();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(settings.getByRole('radio', { name: 'Dark Blue', exact: true })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Log Out' })).toHaveCount(0);
});

// plan-unified_ui/REQ-17, REQ-86, REQ-92 — scenario "The user turns the phone"
test('plan-unified_ui/REQ-17: a turned phone shows the PC interface with the same session and "Log Out" in the column, and back', async ({ page }) => {
  const session = await openSession(page);
  const portrait = await sizeNow(session, 'aa');
  await currentView(page).locator('.xterm').evaluate((el) => el.setAttribute('data-same-terminal', ''));
  const sameTerminal = currentView(page).locator('.xterm[data-same-terminal]');

  await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
  await expect(list(page)).toBeVisible();
  await expect(sameTerminal).toBeVisible();
  await expect(terminal(page)).toContainText('RULER-DONE aa');
  await expect(rail(page).getByRole('button')).toHaveText(['New Claude Code Session', 'Sessions', 'Projects', 'Resume', 'Log Out', /^Settings/]);
  for (const entryButton of await rail(page).getByRole('button').all()) await expect(entryButton).toBeInViewport({ ratio: 1 });
  await expect(button(page, 'Back to the List')).toHaveCount(0);
  await expect(keyBar(page)).toHaveCount(0);
  await expect.poll(() => session.sizes().at(-1)?.rows ?? portrait.rows).toBeLessThan(portrait.rows);
  await railButton(page, 'Settings').tap();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(settings).toBeVisible();
  await expect(button(settings, 'Log Out')).toHaveCount(0);
  await button(settings, 'Close (Esc)').tap();
  await expect(settings).toHaveCount(0);

  await page.setViewportSize(PHONE);
  await expect(rail(page)).toBeHidden();
  await expect(sameTerminal).toBeVisible();
  await expect.poll(() => session.sizes().at(-1)).toEqual(portrait);
});

// plan-joined_list/REQ-15 — scenario "The phone interface does not change"
test('plan-joined_list/REQ-15: a list hidden in landscape shows in portrait, where its entry never hides it, and is still hidden back in landscape', async ({ page }) => {
  await startOnPc();
  await logIn(page);
  await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
  await button(list(page), 'Hide the list').tap();
  await expect(list(page)).toBeHidden();

  await page.setViewportSize(PHONE);
  await expect(entry(page)).toBeVisible();
  await railButton(page, 'Sessions').tap();
  await expect(entry(page)).toBeVisible();
  await railButton(page, 'Projects').tap();
  await expect(topTitle(page)).toHaveText('Projects');
  await expect(list(page)).toBeVisible();

  await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
  await expect(rail(page)).toBeVisible();
  await expect(list(page)).toBeHidden();
});

// plan-remote_access/REQ-41: decision "One view at a time"
test('REQ-41: the hidden terminal keeps its size and its connection, and is right when it shows again', async ({ page }) => {
  const session = await openSession(page);
  const shown = await sizeNow(session, 'aa');
  const before = session.sizes().length;
  await button(header(page), 'Back to the List').tap();
  await expect(list(page)).toBeVisible();
  await expect(terminalPanel(page)).toBeHidden();
  await expect(entry(page)).not.toContainText('Ended');
  session.send('while-away');
  await expect.poll(session.text).toContain('LINE:while-away');
  await page.waitForTimeout(1500);
  expect(session.sizes().slice(before), 'no new size while hidden').toEqual([]);

  await entry(page).getByTitle(project, { exact: true }).tap();
  await expect(terminal(page)).toContainText('LINE:while-away');
  expect(await sizeNow(session, 'bb')).toEqual(shown);
  expect((await terminal(page).textContent())!.split('LINE:while-away'), 'the text is there once').toHaveLength(2);

  await button(header(page), 'Back to the List').tap();
  await expect(terminalPanel(page)).toBeHidden();
  await page.setViewportSize({ width: 430, height: 850 });
  await page.waitForTimeout(1500);
  for (const { columns, rows } of session.sizes().slice(before)) {
    expect(columns, 'never a tiny size while hidden').toBeGreaterThanOrEqual(shown.columns);
    expect(rows).toBeGreaterThanOrEqual(shown.rows);
  }
  await entry(page).getByTitle(project, { exact: true }).tap();
  await expect(terminalPanel(page)).toBeVisible();
  await expect.poll(() => session.sizes().at(-1)?.columns ?? 0).toBeGreaterThan(shown.columns);
  const wider = await sizeNow(session, 'cc');
  expect(wider.rows).toBeGreaterThan(shown.rows);
  await expect(terminal(page)).toContainText('RULER-DONE cc');
  await expectFits(page, 'the terminal at the new width', 430);
});

// Scenario "The keyboard does not hide the text"
test('REQ-42: the typed line stays above the keyboard, and the terminal gets its rows back after', async ({ page }) => {
  const session = await openSession(page);
  await typeLine(page, 'COUNT');
  await expect(terminal(page)).toContainText('COUNT-DONE');
  const full = await sizeNow(session, 'aa');
  await askAndTapTerminal(page, session);
  await setKeyboard(page, KEYBOARD_OPEN);
  await expect.poll(() => session.sizes().at(-1)?.rows ?? full.rows).toBeLessThan(full.rows);
  await page.keyboard.type('my message');
  const typed = terminal(page).locator('> div').filter({ hasText: 'IN:65' }).last();
  await expect(typed).toBeVisible();
  const line = await box(typed);
  const bar = await box(keyBar(page));
  expect(line.y, 'the typed line is inside the terminal panel').toBeGreaterThanOrEqual((await box(terminalPanel(page))).y);
  expect(line.y + line.height).toBeLessThanOrEqual(bar.y + TOLERANCE);
  expect(bar.y + bar.height).toBeLessThanOrEqual(KEYBOARD_OPEN + TOLERANCE);
  expect((await box(header(page))).y).toBeGreaterThanOrEqual(0);
  await expectFits(page, 'keyboard open');

  await setKeyboard(page, null);
  await expect.poll(() => session.sizes().at(-1)).toEqual(full);
});

// SessionView: no text the user types, a composition included, scrolls the terminal out of its panel
test('REQ-42: a long composition with the keyboard open scrolls nothing, and reaches the session once', async ({ page }) => {
  const session = await openSession(page);
  await typeLine(page, 'COUNT');
  await expect(terminal(page)).toContainText('COUNT-DONE');
  await askAndTapTerminal(page, session);
  const { screenY } = await terminalPlaces(page);
  await setKeyboard(page, KEYBOARD_OPEN);
  await expect.poll(() => session.sizes().length).toBeGreaterThan(1);
  const still = async (step: string) => {
    const places = await terminalPlaces(page);
    expect(places, step).toMatchObject({ scrolled: [], page: 0, screenY });
    return places;
  };
  await still('keyboard open');
  await page.keyboard.press('Space');
  await still('after a space');
  await page.keyboard.insertText('ciao ');
  await still('after an inserted text');

  const text = 'una frase lunga scritta tutta di seguito dalla tastiera del telefono ok';
  const cdp = await page.context().newCDPSession(page);
  const compose = (length: number) => cdp.send('Input.imeSetComposition', { text: text.slice(0, length), selectionStart: length, selectionEnd: length });
  for (let length = 1; length <= 40; length++) await compose(length);
  await still('half composition');
  await setKeyboard(page, KEYBOARD_OPEN - 40);
  const resized = await still('a size change during the composition');
  expect(Math.abs(resized.fieldY - resized.cursorY!), 'the hidden field is at the cursor').toBeLessThanOrEqual(TOLERANCE);
  for (let length = 41; length <= text.length; length++) await compose(length);
  await still('whole composition');
  await cdp.send('Input.insertText', { text });
  await still('composition ended');
  await page.keyboard.press('Enter');
  await expect.poll(session.text).toMatch(new RegExp(`LINE: ciao ${text}\\r`));
  await still('sent');
});

/** The rows of the terminal as drawn, top to bottom, the column of the cursor, and the text of a composition that is still open. */
const drawnRows = (page: Page, columns: number) =>
  page.evaluate((count) => {
    const place = (el: Element) => {
      const { top, bottom } = el.getBoundingClientRect();
      return { top, bottom, text: el.textContent!.replaceAll('\u00a0', ' ').trimEnd() };
    };
    const composition = document.querySelector('.composition-view.active');
    const screen = document.querySelector('.xterm-screen')!.getBoundingClientRect();
    const cursor = document.querySelector('.xterm-cursor')?.getBoundingClientRect();
    return {
      rows: [...document.querySelectorAll('.xterm-rows > div')].map(place),
      cursorColumn: cursor && Math.round(((cursor.left - screen.left) / screen.width) * count),
      composition: composition && place(composition),
    };
  }, columns);

// plan-remote_access/REQ-42: a message of several rows, in a CLI that draws its whole input box again at each key
test('REQ-42: a message of many rows typed with the keyboard open shows each row whole, none over another', async ({ page }) => {
  const session = await openSession(page);
  await typeLine(page, 'COUNT');
  await expect(terminal(page)).toContainText('COUNT-DONE');
  await typeLine(page, 'PROMPT');
  await expect(terminal(page)).toContainText('? for shortcuts');
  await askAndTapTerminal(page, session);
  await setKeyboard(page, KEYBOARD_OPEN);
  await expect.poll(() => session.sizes().length).toBeGreaterThan(1);
  const { columns, rows: rowCount } = session.sizes().at(-1)!;
  const border = '─'.repeat(columns);

  const expectBox = async (typed: string) => {
    const texts = typed.match(new RegExp(`.{1,${columns - 3}}`, 'g'))!.map((row, index) => `${index === 0 ? '> ' : '  '}${row}`.trimEnd());
    const inputBox = [border, ...texts, border, '  ? for shortcuts'].slice(-rowCount);
    const cursorColumn = typed.length % (columns - 3) === 0 ? columns - 1 : (typed.length % (columns - 3)) + 2;
    await expect
      .poll(async () => {
        const drawn = await drawnRows(page, columns);
        return { box: drawn.rows.map(({ text }) => text).slice(-inputBox.length), cursorColumn: drawn.cursorColumn };
      }, { message: typed })
      .toEqual({ box: inputBox, cursorColumn });
    const { rows } = await drawnRows(page, columns);
    expect(rows, 'the CLI has the rows of the screen').toHaveLength(rowCount);
    for (const [index, row] of rows.entries()) {
      expect(row.bottom, `row ${index} has a height`).toBeGreaterThan(row.top);
      if (index > 0) expect(row.top, `row ${index} starts under the one before`).toBeGreaterThanOrEqual(rows[index - 1]!.bottom - 0.1);
    }
    expect(rows.at(-1)!.bottom, 'the last row is above the key bar').toBeLessThanOrEqual((await box(keyBar(page))).y + TOLERANCE);
    return texts.length;
  };

  const cdp = await page.context().newCDPSession(page);
  // No digit: it would answer the question.
  const words = [...'abcdefghijkl'].flatMap((letter) => ['scrivo', 'un', 'messaggio', 'lungo', `parola${letter}`]);
  let typed = '';
  let rows = 0;
  for (const [index, word] of words.entries()) {
    if (index % 5 === 4) {
      await cdp.send('Input.insertText', { text: word });
    } else {
      for (let length = 1; length <= word.length; length++) {
        await cdp.send('Input.imeSetComposition', { text: word.slice(0, length), selectionStart: length, selectionEnd: length });
      }
      const { rows: drawn, composition } = await drawnRows(page, columns);
      expect(composition?.text, 'the open composition shows').toBe(word);
      const covered = drawn.filter(({ top, bottom }) => top < composition!.bottom - TOLERANCE && bottom > composition!.top + TOLERANCE);
      expect(covered, 'the composition covers one row').toHaveLength(1);
      await cdp.send('Input.insertText', { text: word });
    }
    await expectBox(typed + word);
    await cdp.send('Input.insertText', { text: ' ' });
    typed += `${word} `;
    rows = await expectBox(typed);
  }
  expect(rows, 'the message has many rows').toBeGreaterThanOrEqual(5);
  expect(session.sizes().at(-1)).toEqual({ columns, rows: rowCount });
  await page.keyboard.press('Enter');
  await expect.poll(session.text).toContain(`LINE:${typed}\r`);
});

// SessionView: after a change of size the hidden field is at the cursor, or at the top with the cursor out of view
test('REQ-42: the hidden field of the terminal follows the cursor when the keyboard opens', async ({ page }) => {
  const session = await openSession(page);
  await typeLine(page, 'COUNT');
  await expect(terminal(page)).toContainText('COUNT-DONE');
  await askAndTapTerminal(page, session);
  const changes = async (count: number) => expect.poll(() => session.sizes().length).toBe(opened + count);
  const opened = session.sizes().length;
  await setKeyboard(page, KEYBOARD_OPEN);
  await changes(1);
  await expect.poll(async () => {
    const { fieldY, cursorY } = await terminalPlaces(page);
    return cursorY === null ? Infinity : Math.abs(fieldY - cursorY);
  }).toBeLessThanOrEqual(TOLERANCE);
  await setKeyboard(page, null);
  await changes(2);

  const area = await box(terminalPanel(page));
  await swipe(page, area.y + 40, area.y + area.height - 40);
  await expect(terminal(page)).not.toContainText('COUNT-DONE');
  await setKeyboard(page, KEYBOARD_OPEN);
  await changes(3);
  await expect.poll(async () => {
    const { fieldY, screenY } = await terminalPlaces(page);
    return Math.abs(fieldY - screenY);
  }).toBeLessThanOrEqual(TOLERANCE);
});

// plan-remote_access/REQ-42: a field of a dialog
test('REQ-42: the field of a dialog stays above the keyboard, with the buttons of the dialog', async ({ page }) => {
  await logIn(page);
  await railButton(page, 'Resume').tap();
  const dialog = page.getByRole('dialog', { name: 'Resume Session' });
  const search = dialog.getByLabel('Search Past Sessions');
  await search.tap();
  await setKeyboard(page, KEYBOARD_OPEN);
  await expectNoZoomFields(page, 'resume dialog');
  for (const target of [search, button(dialog, 'Close (Esc)'), button(dialog, 'Resume')]) {
    const { y, height } = await box(target);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y + height).toBeLessThanOrEqual(KEYBOARD_OPEN + TOLERANCE);
  }
});

// Scenario "The phone sends the keys its keyboard does not have"; plan-unified_ui/REQ-103
test('REQ-43, plan-unified_ui/REQ-103: each touch key reaches Claude Code once, and leaves the on-screen keyboard and the text in the field as they are', async ({ page }) => {
  const session = await openSession(page);
  await expect(keyBar(page).getByRole('button')).toHaveText(KEYS);
  const panel = await box(terminalPanel(page));
  const bar = await box(keyBar(page));
  expect(bar.y).toBeGreaterThanOrEqual(panel.y + panel.height - TOLERANCE);
  expect(bar.y + bar.height).toBeLessThanOrEqual(PHONE.height + TOLERANCE);
  for (const key of KEYS) expect((await box(button(keyBar(page), key))).height, key).toBeGreaterThanOrEqual(44);
  expect(await terminalFocused(page), 'opening a session opens no keyboard').toBe(false);

  const normal = ['\x1b', '\t', '\r', '\x18\x13', '\x1b[A', '\x1b[B', '\x1b[D', '\x1b[C', '\x03'].map(hexOf);
  for (const [index, key] of KEYS.entries()) {
    await tapKey(page, key);
    await expect.poll(session.inputs).toEqual(normal.slice(0, index + 1));
  }
  expect(await terminalFocused(page), 'a closed keyboard stays closed').toBe(false);

  // Ends the line that the arrows left in the simulated CLI.
  session.type('\r');
  await typeLine(page, 'MODE 1');
  await expect(terminal(page)).toContainText('MODE-ON 1');
  await expect(messageField(page)).toHaveValue('');
  await page.keyboard.type('half written');
  const before = session.inputs().length;
  for (const key of KEYS) await tapKey(page, key);
  await expect.poll(() => session.inputs().slice(before).join('')).toBe(['\x1b', '\t', '\r', '\x18\x13', '\x1bOA', '\x1bOB', '\x1bOD', '\x1bOC', '\x03'].map(hexOf).join(''));
  await expect(messageField(page), 'an open keyboard stays open').toBeFocused();
  await expect(messageField(page)).toHaveValue('half written');
});

// plan-remote_access/REQ-43 and plan-unified_ui/REQ-76: scenario "The phone sends the keys its keyboard does not have"
test('REQ-43, REQ-76: "Esc" stops the turn, and the key bar and the message field go when the session ends', async ({ page }) => {
  await openSession(page);
  await typeLine(page, 'WORK');
  await expect(terminal(page)).toContainText('TICK1');
  await expect(header(page)).toContainText('Running');
  await tapKey(page, 'Esc');
  await expect(header(page)).toContainText('Idle');
  await typeLine(page, '/exit');
  await expect(header(page)).toContainText('Ended');
  await expect(keyBar(page)).toHaveCount(0);
  await expect(messageField(page)).toHaveCount(0);
});

const HELD = 'Claude is waiting for an answer. Answer first, then send your message.';

/** An answer key takes no tap right after a new list. */
async function tapAnswer(page: Page, name: string | RegExp): Promise<void> {
  const target = keyBar(page).getByRole('button', { name, exact: true });
  await expect(target).toBeVisible();
  await page.waitForTimeout(ANSWER_KEYS_READY_MS);
  await target.tap();
}

const answersOf = (session: Watched) => [...session.text().matchAll(/ANSWERED:(\w+)/g)].map((match) => match[1]);

// plan-unified_ui/REQ-67, REQ-68, REQ-71, REQ-72, REQ-89, REQ-90: scenarios "the user refuses a permission and tells Claude what to do" and "a message does not answer a permission"
test('plan-unified_ui/REQ-67, REQ-71, REQ-72: a message is held while a permission is open, its "No" key answers it, and the message then reaches Claude', async ({ page }) => {
  const session = await openSession(page);
  await messageField(page).fill('ALLOW 4');
  await tapSend(page);
  const texts = ['1, Yes', '2, Yes, and always allow access to this folder', '3, Yes, and switch to auto mode', '4, No'];
  for (const [index, name] of texts.entries()) await expect(keyBar(page).getByRole('button').nth(index)).toHaveAccessibleName(name);
  await expect(keyBar(page).getByRole('button')).toHaveText(['1', '2', '3', '4', ...KEYS]);
  await expect(button(keyBar(page), texts[0]!)).toBeInViewport({ ratio: 1 });
  for (const target of await keyBar(page).getByRole('button').all()) {
    const { width, height } = await box(target);
    expect(Math.min(width, height), `${await target.textContent()} is a touch target`).toBeGreaterThanOrEqual(44);
  }

  await messageField(page).fill('1 file is missing');
  await tapSend(page);
  await expect(messageProblem(page)).toHaveText(HELD);
  await expect(messageField(page)).toHaveValue('1 file is missing');
  await expectFits(page, 'held message');
  const panel = await box(terminalPanel(page));
  expect(panel.y + panel.height, 'the reason covers no row of the terminal').toBeLessThanOrEqual((await box(messageProblem(page))).y + TOLERANCE);
  expect(answersOf(session)).toEqual([]);
  // plan-unified_ui/REQ-91
  await setKeyboard(page, KEYBOARD_OPEN);
  for (const target of [header(page), button(keyBar(page), texts[0]!), messageProblem(page), messageField(page)]) {
    const { y, height } = await box(target);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y + height).toBeLessThanOrEqual(KEYBOARD_OPEN + TOLERANCE);
  }
  await setKeyboard(page, null);

  await tapAnswer(page, '4, No');
  await expect.poll(() => answersOf(session)).toEqual(['4']);
  await expect(keyBar(page).getByRole('button')).toHaveText(KEYS);
  await expect(messageProblem(page)).toHaveCount(0);
  await expect(messageField(page)).toHaveValue('1 file is missing');
  expect(session.text(), 'nothing goes out by itself').not.toContain('LINE:1 file');
  await tapSend(page);
  await expect(terminal(page)).toContainText('LINE:1 file is missing');
  await expect(messageField(page)).toHaveValue('');
});

// plan-unified_ui/REQ-67, REQ-71: scenario "an answer on the PC frees the field", and two requests in a row
test('plan-unified_ui/REQ-67, REQ-71: the keys follow a second permission at once, and an answer on the PC frees the field', async ({ page }) => {
  const session = await openSession(page);
  session.send('ALLOW 3 2');
  await tapAnswer(page, '1, Yes');
  await expect.poll(() => answersOf(session)).toEqual(['1']);
  await expect(keyBar(page).getByRole('button')).toHaveText(['1', '2', ...KEYS]);
  await messageField(page).fill('go on');
  await tapSend(page);
  await expect(messageProblem(page)).toHaveText(HELD);
  session.type('2');
  await expect(messageProblem(page)).toHaveCount(0);
  await expect(keyBar(page).getByRole('button')).toHaveText(KEYS);
  await tapSend(page);
  await expect(terminal(page)).toContainText('LINE:go on');
  expect(answersOf(session)).toEqual(['1', '2']);
});

// plan-unified_ui/REQ-66, REQ-67, REQ-71: scenario "the user uses the keys and the terminal"
test('plan-unified_ui/REQ-66, REQ-67: a question has no numbered keys, holds a message, and takes "↓" and "Enter"', async ({ page }) => {
  const session = await openSession(page);
  session.send('QUESTION');
  await expect(terminal(page)).toContainText('Which colour do you want?');
  await expect(header(page)).toContainText('Needs Input');
  await expect(keyBar(page).getByRole('button')).toHaveText(KEYS);
  await messageField(page).fill('blue');
  await messageField(page).press('Enter');
  await expect(messageProblem(page)).toHaveText(HELD);
  await tapKey(page, '↓');
  await expect(terminal(page)).toContainText('❯ 2. Blue');
  await tapKey(page, 'Enter');
  await expect.poll(() => answersOf(session)).toEqual(['2']);
  await expect(messageProblem(page)).toHaveCount(0);
  await messageField(page).press('Enter');
  await expect(terminal(page)).toContainText('LINE:blue');
});

// plan-unified_ui/REQ-69, REQ-70, REQ-73: scenarios "the user sends a message" and "the PC cannot be reached"
test('plan-unified_ui/REQ-69, REQ-70, REQ-73: "/help" runs, an empty field sends nothing, and a message that fails stays', async ({ page }) => {
  const session = await openSession(page);
  const requests: string[] = [];
  page.on('request', (request) => request.url().endsWith('/message') && requests.push(request.url()));
  await tapSend(page);
  await messageField(page).fill('   ');
  await tapSend(page);
  await messageField(page).fill('/help');
  await tapSend(page);
  await expect(terminal(page)).toContainText('LINE:/help');
  await expect(messageField(page)).toHaveValue('');
  expect(requests, 'only the message with a text was sent').toHaveLength(1);

  await page.route('**/api/sessions/*/message', (route) => route.abort());
  await messageField(page).fill('one more thing');
  await tapSend(page);
  await expect(messageProblem(page)).toHaveText('Cannot reach the PC. Your message is still here.');
  await expect(messageField(page)).toHaveValue('one more thing');
  await page.unroute('**/api/sessions/*/message');
  await tapSend(page);
  await expect(terminal(page)).toContainText('LINE:one more thing');
  await expect(messageProblem(page)).toHaveCount(0);
  await expect(messageField(page)).toHaveValue('');
  expect(session.text().split('LINE:one more thing')).toHaveLength(2);
});

// plan-unified_ui/REQ-74, REQ-76: scenario "the user turns the phone while writing"
test('plan-unified_ui/REQ-74, REQ-76: a text stays with its session through a rotation, the list and another session', async ({ page }) => {
  const other = path.join(home, 'web-shop');
  await mkdir(other);
  await startOnPc(other);
  const session = await openSession(page);
  session.send('ALLOW 2');
  await expect(keyBar(page).getByRole('button')).toHaveText(['1', '2', ...KEYS]);
  await messageField(page).fill('not sent yet');

  await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
  await expect(list(page)).toBeVisible();
  await expect(keyBar(page)).toHaveCount(0);
  await expect(messageField(page)).toHaveCount(0);
  await page.setViewportSize(PHONE);
  await expect(messageField(page)).toHaveValue('not sent yet');

  await button(header(page), 'Back to the List').tap();
  await open(page, other);
  await expect(messageField(page)).toHaveValue('');
  await messageField(page).fill('for the shop');
  await button(header(page), 'Back to the List').tap();
  await entry(page).getByTitle(project, { exact: true }).tap();
  await expect(messageField(page)).toHaveValue('not sent yet');
});

// plan-unified_ui/REQ-91, REQ-92
test('plan-unified_ui/REQ-91, REQ-92: with the keyboard open the field and the keys stay above it, "Send" keeps it open, and the session gets one new size', async ({ page }) => {
  const session = await openSession(page);
  const full = await sizeNow(session, 'aa');
  const before = session.sizes().length;
  await messageField(page).tap();
  await setKeyboard(page, KEYBOARD_OPEN);
  await expect.poll(() => session.sizes().at(-1)?.rows ?? full.rows).toBeLessThan(full.rows);
  await page.waitForTimeout(700);
  expect(session.sizes().slice(before), 'one new size for the keyboard').toHaveLength(1);
  for (const target of [keyBar(page), messageField(page), button(currentView(page), 'Send')]) {
    const { y, height } = await box(target);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y + height).toBeLessThanOrEqual(KEYBOARD_OPEN + TOLERANCE);
  }
  expect((await box(button(currentView(page), 'Send'))).height).toBeGreaterThanOrEqual(44);
  await page.keyboard.type('from the field');
  await tapSend(page);
  await expect(terminal(page)).toContainText('LINE:from the field');
  await expect(messageField(page)).toBeFocused();
  await setKeyboard(page, null);
  await expect.poll(() => session.sizes().at(-1)).toEqual(full);
});

// plan-unified_ui/REQ-100: scenario "the user taps the terminal and writes a message"
test('plan-unified_ui/REQ-100: with nothing open in Claude Code, a tap on the terminal or the keys of "Focus the main view" write at the end of the field, and the terminal takes no typed or pasted text', async ({ page }) => {
  const session = await openSession(page);
  await messageField(page).fill('one');
  const leaveField = () =>
    messageField(page).evaluate((field: HTMLInputElement) => {
      field.setSelectionRange(0, 0);
      field.blur();
    });
  await leaveField();
  await terminalPanel(page).tap();
  await page.keyboard.type(' two');
  await expect(messageField(page)).toHaveValue('one two');
  await leaveField();
  await page.keyboard.press(clientKey('Alt+KeyC'));
  await page.keyboard.type(' three');
  await expect(messageField(page)).toHaveValue('one two three');

  await currentView(page).locator('.xterm-helper-textarea').evaluate((field) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'pasted');
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  // The key goes out after everything the terminal took before.
  await tapKey(page, 'Tab');
  await expect.poll(session.inputs).toEqual([hexOf('\t')]);
});

// SessionView spec: with the writing in the field, the automatic reports of the terminal still go to the session
test('plan-unified_ui/REQ-100: the terminal still answers Claude Code about its cursor, its colours and its focus', async ({ page }) => {
  const session = await openSession(page);
  const received = () => Buffer.from(session.inputs().join(''), 'hex').toString();
  session.send('REPORTS');
  await expect.poll(received).toMatch(/\x1b\[\d+;\d+R/);
  await expect.poll(received).toMatch(/\x1b\]11;rgb:/);
  // Ends the line that the reports left in the simulated CLI.
  session.type('\r');
  session.send('MODE 1004');
  await expect(terminal(page)).toContainText('MODE-ON 1004');
  await askAndTapTerminal(page, session);
  await expect.poll(received).toMatch(/\x1b\[I$/);
  await page.keyboard.press('Enter');
  await expect(messageField(page)).toBeFocused();
  await expect.poll(received).toMatch(/\x1b\[I\r\x1b\[O$/);
});

// plan-unified_ui/REQ-75, REQ-101, REQ-102: scenarios "the user answers a question with free text" and "a permission request arrives while the user writes"
test('plan-unified_ui/REQ-75, REQ-101, REQ-102: a question leaves the writing in the field, a tap moves it to the terminal, and after the answer it is in the field again', async ({ page }) => {
  const session = await openSession(page);
  await messageField(page).tap();
  await page.keyboard.type('half');
  session.send('QUESTION');
  await expect(header(page)).toContainText('Needs Input');
  await page.keyboard.type(' written');
  await expect(messageField(page)).toHaveValue('half written');
  expect(answersOf(session)).toEqual([]);

  const before = session.inputs().length;
  await terminalPanel(page).tap();
  await page.keyboard.type('blue');
  await expect.poll(() => session.inputs().slice(before).join('')).toBe(hexOf('blue'));
  await tapKey(page, '↓');
  expect(await terminalFocused(page), 'a key keeps the keyboard on the terminal').toBe(true);
  await page.keyboard.press('Enter');
  await expect.poll(() => answersOf(session)).toEqual(['2']);
  await expect(messageField(page)).toBeFocused();
  await page.keyboard.type(' text');
  await expect(messageField(page)).toHaveValue('half written text');
});

// plan-unified_ui/REQ-101, decision "End of a hold": the focus moves only from the terminal
test('plan-unified_ui/REQ-101: the end of a request leaves the focus in the search box', async ({ page }) => {
  const session = await openSession(page);
  session.send('ALLOW 2');
  await expect(keyBar(page).getByRole('button')).toHaveText(['1', '2', ...KEYS]);
  await chooseInSessionMenu(page, 'Search');
  const search = currentView(page).getByRole('textbox', { name: 'Search in terminal' });
  await expect(search).toBeFocused();
  session.type('2');
  await expect(keyBar(page).getByRole('button')).toHaveText(KEYS);
  await page.keyboard.type('ANSWERED');
  await expect(search).toHaveValue('ANSWERED');
  await expect(messageField(page)).toHaveValue('');
});

// plan-unified_ui/REQ-75, REQ-101: scenario "the user searches in a panel of Claude Code"
test('plan-unified_ui/REQ-75, REQ-101: a tap on the terminal types in an open panel, and after "Esc" the writing is in the field again', async ({ page }) => {
  await openSession(page);
  await typeLine(page, 'PANEL');
  await expect(terminal(page)).toContainText('esc to close');
  // The page learns about the panel a moment after it shows.
  await expect(async () => {
    await terminalPanel(page).tap();
    expect(await terminalFocused(page)).toBe(true);
  }).toPass();
  await page.keyboard.type('login');
  await expect(terminal(page)).toContainText('SEARCH:login');
  await tapKey(page, 'Esc');
  await expect(terminal(page)).toContainText('PANEL-CLOSED');
  await expect(messageField(page)).toBeFocused();
  await page.keyboard.type('next');
  await expect(messageField(page)).toHaveValue('next');
});

// plan-unified_ui/REQ-75: scenario "a panel that the phone did not know yet"
test('plan-unified_ui/REQ-75: after a refusal for a panel that the page does not know, a tap on the terminal types in the panel, and the message stays', async ({ page }) => {
  await page.routeWebSocket(/\/api\/sessions\/events$/, (ws) => {
    const events = ws.connectToServer();
    events.onMessage((event) => {
      if (!String(event).includes('"openPanel":true')) ws.send(event);
    });
  });
  const session = await openSession(page);
  session.send('PANEL');
  await expect(terminal(page)).toContainText('esc to close');
  await terminalPanel(page).tap();
  await page.keyboard.type('go on');
  await expect(messageField(page), 'the page does not know the panel').toHaveValue('go on');
  await tapSend(page);
  await expect(messageProblem(page)).toHaveText('Claude Code shows a list or a panel. Answer or close it in the terminal, then send your message.');
  await terminalPanel(page).tap();
  await page.keyboard.type('login');
  await expect(terminal(page)).toContainText('SEARCH:login');
  await expect(messageField(page)).toHaveValue('go on');
  await tapKey(page, 'Esc');
  await expect(messageProblem(page)).toHaveCount(0);
  await expect(messageField(page)).toHaveValue('go on');
});

// plan-unified_ui/REQ-92, decision "Terminal size": a sent message is a use of the phone
test('plan-unified_ui/REQ-92: a sent message gives the session the size of the phone again', async ({ page }) => {
  const session = await openSession(page);
  const phoneSize = await sizeNow(session, 'aa');
  session.resize(150, 45);
  session.send('used on the PC');
  await expect.poll(() => session.sizes().at(-1)).toEqual({ columns: 150, rows: 45 });
  await messageField(page).fill('used on the phone');
  await tapSend(page);
  await expect.poll(() => session.sizes().at(-1)).toEqual(phoneSize);
});

// plan-unified_ui/REQ-87
test('plan-unified_ui/REQ-87: the answer keys, the field and its reason are readable in the three themes', async ({ page }) => {
  const session = await openSession(page);
  session.send('ALLOW 2');
  await expect(keyBar(page).getByRole('button')).toHaveText(['1', '2', ...KEYS]);
  for (const theme of ['light', 'dark', 'dark-blue']) {
    await page.evaluate((value) => localStorage.setItem('ai-client.theme', value), theme);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await entry(page).getByTitle(project, { exact: true }).tap();
    await pageSettled(page);
    expect(await contrastOf(messageField(page), '::placeholder'), `${theme}: placeholder`).toBeGreaterThanOrEqual(4.5);
    await messageField(page).fill('hello');
    await tapSend(page);
    await expect(messageProblem(page)).toHaveText(HELD);
    for (const [name, target] of [['answer key', button(keyBar(page), '1, Yes')], ['key', button(keyBar(page), 'Esc')], ['typed text', messageField(page)], ['reason', messageProblem(page)]] as const) {
      expect(await contrastOf(target), `${theme}: ${name}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

// plan-remote_access/REQ-41: decision "Text typed on iOS"
test('REQ-41: the terminal has no typing aids, and each typed text reaches the session once', async ({ page }) => {
  const session = await openSession(page);
  const input = currentView(page).locator('.xterm-helper-textarea');
  for (const [name, value] of [['autocorrect', 'off'], ['autocapitalize', /^(off|none)$/], ['autocomplete', 'off'], ['spellcheck', 'false']] as const) {
    await expect(input, name).toHaveAttribute(name, value);
  }
  await askAndTapTerminal(page, session);
  await page.keyboard.insertText('ciao');
  await page.keyboard.type(' anna');
  await page.keyboard.insertText('è');
  await page.keyboard.press('Enter');
  await expect.poll(session.text).toMatch(/LINE:ciao annaè\r/);
});

// plan-remote_access/REQ-41: decision "Terminal"
test('REQ-41: a vertical swipe scrolls the terminal text, or gives wheel steps to a Claude Code that reads the mouse', async ({ page }) => {
  const session = await openSession(page);
  await typeLine(page, 'COUNT');
  await expect(terminal(page)).toContainText('COUNT-DONE');
  const area = await box(terminalPanel(page));
  const top = area.y + 40;
  const bottom = area.y + area.height - 40;
  await swipe(page, top, bottom, 2);
  await expect(terminal(page), 'two fingers do not scroll').toContainText('COUNT-DONE');
  await swipe(page, top, bottom);
  await expect(terminal(page)).not.toContainText('COUNT-DONE');
  await expect(terminal(page)).toContainText(/L003\d\d/);
  await swipe(page, bottom, top);
  await expect(terminal(page)).toContainText('COUNT-DONE');

  for (const mode of ['1000', '1006']) session.send(`MODE ${mode}`);
  await expect(terminal(page)).toContainText('MODE-ON 1006');
  const before = session.inputs().length;
  await swipe(page, top, bottom);
  const wheel = () => Buffer.from(session.inputs().slice(before).join(''), 'hex').toString();
  await expect.poll(wheel).toMatch(/^(\x1b\[<64;\d+;\d+M){3,}$/);
  const up = wheel().length;
  await swipe(page, bottom, top);
  await expect.poll(() => wheel().slice(up)).toMatch(/(\x1b\[<65;\d+;\d+M){3,}$/);
});

// plan-remote_access/REQ-41, plan-needs_input_signal/REQ-24, REQ-29, REQ-30: scenario "The notice on the phone"
test('REQ-41: the notice of another session is a readable row above the open one, free of the short message, and hides while the user types', async ({ page }) => {
  const other = path.join(home, 'web-shop');
  await mkdir(other);
  const waiting = watch(await startOnPc(other));
  await openSession(page);
  const shortMessage = page.getByRole('status').filter({ hasText: 'No session needs input' });
  await page.keyboard.press(clientKey('Alt+KeyI'));
  await expect(shortMessage).toBeVisible();
  await pageSettled(page);
  const messageTop = (await box(shortMessage)).y;
  waiting.send('PERM');
  const notice = page.getByRole('status').filter({ hasText: 'needs your input' });
  await expect(notice).toBeVisible();
  await pageSettled(page);
  const row = await box(notice);
  expect(row.y + row.height, 'the notice ends above the short message').toBeLessThanOrEqual(messageTop);
  await expectFits(page, 'notice on screen');
  expect(row.y + row.height).toBeLessThanOrEqual((await box(header(page))).y + TOLERANCE);
  expect((await box(button(notice, 'Reply'))).height, 'the button is a touch target').toBeGreaterThanOrEqual(44);
  for (const theme of ['light', 'dark', 'dark-blue']) {
    for (const look of ['vexel', 'windows11']) {
      await page.evaluate((choice) => {
        document.documentElement.setAttribute('data-theme', choice.theme);
        document.documentElement.setAttribute('data-look', choice.look);
      }, { theme, look });
      for (const text of ['web-shop', 'Permission for Bash']) expect(await contrastOf(notice.getByText(text)), `"${text}" in ${theme}, ${look}`).toBeGreaterThanOrEqual(READABLE);
    }
  }
  await button(header(page), 'Back to the List').tap();
  await pageSettled(page);
  const listRow = await box(notice);
  expect(listRow.y + listRow.height, 'the notice is above the bottom bar').toBeLessThanOrEqual((await box(rail(page))).y);
  await open(page);
  await tapKey(page, '↑');
  await setKeyboard(page, KEYBOARD_OPEN);
  await expect(notice).toBeHidden();
  await setKeyboard(page, null);
  await button(notice, 'Reply').tap();
  await expect(header(page).getByRole('heading', { name: 'web-shop' })).toBeVisible();
});

// Scenario "The other screens open on the phone"
test('REQ-44: "Projects", "Resume" and "Settings" open, scroll and close on the phone', async ({ page }) => {
  await startOnPc();
  await logIn(page);
  await railButton(page, 'Projects').tap();
  await expect(list(page).locator('.project-row').filter({ hasText: project })).toBeVisible();
  await expectFits(page, 'projects');
  await expectNoZoomFields(page, 'projects');

  await railButton(page, 'Resume').tap();
  const resume = page.getByRole('dialog', { name: 'Resume Session' });
  const last = resume.getByRole('radio').last();
  await expect(last).toBeAttached();
  await expectFits(page, 'resume');
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await expect(button(resume, 'Resume')).toBeInViewport({ ratio: 1 });
  expect((await box(button(resume, 'Close (Esc)'))).height).toBeGreaterThanOrEqual(44);
  await button(resume, 'Close (Esc)').tap();
  await expect(resume).toHaveCount(0);

  await railButton(page, 'Settings').tap();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  const menu = settings.getByRole('tablist', { name: 'Settings sections' });
  await expect(menu).toHaveAttribute('aria-orientation', 'horizontal');
  const tabs = menu.getByRole('tab');
  await expect(tabs.last()).toHaveAccessibleName('Updates');
  const names = await tabs.allTextContents();
  for (const name of names) {
    await menu.getByRole('tab', { name, exact: true }).tap();
    const panel = settings.getByRole('tabpanel');
    await expect(panel).toBeVisible();
    await expectFits(page, `settings, ${name}`);
    const row = await box(menu);
    expect(row.y + row.height, `${name}: the menu is above the panel`).toBeLessThanOrEqual((await box(panel)).y + TOLERANCE);
  }
  const tops = await tabs.evaluateAll((all) => all.map((tab) => Math.round(tab.getBoundingClientRect().top)));
  expect(new Set(tops).size, 'one row').toBe(1);
  await tabs.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused();
  await button(settings, 'Close (Esc)').tap();
  await expect(settings).toHaveCount(0);
});

// plan-remote_access/REQ-44: a new session from the phone
test('REQ-44: a session starts from "Projects" and takes the page', async ({ page }) => {
  await startOnPc();
  await logIn(page);
  await railButton(page, 'Projects').tap();
  await list(page).locator('.project-row').filter({ hasText: project }).tap();
  const dialog = page.getByRole('dialog', { name: 'New session' });
  await expectFits(page, 'new session');
  await expectNoZoomFields(page, 'new session');
  await button(dialog, 'Start Session').tap();
  await expect(terminal(page)).toContainText('READY');
  await expect(rail(page)).toBeHidden();
});

// Scenario "The other screens open on the phone"
test('REQ-44, plan-unified_ui/REQ-59, REQ-88: "Git changes" and "Subagents" open a sheet that keeps the focus, closes in three ways and gives the terminal no new size', async ({ page }) => {
  git('init', '-q', '-b', 'main');
  await writeFile(path.join(project, 'notes.txt'), 'one\n');
  const session = await openSession(page);
  const size = await sizeNow(session, 'aa');
  const before = session.sizes().length;
  for (const name of ['Git Explorer', 'Subagents'] as const) {
    const panel = sheet(page, name);
    const opener = moreActions(page);
    const open = async () => {
      await opener.tap();
      await button(sessionMenu(page), name === 'Subagents' ? name : 'Git changes').tap();
      await expect(panel).toBeVisible();
      await pageSettled(page);
    };
    for (const [way, close] of [
      ['X', () => button(panel, `Close ${name}`).tap()],
      ['Esc', () => page.keyboard.press('Escape')],
      ['a tap on the dark layer', () => page.touchscreen.tap(PHONE.width / 2, 20)],
    ] as const) {
      await open();
      const cover = await box(panel);
      expect(cover.width, `${name} takes the width`).toBeCloseTo(PHONE.width, 0);
      expect(cover.y + cover.height, `${name} reaches the bottom`).toBeCloseTo(PHONE.height, 0);
      if (way === 'X') {
        for (const key of [...Array<string>(12).fill('Tab'), ...Array<string>(12).fill('Shift+Tab')]) {
          await page.keyboard.press(key);
          expect(await panel.evaluate((el) => el.contains(document.activeElement)), `${name}: ${key} stays in the sheet`).toBe(true);
        }
      }
      await close();
      await expect(panel, `${name} closes with ${way}`).toHaveCount(0);
      await expect(opener, `${name}, closed with ${way}: the focus goes back to its button`).toBeFocused();
    }
  }
  await page.waitForTimeout(700);
  expect(session.sizes().slice(before), 'no new size').toEqual([]);
  expect(await sizeNow(session, 'bb')).toEqual(size);
});

/** Each button, tab and file of the sheet that shows is at least 44 px high. */
async function expectTouchTargets(target: Locator, step: string): Promise<void> {
  const low = await target.evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>('button, [role="tab"], [role="option"]')]
      .filter((each) => each.checkVisibility({ visibilityProperty: true }) && each.getBoundingClientRect().height < 43.5)
      .map((each) => `${each.getAttribute('aria-label') ?? each.textContent}: ${each.getBoundingClientRect().height}`),
  );
  expect.soft(low, step).toEqual([]);
}

// plan-unified_ui/REQ-61, REQ-89, REQ-90, on the narrowest phone
test('plan-unified_ui/REQ-89, REQ-90: each step of the Git sheet has touch targets and no sideways scroll at 320 px', async ({ page }) => {
  await page.setViewportSize({ ...PHONE, width: 320 });
  const file = 'a-file-with-quite-a-long-name-for-a-phone.ts';
  for (const name of ['api', 'web']) {
    const inRepository = (...args: string[]) => git('-C', name, ...args);
    await mkdir(path.join(project, name));
    inRepository('init', '-q', '-b', 'a-branch-with-quite-a-long-name');
    await writeFile(path.join(project, name, file), 'one\n');
    inRepository('add', '.');
    inRepository('commit', '-q', '-m', `${name}: a commit with a message that is longer than the width of the phone`);
    await writeFile(path.join(project, name, file), `const text = '${'long '.repeat(40)}';\n`);
  }
  await openSession(page);
  await button(header(page), 'More actions').tap();
  await button(sessionMenu(page), 'Git changes').tap();
  const panel = sheet(page, 'Git Explorer');
  const check = async (step: string) => {
    await expectFits(page, step, 320);
    await expectTouchTargets(panel, step);
  };
  await expect(panel.getByRole('option')).toHaveCount(2);
  await check('changes of two repositories');
  await panel.getByRole('option').first().tap();
  await expect(panel).toContainText('+const text');
  await check('diff');
  await panel.getByRole('tab', { name: 'History' }).tap();
  const commits = panel.locator('[aria-label="Commits"]').getByRole('button');
  await expect(commits).toHaveCount(2);
  await check('history');
  await commits.first().tap();
  await expect(panel.getByRole('option')).toHaveCount(1);
  await check('commit');
  await panel.getByRole('option').tap();
  await expect(panel).toContainText('+one');
  await check('diff of the commit');
});

// plan-unified_ui/REQ-97, "What must stay": the scroll by swipe
test('plan-unified_ui/REQ-97: a swipe scrolls a long diff and a long history in the Git sheet', async ({ page }) => {
  git('init', '-q', '-b', 'main');
  for (let n = 1; n <= 30; n++) git('commit', '-q', '--allow-empty', '-m', `Commit ${n}`);
  await writeFile(path.join(project, 'long.txt'), Array.from({ length: 200 }, (_, index) => `row ${index}\n`).join(''));
  await openSession(page);
  await chooseInSessionMenu(page, 'Git changes');
  const panel = sheet(page, 'Git Explorer');
  const scrolled = () => panel.evaluate((el) => [...el.querySelectorAll('*')].reduce((total, each) => total + each.scrollTop, 0));
  const expectScrolls = async (step: string) => {
    await pageSettled(page);
    const before = await scrolled();
    const { y, height } = await box(panel);
    await swipe(page, y + height - 60, y + height / 2);
    await expect.poll(scrolled, { message: step }).toBeGreaterThan(before + 50);
  };
  await panel.getByRole('option').first().tap();
  await expect(panel).toContainText('row 5');
  await expectScrolls('diff');
  await panel.getByRole('tab', { name: 'History' }).tap();
  await expect(panel.locator('[aria-label="Commits"]').getByRole('button').first()).toBeVisible();
  await expectScrolls('history');
});

/** Two running subagents of the session, in the files that Claude Code writes. */
async function runTwoSubagents(id: string) {
  const claudeSession = 'claude-session-1';
  const folder = path.join(home, 'claude', 'projects', project.replace(/[^A-Za-z0-9]/g, '-'));
  const agents = path.join(folder, claudeSession, 'subagents');
  await mkdir(agents, { recursive: true });
  const at = (ago: number) => new Date(Date.now() - ago).toISOString();
  const jsonl = (...lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('');
  const user = (content: string, ago: number, isSidechain: boolean) => ({ type: 'user', isSidechain, timestamp: at(ago), origin: { kind: 'human' }, message: { role: 'user', content } });
  const claude = (content: object[], ago: number, isSidechain: boolean) => ({ type: 'assistant', isSidechain, timestamp: at(ago), message: { role: 'assistant', content } });
  const kinds = ['sdd-developer', 'sdd-tester'];
  const call = (type: string) => ({ type: 'tool_use', id: `call-${type}`, name: 'Agent', input: { description: `Task of ${type}`, prompt: 'Work', subagent_type: type } });
  expect((await send(`/api/sessions/${id}/hook-events`, 'POST', { hook_event_name: 'UserPromptSubmit', prompt: 'Go', session_id: claudeSession })).status).toBe(204);
  await writeFile(path.join(folder, `${claudeSession}.jsonl`), jsonl(user('Go', 60_000, false), claude(kinds.map(call), 50_000, false)));
  const meta = (type: string, finished: boolean) =>
    writeFile(path.join(agents, `agent-${type}.meta.json`), JSON.stringify({ agentType: type, description: `Task of ${type}`, toolUseId: `call-${type}`, ...(finished && { finished }) }));
  for (const type of kinds) {
    await writeFile(path.join(agents, `agent-${type}.jsonl`), jsonl(user(`Task of ${type}`, 40_000, true), claude([{ type: 'text', text: `Work of ${type}` }], 30_000, true)));
    await meta(type, false);
  }
  return {
    endAll: async () => {
      for (const type of kinds) {
        await appendFile(path.join(agents, `agent-${type}.jsonl`), jsonl(claude([{ type: 'text', text: 'Done' }], 0, true)));
        await meta(type, true);
      }
    },
  };
}

// plan-unified_ui/REQ-59, REQ-63, REQ-64, REQ-65 — scenario "The user follows a subagent from the phone"; SidePanel spec: a turned phone keeps the content
test('plan-unified_ui/REQ-63, REQ-64, REQ-65: "Subagents" in the menu lists the subagents, a tap on one shows its conversation, a turned phone keeps it, and the list stays open when the last one ends', async ({ page }) => {
  const id = await startOnPc();
  const subagents = await runTwoSubagents(id);
  const sockets: { path: string; isClosed: () => boolean }[] = [];
  page.on('websocket', (socket) => sockets.push({ path: new URL(socket.url()).pathname, isClosed: () => socket.isClosed() }));
  const turnSockets = () => sockets.filter((socket) => socket.path.endsWith('/turn'));
  await logIn(page);
  await open(page);
  await openSessionMenu(page);
  await expect(button(sessionMenu(page), 'Subagents'), 'no number').toHaveText('Subagents');
  expect(turnSockets(), 'the entry alone reads no subagent').toEqual([]);

  await button(sessionMenu(page), 'Subagents').tap();
  const panel = sheet(page, 'Subagents');
  await expect(panel.getByRole('article')).toHaveCount(2);
  await expectFits(page, 'subagents');
  await expectTouchTargets(panel, 'subagents');
  await panel.getByRole('button', { name: 'Open Conversation: sdd-tester', exact: true }).tap();
  const conversation = currentView(page).getByRole('region', { name: 'Subagent Conversation', exact: true });
  await expect(conversation).toContainText('Work of sdd-tester');
  await expectFits(page, 'subagent conversation');
  await expectTouchTargets(panel, 'subagent conversation');

  await page.setViewportSize({ width: PHONE.height, height: PHONE.width });
  await expect(panel).toHaveCount(0);
  await expect(currentView(page).getByRole('region', { name: 'Subagents', exact: true })).toBeVisible();
  await expect(conversation).toContainText('Work of sdd-tester');
  await page.setViewportSize(PHONE);
  await expect(panel).toBeVisible();
  await expect(conversation).toContainText('Work of sdd-tester');
  expect(turnSockets(), 'the turns of the phone open no other connection').toHaveLength(1);
  expect(sockets.filter((socket) => /\/subagents\/[^/]+\/conversation$/.test(socket.path))).toHaveLength(1);

  await button(conversation, 'Back').focus();
  await page.keyboard.press('Escape');
  await expect(conversation, 'Esc closes the conversation, not the sheet').toHaveCount(0);
  await expect(panel.getByRole('article')).toHaveCount(2);
  await subagents.endAll();
  await expect(panel).toContainText('No subagents running.');
  await expect(panel.getByRole('article')).toHaveCount(0);
  await button(panel, 'Close Subagents').tap();
  await expect(panel).toHaveCount(0);
  await expect(moreActions(page)).toBeFocused();
  await expect.poll(() => turnSockets().every((socket) => socket.isClosed()), 'a closed sheet reads nothing').toBe(true);
});

// plan-unified_ui/REQ-93, SidePanel spec
test('plan-unified_ui/REQ-93: the sheet rises with an effect, and with reduced motion it appears and goes at once', async ({ page }) => {
  await openSession(page);
  await page.evaluate(() => {
    for (const phase of ['enter', 'exit']) document.documentElement.style.setProperty(`--motion-duration-${phase}`, '1500ms');
  });
  const sheets = currentView(page).locator('section[aria-label="Subagents"]');
  const moves = () => sheets.evaluate((el) => el.getAnimations().some((animation) => animation.playState === 'running'));
  await chooseInSessionMenu(page, 'Subagents');
  expect(await moves()).toBe(true);
  await pageSettled(page);
  await page.keyboard.press('Escape');
  await expect(sheets).toHaveAttribute('aria-hidden', 'true');
  await expect(sheets).toHaveCount(0);

  await page.evaluate(() => {
    for (const phase of ['enter', 'exit']) document.documentElement.style.removeProperty(`--motion-duration-${phase}`);
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await chooseInSessionMenu(page, 'Subagents');
  expect(await moves()).toBe(false);
  await page.keyboard.press('Escape');
  expect(await sheets.count()).toBe(0);
});

// plan-remote_access/REQ-44: decision "Other screens", an external session
test('REQ-44: an external session fits the phone, with "Back to the List" and "Resume Here" in reach and no key bar', async ({ page }) => {
  const external = { id: 'external-1', folder: project, label: 'main', state: 'ended', lastActivity: new Date().toISOString(), external: true };
  await page.route(
    (url) => url.pathname === '/api/sessions',
    (route) => (route.request().method() === 'GET' ? route.fulfill({ json: [external] }) : route.fallback()),
  );
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(/\/api\/external-sessions\/[^/]+\/conversation$/, (ws) => {
    socket = ws;
  });
  await logIn(page);
  await entry(page).getByTitle(project, { exact: true }).tap();
  await expect.poll(() => socket !== undefined).toBe(true);
  socket!.send(JSON.stringify({ type: 'items', items: [{ kind: 'user', text: `see ${'x'.repeat(200)}` }, { kind: 'assistant', text: 'Hello from Claude' }] }));
  await expect(currentView(page)).toContainText('Hello from Claude');
  await expectFits(page, 'conversation');
  await expect(button(page, 'Resume Here')).toBeInViewport({ ratio: 1 });
  await expect(keyBar(page)).toHaveCount(0);
  await expect(messageField(page)).toHaveCount(0);
  // plan-unified_ui/REQ-54, REQ-48, REQ-49
  await expect(currentView(page)).toContainText('Read-only');
  await expect(currentView(page)).toContainText('Open in Another Terminal');
  // plan-unified_ui/REQ-63
  await chooseInSessionMenu(page, 'Subagents');
  await expect(sheet(page, 'Subagents')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet(page, 'Subagents')).toHaveCount(0);
  await expect(moreActions(page)).toBeFocused();
  await button(header(page), 'More actions').tap();
  await expect(button(sessionMenu(page), 'Rename session')).toBeVisible();
  for (const name of ['Terminate session', 'Interrupt', 'Search', 'Reload']) await expect(button(sessionMenu(page), name), name).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(sessionMenu(page)).toHaveCount(0);
  await button(header(page), 'Back to the List').tap();
  await expect(list(page)).toBeVisible();
  await expect(rail(page)).toBeVisible();
});

const PC_LAYOUTS = [
  { name: 'a 600 px wide window with a mouse', use: { viewport: { width: 600, height: 800 }, hasTouch: false, isMobile: false } },
  { name: 'a phone in landscape', use: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } },
];

for (const { name, use } of PC_LAYOUTS) {
  test.describe(name, () => {
    test.use(use);

    // Scenario "The PC looks the same"
    test('REQ-45: has the layout of the PC, with no key bar and no bottom bar', async ({ page }) => {
      await startOnPc();
      await page.goto(local);
      await entry(page).getByTitle(project, { exact: true }).click();
      await expect(terminal(page)).toContainText('READY');
      await pageSettled(page);
      // The first line of the output is still in the scrollback of a short terminal.
      await terminalPanel(page).hover();
      await page.mouse.wheel(0, -2000);
      await expect(terminal(page)).toContainText('CWD:');
      await expect(keyBar(page)).toHaveCount(0);
      await expect(messageField(page)).toHaveCount(0);
      await expect(button(page, 'Back to the List')).toHaveCount(0);
      await expect(list(page)).toBeVisible();
      const bar = await box(rail(page));
      expect((await box(list(page))).x).toBeGreaterThanOrEqual(bar.x + bar.width - TOLERANCE);
      await expect(page.getByRole('separator')).toHaveCount(1);
      const marks = await page.evaluate(() => {
        const root = document.documentElement;
        return {
          view: document.querySelector('[data-phone-view]') !== null,
          keyboard: root.hasAttribute('data-keyboard'),
          height: root.style.getPropertyValue('--visible-height'),
          coversEdges: document.querySelector<HTMLMetaElement>('meta[name="viewport"]')!.content.includes('viewport-fit'),
          statusBarColor: matchMedia(document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.media).matches,
        };
      });
      expect(marks).toEqual({ view: false, keyboard: false, height: '', coversEdges: false, statusBarColor: use.hasTouch });
    });
  });
}
