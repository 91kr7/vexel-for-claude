// e2e of plan-remote_access, batch disconnection: what the phone and the PC show when the remote clients are disconnected.
// Each test starts its own server, with its own data folder and its remote port on 127.0.0.1 only.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';
import { settingsButton, settingsPopup } from './settings';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const fakeClaude = fileURLToPath(new URL('../test-support/fake-claude.mjs', import.meta.url));
const PASSWORD = 'correct horse battery';
const NEW_PASSWORD = 'another long password';
const PHONE = { width: 390, height: 844 };

let home: string;
let project: string;
let port: number;
let localPort: number;
let local: string;
let remote: string;
let server: ChildProcess | undefined;

const panel = (page: Page) => settingsPopup(page).getByRole('tabpanel', { name: 'Remote access' });
const accessSwitch = (page: Page) => panel(page).getByRole('switch', { name: 'Allow remote access' });
const status = (page: Page) => panel(page).getByRole('status');
const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const session = (page: Page) => list(page).getByTitle(project, { exact: true });
const terminal = (page: Page) => page.locator('.xterm-rows');
const logInButton = (page: Page) => page.getByRole('button', { name: 'Log In', exact: true });

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port: free } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return free;
}

async function startServer(): Promise<void> {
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
}

async function stopServer(): Promise<void> {
  const child = server;
  server = undefined;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
  await exited;
  clearTimeout(timer);
}

async function put(change: unknown): Promise<string> {
  const answer = await fetch(`${local}/api/remote-access/settings`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(change) });
  return ((await answer.json()) as { status: string }).status;
}

async function fillLogin(phone: Page, password: string): Promise<void> {
  await phone.getByLabel('Username', { exact: true }).fill('anna');
  await phone.getByLabel('Password', { exact: true }).fill(password);
  await logInButton(phone).click();
}

async function expectLoginPage(phone: Page): Promise<void> {
  await expect(phone).toHaveURL(`${remote}/login`);
  await expect(logInButton(phone)).toBeVisible();
  await expect(phone.locator('body')).not.toContainText('secret-project');
}

/** The phone with the session open, and the session at work. */
async function openWorkingSession(phone: Page): Promise<void> {
  await phone.setViewportSize(PHONE);
  await phone.goto(remote);
  await fillLogin(phone, PASSWORD);
  await session(phone).click();
  await expect(terminal(phone)).toContainText('READY');
  await phone.keyboard.type('WORK');
  await phone.keyboard.press('Enter');
  await expect(terminal(phone)).toContainText('TICK1');
}

async function openRemoteAccess(pc: Page): Promise<void> {
  await pc.goto(local);
  await settingsButton(pc).click();
  await settingsPopup(pc).getByRole('tab', { name: 'Remote access', exact: true }).click();
  await expect(panel(pc).getByLabel(/^Password/)).toBeEnabled();
}

const lastTick = async (page: Page) => Math.max(0, ...[...((await terminal(page).textContent()) ?? '').matchAll(/TICK(\d+)/g)].map((match) => Number(match[1])));

async function expectSessionGoesOn(pc: Page): Promise<void> {
  await settingsPopup(pc).getByRole('button', { name: 'Close (Esc)', exact: true }).click();
  await expect(settingsPopup(pc)).toHaveCount(0);
  await session(pc).click();
  await expect.poll(() => lastTick(pc)).toBeGreaterThan(0);
  const before = await lastTick(pc);
  await expect.poll(() => lastTick(pc), 'the session prints more').toBeGreaterThan(before);
}

// The certificate has its own tests: here the browser accepts it as a phone that trusts it.
test.use({ ignoreHTTPSErrors: true });

test.beforeEach(async () => {
  home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-disconnection-')));
  project = path.join(home, 'secret-project');
  await mkdir(project);
  localPort = await freePort();
  port = await freePort();
  local = `http://127.0.0.1:${localPort}`;
  remote = `https://127.0.0.1:${port}`;
  await startServer();
  await put({ port: String(port), username: 'anna', password: PASSWORD, publicAddress: '127.0.0.1' });
  expect(await put({ enabled: true })).toBe('active');
  await fetch(`${local}/api/sessions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: project }) });
});

test.afterEach(async () => {
  await stopServer();
  await rm(home, { recursive: true, force: true });
});

// Scenario "A new password disconnects the iPhone"
test('REQ-38, REQ-40: a new password on the PC shows the login page on the phone, and the session goes on', async ({ page: pc, context }) => {
  const phone = await context.newPage();
  await openRemoteAccess(pc);
  await openWorkingSession(phone);
  await panel(pc).getByLabel(/^Password/).fill(NEW_PASSWORD);
  await panel(pc).getByRole('button', { name: 'Save', exact: true }).click();
  await expectLoginPage(phone);
  await expect(status(pc)).toHaveText(`Active: ${remote}`);
  await expectSessionGoesOn(pc);

  await fillLogin(phone, PASSWORD);
  await expect(phone.getByRole('alert')).toHaveText('Wrong username or password.');
  await fillLogin(phone, NEW_PASSWORD);
  await expect(session(phone)).toBeVisible();
});

// Scenario "The switch off closes the access from outside"
test('REQ-39, REQ-40: the switch off shows the lost connection on the phone, a reload opens nothing, and the switch on asks for a new login', async ({ page: pc, context }) => {
  const phone = await context.newPage();
  await openRemoteAccess(pc);
  await openWorkingSession(phone);
  await accessSwitch(pc).click();
  await expect(status(pc)).toHaveText('Off');
  await expect(phone.getByText('Connection to the session lost.')).toBeVisible();
  await expect(phone).toHaveURL(`${remote}/`);
  await expect(phone.reload()).rejects.toThrow(/ERR_CONNECTION_REFUSED/);
  await expectSessionGoesOn(pc);

  await openRemoteAccess(pc);
  await accessSwitch(pc).click();
  await expect(status(pc)).toHaveText(`Active: ${remote}`);
  await phone.goto(remote);
  await expectLoginPage(phone);
});

// Decision "What the phone shows": an open page finds the login over when the access comes back
test('REQ-39: an open page on the phone shows the login page once the switch is on again', async ({ page: phone }) => {
  await openWorkingSession(phone);
  expect(await put({ enabled: false })).toBe('off');
  await expect(phone.getByText('Connection to the session lost.')).toBeVisible();
  expect(await put({ enabled: true })).toBe('active');
  await expectLoginPage(phone);
});
