// e2e of plan-remote_access, batch remote-use: the sessions driven from the phone, and the live connections after a dead network.
// Each test starts its own server, with its own data folder and its remote port on 127.0.0.1 only.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';
import { currentView } from './motion';
import { chooseInSessionMenu } from './session-menu';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const fakeClaude = fileURLToPath(new URL('../test-support/fake-claude.mjs', import.meta.url));
const PASSWORD = 'correct horse battery';
// In landscape a phone has the PC interface (plan-unified_ui/REQ-17): the list and the session show together.
const PHONE = { width: 844, height: 390 };
const LOST = 'Connection to the session lost.';
const RECOVERY = { timeout: 30_000 };

let home: string;
let project: string;
let port: number;
let localPort: number;
let local: string;
let remote: string;
let server: ChildProcess | undefined;
const watchers: WebSocket[] = [];

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder = project) => list(page).locator('.session-entry').filter({ has: page.getByTitle(folder, { exact: true }) });
const railButton = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name, exact: true });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port: free } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return free;
}

const send = (route: string, method: string, body: unknown) =>
  fetch(`${local}${route}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function startOnPc(folder: string): Promise<string> {
  const answer = await send('/api/sessions', 'POST', { path: folder });
  expect(answer.status).toBe(201);
  return ((await answer.json()) as { id: string }).id;
}

async function logIn(phone: Page): Promise<void> {
  await phone.setViewportSize(PHONE);
  await phone.goto(remote);
  await phone.getByLabel('Username', { exact: true }).fill('anna');
  await phone.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await button(phone, 'Log In').click();
  await expect(list(phone)).toBeVisible();
}

async function open(page: Page, text = 'READY'): Promise<void> {
  await entry(page).getByTitle(project, { exact: true }).click();
  await expect(terminal(page)).toContainText(text);
}

async function typeLine(page: Page, text: string): Promise<void> {
  await page.locator('.xterm-helper-textarea').focus();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

/** The raw output of a session, read by a client that sends no size. */
function watch(id: string): { text: () => string; send: (line: string) => void } {
  const socket = new WebSocket(`${local.replace('http', 'ws')}/api/sessions/${id}/attach`);
  watchers.push(socket);
  let text = '';
  socket.addEventListener('message', (event) => (text += String(event.data)));
  return { text: () => text, send: (line) => socket.send(JSON.stringify({ type: 'input', data: `${line}\r` })) };
}

/** The network of a page: `silent` keeps its WebSockets open and drops every message, `down` closes them and refuses the new ones. */
async function controlNetwork(page: Page) {
  const network = { opened: [] as string[], silence: () => undefined as void, down: false, cut: async () => {} };
  const open: { silent: boolean; close: () => Promise<void> }[] = [];
  await page.routeWebSocket(/.*/, (ws) => {
    network.opened.push(new URL(ws.url()).pathname);
    if (network.down) return void ws.close({ code: 1011 });
    const backend = ws.connectToServer();
    const connection = { silent: false, close: () => ws.close({ code: 1011 }) };
    open.push(connection);
    ws.onMessage((message) => {
      if (!connection.silent) backend.send(message);
    });
    backend.onMessage((message) => {
      if (!connection.silent) ws.send(message);
    });
  });
  network.silence = () => {
    for (const connection of open) connection.silent = true;
  };
  network.cut = async () => {
    network.down = true;
    for (const connection of open.splice(0)) await connection.close();
  };
  return network;
}

/** The page as after a locked screen: hidden for more than 5 seconds, then visible. */
async function lockAndUnlock(page: Page): Promise<void> {
  const show = (state: string) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value === 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await show('hidden');
  await page.waitForTimeout(5500);
  await show('visible');
}

const mark = (page: Page) => page.evaluate(() => void ((window as unknown as { sameLoad?: boolean }).sameLoad = true));
const isSameLoad = (page: Page) => page.evaluate(() => (window as unknown as { sameLoad?: boolean }).sameLoad === true);

// The certificate has its own tests: here the browser accepts it as a phone that trusts it.
test.use({ ignoreHTTPSErrors: true });

test.beforeEach(async () => {
  home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-remote-use-')));
  project = path.join(home, 'shop-api');
  await mkdir(project);
  const history = path.join(home, 'claude', 'projects', 'shop-api');
  await mkdir(history, { recursive: true });
  const common = { cwd: project, sessionId: 'past-one', isSidechain: false };
  const lines = [
    { ...common, type: 'user', message: { role: 'user', content: 'An old message' } },
    { ...common, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] } },
  ];
  await writeFile(path.join(history, 'past-one.jsonl'), lines.map((line) => `${JSON.stringify(line)}\n`).join(''));
  localPort = await freePort();
  port = await freePort();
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

// Scenario "The user drives a session from the iPhone"
test('REQ-34, REQ-35: a message, a permission answer and an interrupt from the phone show live on the phone and on the PC', async ({ page: pc, context }) => {
  await startOnPc(project);
  await pc.goto(local);
  await open(pc);
  const phone = await context.newPage();
  await logIn(phone);
  await open(phone);
  await typeLine(phone, 'hello');
  for (const page of [phone, pc]) await expect(terminal(page)).toContainText('LINE:hello');

  await typeLine(phone, 'PERM');
  for (const page of [phone, pc]) await expect(entry(page)).toContainText('Needs Input');
  await phone.keyboard.press('y');
  for (const page of [phone, pc]) {
    await expect(terminal(page)).toContainText('ANSWER:y');
    await expect(entry(page)).toContainText('Idle');
  }

  await typeLine(phone, 'WORK');
  for (const page of [phone, pc]) {
    await expect(terminal(page)).toContainText('TICK1');
    await expect(entry(page)).toContainText('Running');
  }
  await button(phone, 'Interrupt').click();
  for (const page of [phone, pc]) await expect(entry(page)).toContainText('Idle');
});

// Scenario "The user starts, stops and resumes a session from the iPhone"
test('REQ-34, REQ-35: the phone starts, stops and resumes a session, and each step shows in both lists', async ({ page: pc, context }) => {
  await pc.goto(local);
  const phone = await context.newPage();
  await logIn(phone);
  await railButton(phone, 'Projects').click();
  await list(phone).locator('.project-row').filter({ has: phone.getByText(project, { exact: true }) }).click();
  await phone.getByRole('dialog', { name: 'New session' }).getByRole('button', { name: 'Start Session', exact: true }).click();
  await expect(terminal(phone)).toContainText('READY');
  await railButton(phone, 'Sessions').click();
  for (const page of [phone, pc]) await expect(entry(page)).toContainText('Idle');

  await chooseInSessionMenu(phone, 'Terminate session');
  for (const page of [phone, pc]) await expect(entry(page)).toContainText('Ended');

  await railButton(phone, 'Resume').click();
  const dialog = phone.getByRole('dialog', { name: 'Resume Session' });
  await dialog.getByRole('region', { name: project }).getByRole('radio', { name: 'An old message', exact: true }).click();
  await dialog.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(terminal(phone)).toContainText('"--resume","past-one"');
  for (const page of [phone, pc]) await expect(entry(page).filter({ hasText: 'An old message' }).filter({ hasText: 'Idle' })).toHaveCount(1);
});

for (const [cause, wake] of [
  ['an unlocked screen', lockAndUnlock],
  [
    'the return of the network',
    async (page: Page) => {
      await page.context().setOffline(true);
      await page.context().setOffline(false);
    },
  ],
] as const) {
  // Scenario "The iPhone reconnects after it was locked"
  test(`REQ-36: silent connections are replaced after ${cause}, with no reload and no login`, async ({ page: phone }) => {
    const id = await startOnPc(project);
    const session = watch(id);
    const network = await controlNetwork(phone);
    await logIn(phone);
    await open(phone);
    await mark(phone);

    network.silence();
    const other = path.join(home, 'web-shop');
    await mkdir(other);
    await startOnPc(other);
    session.send('while-away');
    await expect.poll(session.text).toContain('LINE:while-away');
    await phone.waitForTimeout(3000);
    await expect(terminal(phone)).not.toContainText('while-away');
    await expect(entry(phone, other)).toHaveCount(0);

    await wake(phone);
    await expect(terminal(phone)).toContainText('LINE:while-away', RECOVERY);
    await expect(entry(phone, other)).toHaveCount(1, RECOVERY);
    const text = (await terminal(phone).textContent()) ?? '';
    expect(text.split('READY'), 'the snapshot replaces the content').toHaveLength(2);
    expect(text).not.toContain('[Session disconnected]');
    await expect(phone.getByText(LOST)).toHaveCount(0);
    await typeLine(phone, 'back');
    await expect(terminal(phone)).toContainText('LINE:back');
    expect(await isSameLoad(phone)).toBe(true);
    await expect(phone).toHaveURL(`${remote}/`);
  });
}

// plan-remote_access/REQ-36: the connection is cut and then returns
test('REQ-36: after a cut connection the phone shows the current list and session by itself', async ({ page: phone }) => {
  const id = await startOnPc(project);
  const session = watch(id);
  const network = await controlNetwork(phone);
  await logIn(phone);
  await open(phone);
  await mark(phone);
  await network.cut();
  await expect(phone.getByText(LOST)).toBeVisible();
  session.send('while-away');
  await expect.poll(session.text).toContain('LINE:while-away');
  network.down = false;
  await expect(terminal(phone)).toContainText('LINE:while-away', RECOVERY);
  await expect(phone.getByText(LOST)).toHaveCount(0);
  await typeLine(phone, 'HOOK UserPromptSubmit');
  await expect(entry(phone)).toContainText('Running', RECOVERY);
  expect(await isSameLoad(phone)).toBe(true);
});

// Decision "Remote client only"
test('REQ-36: the local client opens no new connection after the same events', async ({ page: pc }) => {
  await startOnPc(project);
  const network = await controlNetwork(pc);
  await pc.goto(local);
  await open(pc);
  const before = network.opened.length;
  await lockAndUnlock(pc);
  await pc.evaluate(() => {
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  await pc.waitForTimeout(1000);
  expect(network.opened.slice(before)).toEqual([]);
});

// Decision "Terminal size"
test('REQ-34: the terminal has the size of the client used last, and the PC gets its width back when the phone leaves', async ({ page: pc, context }) => {
  const id = await startOnPc(project);
  const session = watch(id);
  const columns = async (tag: string) => {
    await expect.poll(session.text).toMatch(new RegExp(`RULER-DONE ${tag} \\d+x\\d+`));
    return Number(session.text().match(new RegExp(`RULER-DONE ${tag} (\\d+)x`))![1]);
  };
  await pc.goto(local);
  await open(pc);
  await typeLine(pc, 'RULER aa');
  const wide = await columns('aa');
  const phone = await context.newPage();
  await logIn(phone);
  await open(phone, 'RULER-DONE');
  await typeLine(phone, 'RULER bb');
  const narrow = await columns('bb');
  expect(narrow).toBeLessThan(wide);
  await typeLine(pc, 'RULER cc');
  expect(await columns('cc')).toBe(wide);
  await typeLine(phone, 'RULER dd');
  expect(await columns('dd')).toBe(narrow);
  const sizes = () => [...session.text().matchAll(/WINCH:(\d+)x/g)].map((match) => Number(match[1]));
  const before = sizes().length;
  await phone.close();
  await expect.poll(() => sizes().slice(before)).toEqual([wide]);
});
