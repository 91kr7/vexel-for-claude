// e2e of plan-android_install, batch installation: what the browser reads to install Vexel, and the login of an app that was closed and opened again.
// Each test starts its own server, with its own data folder and its remote port on 127.0.0.1 only.
/// <reference lib="dom" />
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type Page, expect, test } from '@playwright/test';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const fakeClaude = fileURLToPath(new URL('../test-support/fake-claude.mjs', import.meta.url));
const PASSWORD = 'correct horse battery';
const NEW_PASSWORD = 'another long password';
const MANIFEST = 'link[rel="manifest"]';
const ICONS = ['app-icon-192.png', 'app-icon-512.png', 'app-icon-maskable-512.png'];
const PHONE = { width: 390, height: 844 };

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
  home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-android-install-')));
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

/** The manifest as the browser itself reads it from the page. */
async function readManifest(page: Page) {
  const client = await page.context().newCDPSession(page);
  const { url, errors, data } = await client.send('Page.getAppManifest');
  await client.detach();
  return { url, errors, manifest: JSON.parse(data ?? 'null') as { display: string; start_url: string; scope: string; icons: { src: string }[] } | null };
}

/** Closes the browser context and opens a new one with only the cookies that a closed browser keeps. */
async function reopen(browser: Browser, context: BrowserContext): Promise<BrowserContext> {
  const kept = (await context.cookies()).filter(({ expires }) => expires > 0);
  await context.close();
  const next = await browser.newContext({ ignoreHTTPSErrors: true, viewport: PHONE });
  await next.addCookies(kept);
  return next;
}

// Scenarios "The user installs Vexel from Chrome on Android", "The user installs Vexel after the login"
test('REQ-1, REQ-2, REQ-3, REQ-18: the browser reads a valid manifest and its icons on the login page and after the login', async ({ page }) => {
  await page.goto(remote);
  await expectLoginPage(page);
  const expectInstallable = async () => {
    await expect(page.locator(MANIFEST)).toHaveCount(1);
    const { url, errors, manifest } = await readManifest(page);
    expect(errors).toEqual([]);
    expect(url).toBe(`${remote}/manifest.webmanifest`);
    expect(manifest).toMatchObject({ name: 'Vexel for Claude', short_name: 'Vexel', display: 'standalone' });
    expect(new URL(manifest!.start_url, url).href).toBe(`${remote}/`);
    expect(`${remote}/login`.startsWith(new URL(manifest!.scope, url).href)).toBe(true);
    const sizes = await page.evaluate(
      (sources) =>
        Promise.all(
          sources.map(async (source) => {
            const image = new Image();
            image.src = source;
            await image.decode();
            return [image.naturalWidth, image.naturalHeight];
          }),
        ),
      manifest!.icons.map(({ src }) => new URL(src, url).href),
    );
    expect(sizes).toEqual([[192, 192], [512, 512], [512, 512]]);
  };
  await expectInstallable();
  await fillLogin(page, 'anna', PASSWORD);
  await expect(session(page)).toBeVisible();
  await expectInstallable();
});

// Decision "Local client"
test('REQ-1: the local client declares no manifest, and its server gives neither the manifest nor the icons', async ({ page }) => {
  const answered = page.waitForResponse('**/api/access-kind');
  await page.goto(local);
  await (await answered).finished();
  await expect(session(page)).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.locator(MANIFEST)).toHaveCount(0);
  for (const file of ['manifest.webmanifest', ...ICONS]) expect((await fetch(`${local}/${file}`)).status, file).toBe(404);
});

// Spec AppIcons: decision "Maskable icon"
test('REQ-2: the maskable icon is opaque, and its mark stays in the central circle of 80 %', async ({ page }) => {
  const file = await readFile(path.join(repoRoot, 'src/server/remote/app-icons/app-icon-maskable-512.png'));
  const { clear, inside, outside } = await page.evaluate(async (source) => {
    const image = new Image();
    image.src = source;
    await image.decode();
    const side = image.naturalWidth;
    const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side });
    const drawing = canvas.getContext('2d')!;
    drawing.drawImage(image, 0, 0);
    const { data } = drawing.getImageData(0, 0, side, side);
    const count = { clear: 0, inside: 0, outside: 0 };
    for (let index = 0; index < side * side; index += 1) {
      if (data[index * 4 + 3] !== 255) count.clear += 1;
      const dark = data[index * 4 + 2]! < 128;
      const distance = Math.hypot((index % side) + 0.5 - side / 2, Math.floor(index / side) + 0.5 - side / 2);
      if (dark) count[distance <= side * 0.4 ? 'inside' : 'outside'] += 1;
    }
    return count;
  }, `data:image/png;base64,${file.toString('base64')}`);
  expect([clear, outside]).toEqual([0, 0]);
  expect(inside).toBeGreaterThan(1000);
});

// Scenarios "The app keeps the login", "The login ends inside the app"
test('REQ-17, REQ-18, REQ-19: a reopened app shows the sessions with no login page, and "Log Out" shows the login page in the same page', async ({ browser, context, page }) => {
  await logIn(page);
  const reopened = await reopen(browser, context);
  try {
    const app = await reopened.newPage();
    const visited: string[] = [];
    app.on('framenavigated', (frame) => visited.push(new URL(frame.url()).pathname));
    await app.goto(remote);
    await expect(session(app)).toBeVisible();
    expect(visited).toEqual(['/']);
    await logOutButton(app).click();
    await expectLoginPage(app);
    expect(reopened.pages()).toEqual([app]);
  } finally {
    await reopened.close();
  }
});

// Scenario "A new password disconnects the app"
test('REQ-18, REQ-19: a new password on the PC shows the login page in the reopened app, and the session keeps running', async ({ browser, context, page }) => {
  await logIn(page);
  const reopened = await reopen(browser, context);
  try {
    const app = await reopened.newPage();
    await app.goto(remote);
    await expect(session(app)).toBeVisible();
    await put({ port: String(port), username: 'anna', password: NEW_PASSWORD, publicAddress: '127.0.0.1' });
    await expectLoginPage(app);
    expect(reopened.pages()).toEqual([app]);
    const sessions = (await (await fetch(`${local}/api/sessions`)).json()) as { folder: string; state: string }[];
    expect(sessions).toEqual([expect.objectContaining({ folder: project })]);
    expect(sessions[0]!.state).not.toBe('ended');
    await fillLogin(app, 'anna', NEW_PASSWORD);
    await expect(session(app)).toBeVisible();
  } finally {
    await reopened.close();
  }
});
