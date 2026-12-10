// e2e of plan-windows_native, batch wsl-external-sessions: the environment chip of each entry (REQ-63).
// A Windows backend names the environment of every entry; a Linux or macOS backend shows nothing new.
// An external WSL entry needs a real distribution and its ~/.claude, so its chip is covered by the unit and REQ tests.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { E2E_CLAUDE_DIR } from './claude-dir';

const SESSIONS_DIR = path.join(E2E_CLAUDE_DIR, 'sessions');
// The scanner reads the sessions folder every 2 seconds.
const SCAN = { timeout: 20_000 };
const onWindows = process.platform === 'win32';

let projectsRoot: string;
const terminals: ChildProcess[] = [];
const startedIds: string[] = [];

test.beforeAll(async () => {
  await rm(E2E_CLAUDE_DIR, { recursive: true, force: true });
  await mkdir(SESSIONS_DIR, { recursive: true });
  await mkdir(path.join(E2E_CLAUDE_DIR, 'projects'), { recursive: true });
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-environment-')));
});

test.afterEach(async ({ request }) => {
  for (const id of startedIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  for (const terminal of terminals.splice(0)) terminal.kill();
});

test.afterAll(async () => {
  await rm(E2E_CLAUDE_DIR, { recursive: true, force: true });
  await rm(projectsRoot, { recursive: true, force: true });
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entryItem = (page: Page, folder: string) => list(page).getByRole('listitem').filter({ has: page.getByTitle(folder, { exact: true }) });

async function newFolder(name: string): Promise<string> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder);
  return folder;
}

/** Simulates Claude Code in another terminal of the backend's own system: a live process and its `sessions/<pid>.json`. */
async function runInTerminal(sessionId: string, folder: string): Promise<void> {
  const terminal = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 300000)'], { stdio: 'ignore' });
  terminals.push(terminal);
  const pid = terminal.pid ?? 0;
  await writeFile(
    path.join(SESSIONS_DIR, `${pid}.json`),
    JSON.stringify({ pid, sessionId, cwd: folder, kind: 'interactive', status: 'idle', updatedAt: Date.now() }),
  );
}

async function startHosted(page: Page, folder: string): Promise<void> {
  const response = await page.request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  startedIds.push(((await response.json()) as { id: string }).id);
}

test.describe('environment chip on a Windows backend', () => {
  test.skip(!onWindows, 'only a Windows backend sends the environment');

  test('a hosted session shows "Windows" with its tooltip', async ({ page }) => {
    const folder = await newFolder('hosted-win');
    await startHosted(page, folder);
    await page.goto('/');
    const chip = entryItem(page, folder).getByTitle('Environment: Windows', { exact: true });
    await expect(chip).toHaveText('Windows');
    await expect(chip).toBeVisible();
  });

  test('an external session of a Windows terminal shows "Windows"', async ({ page }) => {
    const folder = await newFolder('external-win');
    await runInTerminal('e2e-env-win-external', folder);
    await page.goto('/');
    await expect(entryItem(page, folder).getByTitle('Environment: Windows', { exact: true })).toHaveText('Windows', SCAN);
  });
});

test.describe('no environment chip on a Linux or macOS backend', () => {
  test.skip(onWindows, 'a Windows backend sends the environment');

  test('hosted and external entries show no environment', async ({ page }) => {
    const hosted = await newFolder('hosted-unix');
    const external = await newFolder('external-unix');
    await startHosted(page, hosted);
    await runInTerminal('e2e-env-unix-external', external);
    await page.goto('/');
    await expect(entryItem(page, hosted)).toHaveCount(1);
    await expect(entryItem(page, external)).toHaveCount(1, SCAN);
    await expect(list(page).getByTitle(/^Environment: /)).toHaveCount(0);
  });
});
