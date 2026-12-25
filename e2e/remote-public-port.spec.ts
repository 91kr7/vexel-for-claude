// e2e of plan-remote_access, batch public-port: the port of the router differs from the port of the PC.
// Each test starts its own server, with its own data folder. A TCP forwarder on 127.0.0.1 stands in for the router.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';
import { settingsButton, settingsPopup } from './settings';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const fakeClaude = fileURLToPath(new URL('../test-support/fake-claude.mjs', import.meta.url));
const PASSWORD = 'correct horse battery';

let home: string;
let port: number;
let localPort: number;
let local: string;
let server: ChildProcess | undefined;
const routers: { close: () => Promise<void> }[] = [];

const panel = (page: Page) => settingsPopup(page).getByRole('tabpanel', { name: 'Remote access' });
const accessSwitch = (page: Page) => panel(page).getByRole('switch', { name: 'Allow remote access' });
const status = (page: Page) => panel(page).getByRole('status');
const field = (page: Page, name: 'Port' | 'Username' | 'Password' | 'Public address' | 'Public port') => panel(page).getByLabel(new RegExp(`^${name}`));
const saveButton = (page: Page) => panel(page).getByRole('button', { name: 'Save' });
const session = (page: Page, project: string) => page.getByRole('region', { name: 'Session List' }).getByTitle(project, { exact: true });
const routerLine = (page: Page, from: number) => panel(page).getByText(`On the router, forward port ${from} to port ${port} of this PC.`, { exact: true });

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port: free } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return free;
}

/** Forwards a free port of 127.0.0.1 to `port`, and gives the free one. */
async function openRouter(): Promise<number> {
  const open = new Set<net.Socket>();
  const router = net.createServer((client) => {
    const target = net.connect({ host: '127.0.0.1', port });
    for (const [socket, other] of [
      [client, target],
      [target, client],
    ] as const) {
      open.add(socket);
      socket.on('error', () => undefined);
      socket.once('close', () => {
        open.delete(socket);
        other.destroy();
      });
      socket.pipe(other);
    }
  });
  await new Promise<void>((resolve) => router.listen(0, '127.0.0.1', resolve));
  routers.push({
    close: () =>
      new Promise((resolve) => {
        router.close(() => resolve());
        for (const socket of open) socket.destroy();
      }),
  });
  return (router.address() as net.AddressInfo).port;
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

const send = (method: string, url: string, body: unknown) =>
  fetch(`${local}${url}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function startSession(name: string): Promise<string> {
  const project = path.join(home, name);
  await mkdir(project);
  expect((await send('POST', '/api/sessions', { path: project })).ok).toBe(true);
  return project;
}

async function openRemoteAccess(page: Page): Promise<void> {
  await page.goto(local);
  await settingsButton(page).click();
  await settingsPopup(page).getByRole('tab', { name: 'Remote access', exact: true }).click();
  await expect(field(page, 'Port')).toBeEnabled();
}

// The certificate has its own tests: here the browser accepts it as a phone that trusts it.
test.use({ ignoreHTTPSErrors: true });

test.beforeEach(async () => {
  home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-public-port-')));
  localPort = await freePort();
  port = await freePort();
  local = `http://127.0.0.1:${localPort}`;
  await startServer();
});

test.afterEach(async () => {
  for (const router of routers.splice(0)) await router.close();
  await stopServer();
  await rm(home, { recursive: true, force: true });
});

// Scenarios "The user opens a different port on the router", "A new public port applies at once and stays after a restart"
test('REQ-46, REQ-49, REQ-50, REQ-51, REQ-52: the user saves the port of the router, logs in through it, and a new one applies at once', async ({ page, context }) => {
  const publicPort = await openRouter();
  const nextPublicPort = await openRouter();
  const first = await startSession('first-project');
  await openRemoteAccess(page);
  await expect(panel(page).getByText('Vexel opens this port on this PC.', { exact: true })).toBeVisible();
  await expect(panel(page).getByText('The port you open on the router. Leave it empty if it is the same as Port.', { exact: true })).toBeVisible();
  await expect(panel(page).getByText('On the router, forward')).toHaveCount(0);
  await field(page, 'Port').fill(String(port));
  await field(page, 'Username').fill('anna');
  await field(page, 'Password').fill(PASSWORD);
  await field(page, 'Public address').fill('127.0.0.1');
  await field(page, 'Public port').fill(String(publicPort));
  await saveButton(page).click();
  await expect(routerLine(page, publicPort)).toBeVisible();
  await accessSwitch(page).click();
  await expect(status(page)).toHaveText(`Active: https://127.0.0.1:${publicPort}`);

  const phone = await context.newPage();
  await phone.goto(`https://127.0.0.1:${publicPort}`);
  await phone.getByLabel('Username', { exact: true }).fill('anna');
  await phone.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await phone.getByRole('button', { name: 'Log In', exact: true }).click();
  await expect(phone).toHaveURL(`https://127.0.0.1:${publicPort}/`);
  await expect(session(phone, first)).toBeVisible();
  const second = await startSession('second-project');
  await expect(session(phone, second), 'a live update').toBeVisible();
  await session(phone, second).click();
  await expect(phone.locator('.xterm-rows')).toContainText('READY');

  await field(page, 'Public port').fill(String(nextPublicPort));
  await saveButton(page).click();
  await expect(status(page)).toHaveText(`Active: https://127.0.0.1:${nextPublicPort}`);
  await expect(routerLine(page, nextPublicPort)).toBeVisible();
  await phone.goto(`https://127.0.0.1:${nextPublicPort}`);
  await expect(session(phone, second), 'the login and the sessions stay').toBeVisible();
  await session(phone, second).click();
  await expect(phone.locator('.xterm-rows')).toContainText('READY');
});

// Scenarios "An empty public port means the same port", "A new public port applies at once and stays after a restart"
test('REQ-47, REQ-53: settings without a public port keep their address, and a saved public port stays after a restart', async ({ page }) => {
  await send('PUT', '/api/remote-access/settings', { port: String(port), username: 'anna', password: PASSWORD, publicAddress: 'vexel.example.com' });
  await send('PUT', '/api/remote-access/settings', { enabled: true });
  await stopServer();
  expect(await readFile(path.join(home, 'data', 'remote-access', 'settings.json'), 'utf8')).not.toContain('publicPort');
  await startServer();
  await openRemoteAccess(page);
  await expect(field(page, 'Public port')).toHaveValue('');
  await expect(status(page)).toHaveText(`Active: https://vexel.example.com:${port}`);
  await expect(routerLine(page, port)).toBeVisible();

  await field(page, 'Public port').fill('443');
  await saveButton(page).click();
  await expect(status(page)).toHaveText('Active: https://vexel.example.com');
  await stopServer();
  await startServer();
  await openRemoteAccess(page);
  await expect(field(page, 'Public port')).toHaveValue('443');
  await expect(field(page, 'Port')).toHaveValue(String(port));
  await expect(status(page)).toHaveText('Active: https://vexel.example.com');
});

// Scenario "A wrong public port is refused"
test('REQ-48: a wrong public port shows its reason and saves nothing, and the port of the local client is accepted', async ({ page }) => {
  await send('PUT', '/api/remote-access/settings', { port: String(port), username: 'anna', password: PASSWORD, publicAddress: 'vexel.example.com', publicPort: '50443' });
  await openRemoteAccess(page);
  await field(page, 'Public port').fill('70000');
  await saveButton(page).click();
  await expect(panel(page).getByText('The public port must be a whole number from 1 to 65535.')).toBeVisible();
  await expect(field(page, 'Public port')).toHaveAttribute('aria-invalid', 'true');
  await expect(field(page, 'Port')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(routerLine(page, 50443)).toBeVisible();
  await openRemoteAccess(page);
  await expect(field(page, 'Public port'), 'the saved value stays').toHaveValue('50443');

  await field(page, 'Public port').fill(String(localPort));
  await saveButton(page).click();
  await expect(routerLine(page, localPort)).toBeVisible();
});
