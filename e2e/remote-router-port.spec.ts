// e2e of plan-remote_access, batch any-router-port: the router uses ports that Vexel does not know.
// Each test starts its own server, with its own data folder. A TCP forwarder on 127.0.0.1 stands in for the router.
import { type ChildProcess, spawn } from 'node:child_process';
import { webcrypto } from 'node:crypto';
import 'reflect-metadata';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PemConverter, X509CertificateGenerator } from '@peculiar/x509';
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
/** The forwarders and the other programs of a test. */
const helpers: { close: () => Promise<void> }[] = [];

const panel = (page: Page) => settingsPopup(page).getByRole('tabpanel', { name: 'Remote access' });
const accessSwitch = (page: Page) => panel(page).getByRole('switch', { name: 'Allow remote access' });
const status = (page: Page) => panel(page).getByRole('status');
const field = (page: Page, name: 'Port' | 'Username' | 'Password' | 'Public address') => panel(page).getByLabel(new RegExp(`^${name}`));
const saveButton = (page: Page) => panel(page).getByRole('button', { name: 'Save' });
const session = (page: Page, project: string) => page.getByRole('region', { name: 'Session List' }).getByTitle(project, { exact: true });
const routerLine = (page: Page) =>
  panel(page).getByText(`Forward a port of the router to port ${port} of this PC. If the router uses another port, open the address with that port.`, { exact: true });
const terminal = (page: Page) => page.locator('.xterm-rows');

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
  helpers.push({
    close: () =>
      new Promise((resolve) => {
        router.close(() => resolve());
        for (const socket of open) socket.destroy();
      }),
  });
  return (router.address() as net.AddressInfo).port;
}

/** Another program that serves a page over HTTPS on a free port of 127.0.0.1. Gives its origin. */
async function openOtherProgram(): Promise<string> {
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
  const keys = await webcrypto.subtle.generateKey(algorithm, true, ['sign', 'verify']);
  const certificate = await X509CertificateGenerator.createSelfSigned({ name: 'CN=Another program', keys, signingAlgorithm: algorithm }, webcrypto as Crypto);
  const key = PemConverter.encode(await webcrypto.subtle.exportKey('pkcs8', keys.privateKey), 'PRIVATE KEY');
  const program = https.createServer({ key, cert: certificate.toString('pem') }, (_request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end('<title>Another program</title>');
  });
  await new Promise<void>((resolve) => program.listen(0, '127.0.0.1', resolve));
  helpers.push({
    close: () =>
      new Promise((resolve) => {
        program.close(() => resolve());
        program.closeAllConnections();
      }),
  });
  return `https://127.0.0.1:${(program.address() as net.AddressInfo).port}`;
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

interface Session {
  id: string;
  folder: string;
  state: string;
}

async function startSession(name: string): Promise<Session> {
  const project = path.join(home, name);
  await mkdir(project);
  const answer = await send('POST', '/api/sessions', { path: project });
  expect(answer.ok).toBe(true);
  return { ...((await answer.json()) as Session), folder: project };
}

const stateOf = async (id: string) => ((await (await fetch(`${local}/api/sessions`)).json()) as Session[]).find((one) => one.id === id)?.state;

async function saveAndTurnOn(publicAddress: string): Promise<void> {
  expect((await send('PUT', '/api/remote-access/settings', { port: String(port), username: 'anna', password: PASSWORD, publicAddress })).status).toBe(200);
  const on = await send('PUT', '/api/remote-access/settings', { enabled: true });
  expect(((await on.json()) as { status: string }).status).toBe('active');
}

async function logIn(phone: Page, address: string): Promise<void> {
  await phone.goto(address);
  await phone.getByLabel('Username', { exact: true }).fill('anna');
  await phone.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await phone.getByRole('button', { name: 'Log In', exact: true }).click();
  await expect(phone).toHaveURL(`${address}/`);
}

async function writeLine(phone: Page, text: string): Promise<void> {
  await phone.locator('.xterm-helper-textarea').focus();
  await phone.keyboard.type(text);
  await phone.keyboard.press('Enter');
  await expect(terminal(phone)).toContainText(`LINE:${text}`);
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
  home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-router-port-')));
  localPort = await freePort();
  port = await freePort();
  local = `http://127.0.0.1:${localPort}`;
  await startServer();
});

test.afterEach(async () => {
  for (const helper of helpers.splice(0)) await helper.close();
  await stopServer();
  await rm(home, { recursive: true, force: true });
});

// Scenarios "The user opens any port on the router", "The section says what to do on the router"
test('REQ-54, REQ-55: two phones log in through two router ports at once, get live updates and write to a session', async ({ page, browser }) => {
  const first = await startSession('first-project');
  await openRemoteAccess(page);
  await expect(panel(page).getByText('Forward a port of the router')).toHaveCount(0);
  await field(page, 'Port').fill(String(port));
  await field(page, 'Username').fill('anna');
  await field(page, 'Password').fill(PASSWORD);
  await field(page, 'Public address').fill('127.0.0.1');
  await saveButton(page).click();
  await expect(routerLine(page)).toBeVisible();
  await expect(panel(page).getByText('Vexel opens this port on this PC.', { exact: true })).toBeVisible();
  await expect(panel(page).getByLabel(/public port/i)).toHaveCount(0);
  await accessSwitch(page).click();
  await expect(status(page)).toHaveText(`Active: https://127.0.0.1:${port}`);

  // One context for each phone: the ports of one address share the cookies of a browser.
  const contexts = [await browser.newContext({ ignoreHTTPSErrors: true }), await browser.newContext({ ignoreHTTPSErrors: true })];
  try {
    const phones: Page[] = [];
    for (const context of contexts) {
      const phone = await context.newPage();
      await logIn(phone, `https://127.0.0.1:${await openRouter()}`);
      await expect(session(phone, first.folder)).toBeVisible();
      phones.push(phone);
    }
    const second = await startSession('second-project');
    for (const phone of phones) {
      await expect(session(phone, second.folder), 'a live update').toBeVisible();
      await session(phone, second.folder).click();
      await expect(terminal(phone)).toContainText('READY');
    }
    for (const [index, phone] of phones.entries()) await writeLine(phone, `from-phone-${index}`);
    for (const phone of phones) for (const index of phones.keys()) await expect(terminal(phone)).toContainText(`LINE:from-phone-${index}`);
  } finally {
    for (const context of contexts) await context.close();
  }
});

// Scenario "A page from another place cannot use the login"
test('REQ-56: a page on another port of the same address cannot stop a session, open a live stream or log in, and the own page can', async ({ page: phone, context }) => {
  await saveAndTurnOn('127.0.0.1');
  const { id, folder } = await startSession('first-project');
  const address = `https://127.0.0.1:${await openRouter()}`;
  await logIn(phone, address);
  await expect(session(phone, folder)).toBeVisible();

  const other = await context.newPage();
  const otherOrigin = await openOtherProgram();
  await other.goto(`${otherOrigin}/`);

  /** Calls Vexel from a page, with the cookies of the browser, and gives the status, which the page itself may not read. */
  const call = async (from: Page, method: string, route: string, body?: string) => {
    const url = `${address}${route}`;
    const answering = from.waitForResponse((response) => response.url() === url);
    await from.evaluate(([to, init]) => fetch(to, { ...init, mode: 'no-cors', credentials: 'include' }).then(() => undefined, () => undefined), [url, { method, body }] as const);
    return (await answering).status();
  };
  const connects = (from: Page) =>
    from.evaluate(
      (url) =>
        new Promise<boolean>((resolve) => {
          const socket = new WebSocket(url);
          socket.onopen = () => {
            socket.close();
            resolve(true);
          };
          socket.onerror = () => resolve(false);
        }),
      `${address.replace('https', 'wss')}/api/sessions/${id}/attach`,
    );

  expect(await call(other, 'GET', '/api/access-kind'), 'the browser sends the login from the other port too').toBe(200);
  expect(await call(other, 'POST', `/api/sessions/${id}/stop`)).toBe(403);
  expect(await call(other, 'POST', '/api/login', JSON.stringify({ username: 'anna', password: PASSWORD }))).toBe(403);
  expect(await connects(other)).toBe(false);
  expect(await stateOf(id), 'the session keeps running').toBe('idle');

  expect(await connects(phone), 'the same call from the own page').toBe(true);
  expect(await call(phone, 'POST', `/api/sessions/${id}/stop`), 'the same call from the own page').toBe(202);
  await expect.poll(() => stateOf(id)).toBe('ended');
});

// Scenario "Settings with a public port still work"
test('REQ-57: settings saved with a public port by an earlier version load as active, and the next save drops the value', async ({ page }) => {
  await saveAndTurnOn('vexel.example.com');
  const file = path.join(home, 'data', 'remote-access', 'settings.json');
  for (const publicPort of [50443, 'wrong']) {
    await stopServer();
    await writeFile(file, JSON.stringify({ ...(JSON.parse(await readFile(file, 'utf8')) as object), publicPort }));
    await startServer();
    await openRemoteAccess(page);
    await expect(status(page)).toHaveText(`Active: https://vexel.example.com:${port}`);
    await expect(accessSwitch(page)).toHaveAttribute('aria-checked', 'true');
    await expect(field(page, 'Port')).toHaveValue(String(port));
    await expect(field(page, 'Username')).toHaveValue('anna');
    await expect(field(page, 'Public address')).toHaveValue('vexel.example.com');
    await expect(panel(page).getByText('Password set', { exact: true })).toBeVisible();
    await expect(routerLine(page)).toBeVisible();
    expect(await readFile(file, 'utf8')).toContain('publicPort');
    await saveButton(page).click();
    await expect.poll(() => readFile(file, 'utf8')).not.toContain('publicPort');
    await expect(status(page)).toHaveText(`Active: https://vexel.example.com:${port}`);
  }
});
