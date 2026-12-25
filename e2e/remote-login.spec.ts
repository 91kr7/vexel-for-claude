// e2e of plan-remote_access, batch login: the login page, the remote client and the local client of one server.
// Each test starts its own server, with its own data folder and its remote port on 127.0.0.1 only.
/// <reference lib="dom" />
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { type Page, expect, test } from '@playwright/test';
import { settingsButton, settingsPopup } from './settings';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const fakeClaude = fileURLToPath(new URL('../test-support/fake-claude.mjs', import.meta.url));
const PASSWORD = 'correct horse battery';
const PHONE = { width: 390, height: 844 };
const WRONG = 'Wrong username or password.';
const TOO_MANY = 'Too many attempts. Try again later.';

let home: string;
let project: string;
let port: number;
let localPort: number;
let local: string;
let remote: string;
let server: ChildProcess | undefined;

const username = (page: Page) => page.getByLabel('Username', { exact: true });
const password = (page: Page) => page.getByLabel('Password', { exact: true });
const logInButton = (page: Page) => page.getByRole('button', { name: 'Log In', exact: true });
const error = (page: Page) => page.getByRole('alert');
const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const logOutButton = (page: Page) => rail(page).getByRole('button', { name: 'Log Out', exact: true });
const session = (page: Page) => page.getByRole('region', { name: 'Session List' }).getByTitle(project, { exact: true });

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port: free } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return free;
}

const clockFile = () => path.join(home, 'clock-offset');

async function startServer(): Promise<void> {
  server = spawn(process.execPath, ['--import', 'tsx', '--import', pathToFileURL(path.join(home, 'clock.mjs')).href, 'src/server/main.ts'], {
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

async function fillLogin(page: Page, name: string, secret: string): Promise<void> {
  await username(page).fill(name);
  await password(page).fill(secret);
  await logInButton(page).click();
}

async function logIn(page: Page): Promise<void> {
  await page.goto(remote);
  await fillLogin(page, 'anna', PASSWORD);
  await expect(session(page)).toBeVisible();
}

async function expectLoginPage(page: Page): Promise<void> {
  await expect(page).toHaveURL(`${remote}/login`);
  await expect(logInButton(page)).toBeVisible();
  await expect(rail(page)).toHaveCount(0);
}

// The certificate has its own tests: here the browser accepts it as a phone that trusts it.
test.use({ ignoreHTTPSErrors: true });

test.beforeEach(async () => {
  home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-remote-login-')));
  project = path.join(home, 'secret-project');
  await mkdir(project);
  await writeFile(clockFile(), '0');
  await writeFile(
    path.join(home, 'clock.mjs'),
    `import { readFileSync } from 'node:fs';
const real = Date.now;
let offset = 0;
Date.now = () => real() + offset;
setInterval(() => { offset = Number(readFileSync(${JSON.stringify(clockFile())}, 'utf8')) || 0; }, 100).unref();
`,
  );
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

// Scenarios "The user logs in from the iPhone", "A wrong login says nothing about the wrong field"
test('REQ-26, REQ-27, REQ-28: before the login only the login page shows, a wrong field shows one error, and the right values show the sessions', async ({ page }) => {
  await page.setViewportSize(PHONE);
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  page.on('websocket', (socket) => asked.push(new URL(socket.url()).pathname));
  await page.goto(remote);
  await expectLoginPage(page);
  await expect(page.locator('body')).not.toContainText('secret-project');
  expect(asked.filter((url) => !['/', '/login', '/login.css', '/login.js', '/favicon.ico'].includes(url))).toEqual([]);

  await fillLogin(page, 'bruno', PASSWORD);
  await expect(error(page)).toHaveText(WRONG);
  await page.reload();
  await expect(page.getByText(WRONG)).toHaveCount(0);
  await fillLogin(page, 'anna', 'wrong password');
  await expect(error(page)).toHaveText(WRONG);
  await expectLoginPage(page);

  await password(page).fill(PASSWORD);
  await password(page).press('Enter');
  await expect(page).toHaveURL(`${remote}/`);
  await expect(session(page)).toBeVisible();
});

// Decision "Login page"
test('REQ-27: the login page fits a phone, has the autofill hints, and never puts the values in the address', async ({ page, browser }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(`${remote}/login`);
  await expect(username(page)).toHaveAttribute('autocomplete', 'username');
  await expect(username(page)).toHaveAttribute('autocapitalize', 'none');
  await expect(password(page)).toHaveAttribute('autocomplete', 'current-password');
  await expect(password(page)).toHaveAttribute('type', 'password');
  for (const field of [username(page), password(page)]) await expect(field).toHaveCSS('font-size', '16px');
  const [content, width] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(content).toBeLessThanOrEqual(width!);
  for (const control of [username(page), password(page), logInButton(page)]) await expect(control).toBeInViewport({ ratio: 1 });

  const context = await browser.newContext({ javaScriptEnabled: false, ignoreHTTPSErrors: true });
  try {
    const plain = await context.newPage();
    await plain.goto(`${remote}/login`);
    await fillLogin(plain, 'anna', PASSWORD);
    await plain.waitForLoadState();
    expect(plain.url()).not.toContain('anna');
    expect(plain.url()).not.toContain('horse');
  } finally {
    await context.close();
  }
});

// Spec LoginRoute: one request at a time, and the other failures
test('REQ-28: a second press sends no second login, and another failure asks to try again', async ({ page }) => {
  await page.goto(`${remote}/login`);
  let requests = 0;
  let answer: () => void = () => undefined;
  const pressed = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/login', async (route) => {
    requests += 1;
    await pressed;
    await route.fulfill({ status: 500, json: { error: 'login_failed' } });
  });
  await fillLogin(page, 'anna', PASSWORD);
  await expect.poll(() => requests).toBe(1);
  await password(page).press('Enter');
  await logInButton(page).click({ force: true, timeout: 2000 }).catch(() => undefined);
  answer();
  await expect(error(page)).toHaveText('Could not log in. Try again.');
  expect(requests).toBe(1);
  await page.unrouteAll();
  await stopServer();
  await logInButton(page).click();
  await expect(error(page)).toHaveText('Could not log in. Try again.');
});

// Scenario "Repeated failed logins are blocked"
test('REQ-29, REQ-30, REQ-33: after 5 failed logins the right values are refused, and the local client works with no login', async ({ page, context }) => {
  await page.goto(remote);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const answered = page.waitForResponse('**/api/login');
    await fillLogin(page, 'anna', `wrong password ${attempt}`);
    expect((await answered).status()).toBe(401);
  }
  await fillLogin(page, 'anna', PASSWORD);
  await expect(error(page)).toHaveText(TOO_MANY);
  await expectLoginPage(page);

  const pc = await context.newPage();
  await pc.goto(local);
  await expect(session(pc)).toBeVisible();
  await session(pc).click();
  await expect(pc.locator('.xterm-rows')).toContainText('READY');
});

// Scenarios "The remote client cannot see or change the remote access settings", "Local use keeps its rules"
test('REQ-12, REQ-13, REQ-33: only the local client has "Remote access", and only the remote client has "Log Out"', async ({ page, context }) => {
  await logIn(page);
  await expect(logOutButton(page)).toBeVisible();
  await settingsButton(page).click();
  await expect(settingsPopup(page).getByRole('tab')).toHaveText(['Appearance', 'Shortcuts', 'Processes', 'Updates']);
  const answer = await page.goto(`${remote}/api/remote-access/settings`);
  expect(answer?.status()).toBe(404);
  await expect(page.locator('body')).not.toContainText('anna');

  const pc = await context.newPage();
  await pc.goto(local);
  await expect(session(pc)).toBeVisible();
  await settingsButton(pc).click();
  await expect(settingsPopup(pc).getByRole('tab')).toHaveText(['Appearance', 'Shortcuts', 'Processes', 'Remote access', 'Updates']);
  await expect(logOutButton(pc)).toHaveCount(0);
});

// Scenario "The user logs out"
test('REQ-32: "Log Out" shows the login page, and going back shows no session', async ({ page, context }) => {
  await logIn(page);
  await page.goto(`${remote}/index.html`);
  await expect(session(page)).toBeVisible();
  const [cookie] = await context.cookies(remote);
  expect(cookie).toMatchObject({ name: '__Host-vexel-login', httpOnly: true, secure: true, sameSite: 'Strict', path: '/' });
  await logOutButton(page).click();
  await expectLoginPage(page);
  expect(await context.cookies(remote)).toEqual([]);
  await page.goBack();
  await expectLoginPage(page);
  await expect(page.locator('body')).not.toContainText('secret-project');
  await context.addCookies([cookie!]);
  await page.goto(remote);
  await expectLoginPage(page);
});

// Spec AppLayout: a logout that did not happen
test('REQ-32: a failed logout keeps the page and says so', async ({ page }) => {
  await logIn(page);
  await page.route('**/api/logout', (route) => route.fulfill({ status: 500, json: {} }));
  await logOutButton(page).click();
  await expect(page.getByText('Could not log out. Try again.')).toBeVisible();
  await expect(session(page)).toBeVisible();
});

// Scenario "The login expires": the clock of the server moves, the page is only looked at
test('REQ-31: an open page shows the login page 24 hours after the login, not before', async ({ page }) => {
  await logIn(page);
  await session(page).click();
  await expect(page.locator('.xterm-rows')).toContainText('READY');
  await writeFile(clockFile(), String(23 * 60 * 60 * 1000));
  await page.waitForTimeout(3000);
  await expect(page).toHaveURL(`${remote}/`);
  await expect(page.locator('.xterm-rows')).toContainText('READY');
  await writeFile(clockFile(), String(24 * 60 * 60 * 1000 + 1000));
  await expectLoginPage(page);
});

// Decision "Login end on the page": no answer keeps the page; a restart ended the login
test('REQ-31: the page stays while Vexel is stopped, and shows the login page after the restart', async ({ page }) => {
  await logIn(page);
  await stopServer();
  await page.waitForTimeout(5000);
  await expect(page).toHaveURL(`${remote}/`);
  await expect(rail(page)).toBeVisible();
  await startServer();
  await expectLoginPage(page);
});
