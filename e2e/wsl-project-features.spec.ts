// e2e of plan-windows_native, batch wsl-project-features (REQ-79, REQ-80, REQ-81, REQ-88).
// The environment marks of the "Processes" section run on every backend. On a Windows backend with a running distribution,
// a hosted session runs the sh fake of E2E_WSL_CLAUDE_CLI in a folder under /tmp of that distribution: its ~/.claude is
// never touched and no stopped distribution is started.
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Page, expect, test } from '@playwright/test';
import { E2E_WSL_CLAUDE_CLI } from './claude-dir';

const onWindows = process.platform === 'win32';
const NOW = Date.now();

/** The running distributions, by `wsl.exe --list`, which starts none. */
function runningDistributions(): string[] {
  if (!onWindows) return [];
  try {
    const output = execFileSync('wsl.exe', ['--list', '--running', '--quiet'], { windowsHide: true });
    const text = output.length >= 2 && output[1] === 0 ? output.toString('utf16le') : output.toString('utf8');
    return text.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.replace(/\0/g, '').trim()).filter(Boolean).sort();
  } catch {
    return [];
  }
}

/** Runs a shell script inside the distribution and gives its output. */
function inDistribution(distribution: string, script: string): string {
  const output = execFileSync('wsl.exe', ['--distribution', distribution, '--exec', 'sh', '-c', script], { windowsHide: true });
  return output.toString('utf8');
}

const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const popup = (page: Page) => page.getByRole('dialog', { name: 'Settings', exact: true });
const rows = (page: Page) => popup(page).getByRole('region', { name: 'Process List' }).getByRole('list', { name: 'Processes' }).getByRole('listitem');
const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const mainArea = (page: Page) => page.getByRole('main');
const explorer = (page: Page) => mainArea(page).getByRole('region', { name: 'Git Explorer', exact: true });
const explorerTab = (page: Page, name: 'Changes' | 'History') => explorer(page).getByRole('tab', { name, exact: true });
const commitRows = (page: Page) => explorer(page).locator('[aria-label="Commits"]').getByRole('button');
const changedFiles = (page: Page) => explorer(page).getByRole('listbox', { name: 'Changed files', exact: true }).getByRole('option');
/** The environment mark of a row: its tooltip names the environment. */
const environmentMark = (page: Page, row: ReturnType<typeof rows>, name: string) => row.locator(`[title="Environment: ${name}"]`);

async function openProcesses(page: Page): Promise<void> {
  await rail(page).getByRole('button', { name: 'Settings', exact: true }).click();
  await popup(page).getByRole('tab', { name: 'Processes', exact: true }).click();
  await expect(rows(page).filter({ hasText: 'This instance' })).toHaveCount(1);
}

test.describe('environment marks in the Processes section', () => {
  // plan-windows_native/REQ-80: the rows of a Windows backend, faked here so that every backend shows them
  test('each Claude session row shows its environment, "Windows" or the distribution, with its tooltip', async ({ page }) => {
    const base = { startedAt: NOW - 60_000, hanging: false };
    const processes = [
      { ...base, kind: 'test-server', pid: 101, port: 3100, thisInstance: true, hosted: false },
      { ...base, kind: 'claude-session', pid: 201, folder: 'C:\\work\\demo', environment: 'Windows', thisInstance: false, hosted: true },
      { ...base, kind: 'claude-session', pid: 202, folder: '/home/me/demo', label: 'Fix the WSL bug', environment: 'Ubuntu', thisInstance: false, hosted: true },
    ];
    await page.route('**/api/processes', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ processes }) }));
    await page.goto('/');
    await openProcesses(page);
    await expect(rows(page)).toHaveCount(3);
    const windowsRow = rows(page).filter({ hasText: 'PID 201' });
    const ubuntuRow = rows(page).filter({ hasText: 'PID 202' });
    await expect(environmentMark(page, windowsRow, 'Windows')).toHaveText('Windows');
    await expect(environmentMark(page, ubuntuRow, 'Ubuntu')).toHaveText('Ubuntu');
    await expect(ubuntuRow).toContainText('/home/me/demo');
    await expect(rows(page).filter({ hasText: 'This instance' }).locator('[title^="Environment:"]')).toHaveCount(0);
  });
});

test.describe('the real Processes list', () => {
  let root: string;
  const createdIds: string[] = [];

  test.beforeAll(async () => {
    root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-environment-')));
  });

  test.afterEach(async ({ request }) => {
    for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  });

  test.afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  async function start(request: APIRequestContext, name: string): Promise<string> {
    const folder = path.join(root, name);
    await mkdir(folder);
    const response = await request.post('/api/sessions', { data: { path: folder } });
    expect(response.status()).toBe(201);
    createdIds.push(((await response.json()) as { id: string }).id);
    return folder;
  }

  // plan-windows_native/REQ-80
  test('on a Windows backend the row of a Windows session shows "Windows"', async ({ page, request }) => {
    test.skip(!onWindows, 'needs a Windows backend');
    const folder = await start(request, 'windows-session');
    await page.goto('/');
    await openProcesses(page);
    const row = rows(page).filter({ hasText: folder });
    await expect(row).toHaveCount(1);
    await expect(environmentMark(page, row, 'Windows')).toHaveText('Windows');
  });

  // plan-windows_native/REQ-88
  test('on a Linux or macOS backend no row shows an environment', async ({ page, request }) => {
    test.skip(onWindows, 'Linux and macOS keep the rows as they were');
    const folder = await start(request, 'linux-session');
    await page.goto('/');
    await openProcesses(page);
    await expect(rows(page).filter({ hasText: folder })).toHaveCount(1);
    await expect(popup(page).locator('[title^="Environment:"]')).toHaveCount(0);
  });
});

test.describe('a hosted session in a distribution', () => {
  const running = runningDistributions();
  const distribution = running[0];
  test.skip(!onWindows || distribution === undefined, 'needs a Windows backend with a running distribution');

  const fakeDir = path.posix.dirname(E2E_WSL_CLAUDE_CLI);
  let project: string;
  /** A second folder: the entry of an ended session stays in the list. */
  let other: string;
  let fixture: string;
  const createdIds: string[] = [];

  test.beforeAll(() => {
    const d = distribution!;
    // The fake writes its arguments, so that the relay folder of the server can be removed at the end.
    const fake = [
      '#!/bin/sh',
      'd=$(dirname "$0")',
      'printf "%s\\n" "$*" > "$d/args-${AI_CLIENT_WINDOWS_SESSION_ID:-none}"',
      'echo "CWD:$(pwd)"',
      "trap 'exit 0' TERM",
      'while :; do sleep 0.2; done',
      '',
    ].join('\n');
    inDistribution(d, `mkdir -p '${fakeDir}' && cat > '${E2E_WSL_CLAUDE_CLI}' <<'FAKE'\n${fake}FAKE\nchmod 755 '${E2E_WSL_CLAUDE_CLI}'`);
    fixture = inDistribution(d, 'mktemp -d /tmp/ai-client-e2e-wsl-project-XXXXXX').trim();
    expect(fixture).toMatch(/^\/tmp\/ai-client-e2e-wsl-project-/);
    project = `${fixture}/demo`;
    other = `${fixture}/other`;
    inDistribution(
      d,
      [
        `mkdir -p '${project}' '${other}' && cd '${project}'`,
        'git init -q -b main',
        "printf 'one\\n' > notes.txt",
        'git add notes.txt',
        'git -c user.name="Ada Lovelace" -c user.email=ada@example.com -c commit.gpgsign=false commit -q -m "First WSL commit"',
        "printf 'two\\n' >> notes.txt",
        "printf 'new\\n' > draft.md",
      ].join(' && '),
    );
  });

  test.afterEach(async ({ request }) => {
    for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  });

  test.afterAll(() => {
    const d = distribution!;
    const relayDirs = inDistribution(d, `cat '${fakeDir}'/args-* 2>/dev/null || true`)
      .split('\n')
      .map((line) => /--settings (\/tmp\/ai-client-hosted-[0-9a-f-]+)\/hook-settings\.json/.exec(line)?.[1])
      .filter((dir): dir is string => dir !== undefined);
    const folders = [fixture, fakeDir, ...relayDirs].filter((folder) => /^\/tmp\/ai-client-[A-Za-z0-9-]+$/.test(folder ?? ''));
    if (folders.length > 0) inDistribution(d, `rm -rf ${folders.map((folder) => `'${folder}'`).join(' ')}`);
    expect(runningDistributions()).toEqual(running);
  });

  async function startInDistribution(page: Page, request: APIRequestContext, folder: string): Promise<void> {
    const response = await request.post('/api/sessions', { data: { path: folder, environment: distribution } });
    expect(response.status()).toBe(201);
    createdIds.push(((await response.json()) as { id: string }).id);
    await page.goto('/');
    await entry(page, folder).getByTitle(folder, { exact: true }).click();
    await expect(page.locator('.main-view:not(.is-leaving) .xterm-rows')).toContainText(`CWD:${folder}`);
  }

  // plan-windows_native/REQ-79: human acceptance scenario "The git explorer of an Ubuntu project shows the git of Ubuntu"
  test('the git explorer shows the changes and the history that git shows in the distribution', async ({ page, request }) => {
    await startInDistribution(page, request, project);
    await mainArea(page).locator('.session-header').getByRole('button', { name: 'Git Explorer', exact: true }).click();
    await expect(explorer(page)).toBeVisible();
    await expect(explorerTab(page, 'Changes')).toHaveAttribute('aria-selected', 'true');
    await expect(explorer(page)).toContainText('notes.txt');
    await expect(explorer(page)).toContainText('draft.md');
    await explorerTab(page, 'History').click();
    await expect(commitRows(page)).toHaveCount(1);
    await expect(commitRows(page).first()).toContainText('First WSL commit');
    await expect(commitRows(page).first()).toContainText('Ada Lovelace');
    await commitRows(page).first().click();
    await expect(changedFiles(page).filter({ hasText: 'notes.txt' })).toContainText('Added');
    expect(runningDistributions()).toEqual(running);
  });

  // plan-windows_native/REQ-80, REQ-81: human acceptance scenario "The Processes section shows the sessions in the distributions"
  test('Processes marks the session with its distribution; Terminate ends it as a stop from the list', async ({ page, request }) => {
    await startInDistribution(page, request, other);
    await openProcesses(page);
    const row = rows(page).filter({ hasText: other });
    await expect(row).toHaveCount(1, { timeout: 30_000 });
    await expect(row).toContainText('Claude session');
    await expect(environmentMark(page, row, distribution!)).toHaveText(distribution!);

    await row.getByRole('button', { name: 'Terminate', exact: true }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Terminate the Process?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Terminate', exact: true }).click();
    await expect(rows(page).filter({ hasText: other })).toHaveCount(0, { timeout: 30_000 });
    await popup(page).getByRole('button', { name: 'Close', exact: true }).click();
    await expect(entry(page, other)).toContainText(/ended/i, { timeout: 30_000 });
  });
});
