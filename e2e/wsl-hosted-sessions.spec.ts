// e2e of plan-windows_native, batch wsl-hosted-sessions (REQ-67, REQ-68, REQ-71, REQ-74, REQ-77, REQ-88).
// A Windows backend with a running distribution shows the environment choice; it starts no WSL session here, because the
// e2e server runs no fake Claude Code inside a distribution (the REQ tests in src/server cover that path).
// A Linux or macOS backend keeps the dialogs as they were.
import { execFileSync } from 'node:child_process';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type Page, expect, test } from '@playwright/test';

const onWindows = process.platform === 'win32';

/** The running distributions, by `wsl.exe --list`, which starts none. */
function runningDistributions(): string[] {
  if (!onWindows) return [];
  try {
    const output = execFileSync('wsl.exe', ['--list', '--running', '--quiet'], { windowsHide: true });
    const text = output.length >= 2 && output[1] === 0 ? output.toString('utf16le') : output.toString('utf8');
    return text.replace(/^﻿/, '').split(/\r?\n/).map((line) => line.replace(/\0/g, '').trim()).filter(Boolean).sort();
  } catch {
    return [];
  }
}

const navigation = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const chooser = (page: Page) => page.getByRole('dialog', { name: 'New Claude Code Session' });
const environmentField = (page: Page) => chooser(page).getByRole('combobox', { name: 'Environment' });

async function openChooser(page: Page): Promise<void> {
  await page.goto('/');
  await navigation(page).getByRole('button', { name: 'New Claude Code Session' }).click();
  await expect(chooser(page)).toBeVisible();
}

test.describe('environments on a Windows backend', () => {
  const running = runningDistributions();
  const distribution = running[0];
  test.skip(!onWindows || distribution === undefined, 'needs a Windows backend with a running distribution');

  test('the new session dialog offers Windows first, then the running distribution, and lists its folders by Linux path', async ({ page }) => {
    await openChooser(page);
    const field = environmentField(page);
    await expect(field).toBeVisible();
    await expect(field).toHaveValue('Windows');
    const options = await field.locator('option').allTextContents();
    expect(options[0]?.trim()).toBe('Windows');
    expect(options.some((option) => option.trim().startsWith(distribution!))).toBe(true);

    await field.selectOption(distribution!);
    const pathInput = chooser(page).getByRole('textbox', { name: 'Working Directory Path' });
    await expect(pathInput).toHaveValue(/^\//);
    await pathInput.fill('/mnt/c');
    await pathInput.press('Enter');
    await expect(chooser(page).getByRole('button', { name: 'Users', exact: true })).toBeVisible();
    expect(runningDistributions()).toEqual(running);
  });

  test('a typed \\\\wsl.localhost path selects its distribution', async ({ page }) => {
    await openChooser(page);
    const pathInput = chooser(page).getByRole('textbox', { name: 'Working Directory Path' });
    await pathInput.fill(`\\\\wsl.localhost\\${distribution}\\mnt\\c`);
    await pathInput.press('Enter');
    await expect(environmentField(page)).toHaveValue(distribution!);
    await expect(pathInput).toHaveValue('/mnt/c');
  });

  test('the resume dialog groups the past sessions by environment, Windows first', async ({ page }) => {
    await page.goto('/');
    await navigation(page).getByRole('button', { name: 'Resume' }).click();
    const dialog = page.getByRole('dialog', { name: 'Resume Session' });
    await expect(dialog).toBeVisible();
    const headings = dialog.locator('section.past-session-environment > .section-label');
    if ((await headings.count()) > 0) await expect(headings.first()).toHaveText('Windows');
  });
});

test.describe('dialogs on a Linux or macOS backend', () => {
  test.skip(onWindows, 'Linux and macOS keep the dialogs as they were');

  let folder: string;
  const startedIds: string[] = [];

  test.beforeAll(async () => {
    folder = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-wsl-hosted-')));
  });

  test.afterAll(async ({ request }) => {
    for (const id of startedIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
    await rm(folder, { recursive: true, force: true });
  });

  test('the new session dialog has no Environment field and lists the local folders', async ({ page }) => {
    await openChooser(page);
    await expect(chooser(page).getByText('Working Directory Path')).toBeVisible();
    await expect(environmentField(page)).toHaveCount(0);
    await expect(chooser(page).getByText('Environment', { exact: true })).toHaveCount(0);
  });

  test('the backend has no environment list, refuses an environment query of the past sessions, and ignores the environment of a start', async ({ request }) => {
    expect((await request.get('/api/environments')).status()).toBe(404);
    const past = await request.get('/api/past-sessions?environment=Ubuntu');
    expect(past.status()).toBe(400);
    expect(await past.json()).toEqual({ error: 'invalid_environment' });
    const groups = (await (await request.get('/api/past-sessions')).json()) as Record<string, unknown>[];
    for (const group of groups) {
      expect(group).not.toHaveProperty('environment');
      expect(group).not.toHaveProperty('stopped');
    }

    const started = await request.post('/api/sessions', { data: { path: folder, environment: 'Ubuntu' } });
    expect(started.status()).toBe(201);
    const { id } = (await started.json()) as { id: string };
    startedIds.push(id);
    const sessions = (await (await request.get('/api/sessions')).json()) as { id: string; folder: string; environment?: string }[];
    const session = sessions.find((entry) => entry.id === id);
    expect(session?.folder).toBe(folder);
    expect(session).not.toHaveProperty('environment');
  });
});
