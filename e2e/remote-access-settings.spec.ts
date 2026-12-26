// e2e of plan-remote_access, batches remote-access-settings and certificate: the "Remote access" menu of the settings popup.
// Each test starts its own server, with its own data folder and its remote port on 127.0.0.1 only.
import { type ChildProcess, spawn } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';
import { type Page, expect, test } from '@playwright/test';
import { settingsButton, settingsPopup } from './settings';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const fakeClaude = fileURLToPath(new URL('../test-support/fake-claude.mjs', import.meta.url));
const PASSWORD = 'correct horse battery';

let home: string;
let port: number;
let base: string;
let server: ChildProcess | undefined;

const panel = (page: Page) => settingsPopup(page).getByRole('tabpanel', { name: 'Remote access' });
const accessSwitch = (page: Page) => panel(page).getByRole('switch', { name: 'Allow remote access' });
const status = (page: Page) => panel(page).getByRole('status');
const field = (page: Page, name: 'Port' | 'Username' | 'Password' | 'Public address') => panel(page).getByLabel(new RegExp(`^${name}`));
const certificateLink = (page: Page) => panel(page).getByRole('link', { name: 'Save Certificate' });
const saveButton = (page: Page) => panel(page).getByRole('button', { name: 'Save' });

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port: free } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return free;
}

async function startServer(): Promise<void> {
  const localPort = await freePort();
  base = `http://127.0.0.1:${localPort}`;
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
  await expect.poll(() => fetch(`${base}/api/health`).then((answer) => answer.status, () => 0), { timeout: 60_000 }).toBe(200);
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

/** Status of an HTTPS request to the remote port, or the error code. */
const remoteAnswer = (options: https.RequestOptions = {}) =>
  new Promise<number | string>((resolve) => {
    https
      .get({ host: '127.0.0.1', port, path: '/', agent: false, rejectUnauthorized: false, ...options }, (response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      })
      .on('error', (error: NodeJS.ErrnoException) => resolve(error.code ?? 'error'));
  });

/** The answer to a strict client that trusts only the saved file and opens `address`. */
const strictAnswer = (file: Buffer, address: string) =>
  remoteAnswer({
    ca: new X509Certificate(file).toString(),
    rejectUnauthorized: true,
    checkServerIdentity: (_host, certificate) => tls.checkServerIdentity(address, certificate),
  });

async function saveCertificate(page: Page): Promise<Buffer> {
  const downloading = page.waitForEvent('download');
  await certificateLink(page).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('vexel-for-claude.cer');
  return readFile(await download.path());
}

async function openRemoteAccess(page: Page): Promise<void> {
  await page.goto(base);
  await settingsButton(page).click();
  await settingsPopup(page).getByRole('tab', { name: 'Remote access', exact: true }).click();
  await expect(field(page, 'Port')).toBeEnabled();
}

async function saveValues(page: Page): Promise<void> {
  await field(page, 'Port').fill(String(port));
  await field(page, 'Username').fill('anna');
  await field(page, 'Password').fill(PASSWORD);
  await field(page, 'Public address').fill('vexel.example.com');
  await saveButton(page).click();
  await expect(panel(page).getByText('Password set', { exact: true })).toBeVisible();
}

test.beforeEach(async () => {
  home = await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-remote-access-'));
  port = await freePort();
  await startServer();
});

test.afterEach(async () => {
  await stopServer();
  await rm(home, { recursive: true, force: true });
});

// Scenarios "The user turns on remote access on the PC", "The settings stay after a restart", "The port gives nothing … with the switch off"
test('REQ-1, REQ-2, REQ-3, REQ-6, REQ-7, REQ-8, REQ-11, REQ-15: the user saves the values, turns remote access on, finds it on after a restart and turns it off', async ({
  page,
}) => {
  await page.goto(base);
  await settingsButton(page).click();
  await expect(settingsPopup(page).getByRole('tablist', { name: 'Settings sections' }).getByRole('tab')).toHaveText([
    'Appearance',
    'Shortcuts',
    'Processes',
    'Remote access',
    'Updates',
  ]);
  await settingsPopup(page).getByRole('tab', { name: 'Remote access', exact: true }).click();
  await expect(panel(page).getByRole('heading', { name: 'Remote access', exact: true })).toBeVisible();
  await expect(accessSwitch(page)).toHaveAttribute('aria-checked', 'false');
  await expect(accessSwitch(page)).toBeDisabled();
  await expect(status(page)).toHaveText('Off');
  await expect(panel(page).getByText('No password set', { exact: true })).toBeVisible();
  await expect(field(page, 'Password')).toHaveAttribute('type', 'password');

  await saveValues(page);
  await expect(field(page, 'Password')).toHaveValue('');
  await expect(status(page)).toHaveText('Off');
  await accessSwitch(page).click();
  const active = `Active: https://vexel.example.com:${port}`;
  await expect(status(page)).toHaveText(active);
  await expect(accessSwitch(page)).toHaveAttribute('aria-checked', 'true');
  expect(await remoteAnswer()).toBe(401);
  await expect(page.locator('body')).not.toContainText(PASSWORD);

  await stopServer();
  expect(await remoteAnswer()).toBe('ECONNREFUSED');
  await startServer();
  await openRemoteAccess(page);
  await expect(field(page, 'Port')).toHaveValue(String(port));
  await expect(field(page, 'Username')).toHaveValue('anna');
  await expect(field(page, 'Password')).toHaveValue('');
  await expect(field(page, 'Public address')).toHaveValue('vexel.example.com');
  await expect(panel(page).getByText('Password set', { exact: true })).toBeVisible();
  await expect(accessSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await expect(status(page)).toHaveText(active);

  await accessSwitch(page).click();
  await expect(status(page)).toHaveText('Off');
  expect(await remoteAnswer()).toBe('ECONNREFUSED');
});

// Scenario "A missing or short value keeps remote access off"
test('REQ-4, REQ-5: a short password and a missing public address show their reasons, and the switch stays locked', async ({ page }) => {
  await openRemoteAccess(page);
  await field(page, 'Port').fill(String(port));
  await field(page, 'Username').fill('anna');
  await field(page, 'Password').fill('eight888');
  await expect(accessSwitch(page)).toBeDisabled();
  await saveButton(page).click();
  await expect(panel(page).getByText('The password must have at least 12 characters.')).toBeVisible();
  await expect(panel(page).getByText('Enter the public address.')).toBeVisible();
  await expect(field(page, 'Password')).toHaveAttribute('aria-invalid', 'true');
  await expect(field(page, 'Public address')).toHaveAttribute('aria-invalid', 'true');
  await expect(field(page, 'Port')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(accessSwitch(page)).toBeDisabled();
  await expect(status(page)).toHaveText('Off');

  await openRemoteAccess(page);
  await expect(field(page, 'Port'), 'nothing was saved').toHaveValue('');
});

// Scenario "The port is already in use"
test('REQ-9, REQ-10: a port in use shows its reason, the page keeps working, and "Save" tries again', async ({ page }) => {
  const other = net.createServer((socket) => socket.destroy());
  await new Promise<void>((resolve) => other.listen(port, '127.0.0.1', resolve));
  try {
    await openRemoteAccess(page);
    await saveValues(page);
    await accessSwitch(page).click();
    await expect(status(page)).toHaveText(`Not active: Port ${port} is already in use.`);
    await expect(accessSwitch(page)).toHaveAttribute('aria-checked', 'true');
    await settingsPopup(page).getByRole('tab', { name: 'Processes', exact: true }).click();
    await expect(settingsPopup(page).getByRole('region', { name: 'Process List' })).toBeVisible();
    expect((await fetch(`${base}/api/health`)).status).toBe(200);
  } finally {
    await new Promise((resolve) => other.close(resolve));
  }
  await settingsPopup(page).getByRole('tab', { name: 'Remote access', exact: true }).click();
  await expect(saveButton(page)).toBeEnabled();
  await saveButton(page).click();
  await expect(status(page)).toHaveText(`Active: https://vexel.example.com:${port}`);
});

// Decision "Section": the order of the keyboard and the lock for an edit that is not saved
test('Tab reaches the switch, the four fields, "Save", "Save Certificate" and the close button in order, and an unsaved edit locks the switch', async ({ page }) => {
  await openRemoteAccess(page);
  await saveValues(page);
  await expect(accessSwitch(page)).toBeEnabled();
  await settingsPopup(page).getByRole('tab', { name: 'Remote access', exact: true }).focus();
  const stops = [
    accessSwitch(page),
    field(page, 'Port'),
    field(page, 'Username'),
    field(page, 'Password'),
    field(page, 'Public address'),
    saveButton(page),
    certificateLink(page),
    settingsPopup(page).getByRole('button', { name: 'Close (Esc)', exact: true }),
  ];
  for (const stop of stops) {
    await page.keyboard.press('Tab');
    await expect(stop).toBeFocused();
  }
  await field(page, 'Username').fill('bruno');
  await expect(accessSwitch(page)).toBeDisabled();
  await expect(panel(page).getByText('Save your changes before you turn on remote access.')).toBeVisible();
});

// Scenarios "The user saves the certificate and trusts it on the iPhone", "A new public address needs no new trust step", plan-android_install "The section explains both phones"
test('REQ-20, REQ-21, REQ-22, REQ-24: the user saves the certificate once, and a client that trusts only it opens each address', async ({ page }) => {
  await openRemoteAccess(page);
  await expect(panel(page).getByRole('list', { name: 'iPhone', exact: true }).getByRole('listitem')).toHaveText([
    'Send the file to the iPhone, for example with AirDrop or by email.',
    'Open the file on the iPhone and allow the profile download.',
    'Open Settings → General → VPN & Device Management, choose the Vexel for Claude profile and tap Install.',
    'Open Settings → General → About → Certificate Trust Settings and turn on Vexel for Claude.',
  ]);
  await expect(panel(page).getByRole('list', { name: 'Android', exact: true }).getByRole('listitem')).toHaveText([
    'Send the file to the Android phone, for example by email.',
    'Open the Android settings, search for "CA certificate", choose to install a CA certificate and select the file.',
    'Open the address of Vexel in Chrome.',
    'Open the menu of Chrome, choose "Install app" or "Add to Home screen", and confirm the installation.',
  ]);
  const file = await saveCertificate(page);
  expect(new X509Certificate(file).subject).toContain('CN=Vexel for Claude');
  expect(new X509Certificate(file).raw.equals(file), 'the file holds only the certificate').toBe(true);

  await saveValues(page);
  await accessSwitch(page).click();
  await expect(status(page)).toHaveText(`Active: https://vexel.example.com:${port}`);
  expect(await strictAnswer(file, 'vexel.example.com')).toBe(401);
  await field(page, 'Public address').fill('203.0.113.7');
  await saveButton(page).click();
  await expect(status(page)).toHaveText(`Active: https://203.0.113.7:${port}`);
  expect(await strictAnswer(file, '203.0.113.7')).toBe(401);
});

// Decision "Expired or unreadable authority"
test('REQ-25: an unreadable certificate shows its notice, and "Create New Certificate" makes remote access active again', async ({ page }) => {
  await openRemoteAccess(page);
  await saveValues(page);
  await accessSwitch(page).click();
  await expect(status(page)).toHaveText(`Active: https://vexel.example.com:${port}`);
  await stopServer();
  await writeFile(path.join(home, 'data', 'remote-access', 'authority.pem'), 'broken');
  await startServer();

  await openRemoteAccess(page);
  await expect(status(page)).toHaveText('Not active: The saved certificate cannot be read. Create a new one.');
  await expect(certificateLink(page)).toHaveCount(0);
  const create = panel(page).getByRole('button', { name: 'Create New Certificate' });
  await create.click();
  await expect(create).toHaveCount(0);
  await expect(status(page)).toHaveText(`Active: https://vexel.example.com:${port}`);
  expect(await strictAnswer(await saveCertificate(page), 'vexel.example.com')).toBe(401);
});
