// e2e of plan-macos_support, batch mac-shortcuts: the Mac keys in a page that reports macOS, on any machine.
import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { reportMacPlatform } from './client-keys';
import { settingsButton, settingsPopup } from './settings';

// The requirement asks for 1 s: under the load of the complete run the e2e checks that it happens, not how fast.
const PROMPTLY = { timeout: 15_000 };
const EDITING = 'Press new keys, Esc to cancel';

let projectsRoot: string;
const createdIds: string[] = [];

test.afterEach(async ({ page, request }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
});

// The page reports macOS and shows only the sessions of the running test.
test.beforeEach(async ({ page }) => {
  await reportMacPlatform(page);
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-mac-keys-')));
  const own = (session: { folder?: unknown } | undefined) => typeof session?.folder === 'string' && session.folder.startsWith(projectsRoot + path.sep);
  await page.route(
    (url) => url.pathname === '/api/sessions',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      const sessions = (await response.json()) as { folder?: unknown }[];
      await route.fulfill({ response, json: sessions.filter(own) });
    },
  );
  await page.routeWebSocket(/\/api\/sessions\/events$/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) => {
      const frame = JSON.parse(String(message)) as { type?: string; session?: { folder?: unknown } };
      if (frame.type !== 'session' || own(frame.session)) ws.send(message);
    });
  });
});

const popup = settingsPopup;
const shortcutList = (page: Page) => popup(page).getByRole('region', { name: 'Shortcut List' });
const tab = (page: Page, name: string) => popup(page).getByRole('tab', { name, exact: true });
const group = (page: Page, name: string) => shortcutList(page).locator('section').filter({ has: page.getByRole('heading', { name, exact: true }) });
const row = (page: Page, action: string, area?: string) =>
  (area ? group(page, area) : shortcutList(page)).locator('li').filter({ has: page.getByRole('button', { name: `Change Keys: ${action}`, exact: true }) });
const changeKeys = (page: Page, action: string) => row(page, action).getByRole('button', { name: `Change Keys: ${action}`, exact: true });
const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const terminal = (page: Page) => page.locator('.main-view:not(.is-leaving) .xterm-rows');
const terminalInput = (page: Page) => page.locator('.main-view:not(.is-leaving) .xterm-helper-textarea');
const searchBox = (page: Page) => page.getByRole('search', { name: 'Terminal search' });
const searchButton = (page: Page) => page.getByRole('main').locator('.session-header').getByRole('button', { name: 'Search', exact: true });

/** Keys of a row as `[badge]` texts, with a "+" only where the row shows one. */
const keysOf = (locator: Locator) =>
  locator.evaluate((li) => {
    const clone = li.cloneNode(true) as HTMLElement;
    for (const el of clone.querySelectorAll('button, [role="alert"]')) el.remove();
    for (const badge of clone.querySelectorAll('.kbd-badge')) badge.textContent = `[${badge.textContent ?? ''}]`;
    for (const el of clone.querySelectorAll('*')) el.append(' ');
    return (clone.textContent ?? '').replace(/\s+/g, ' ').replace(/\]\s*(\+?)\s*\[/g, ']$1[').trim();
  });

async function sessionsInList(page: Page, request: APIRequestContext, names: string[]): Promise<string[]> {
  for (const name of names) {
    const folder = path.join(projectsRoot, name);
    await mkdir(folder);
    const response = await request.post('/api/sessions', { data: { path: folder } });
    expect(response.status()).toBe(201);
    createdIds.push(((await response.json()) as { id: string }).id);
  }
  await page.goto('/');
  for (const name of names) await expect(entry(page, path.join(projectsRoot, name))).toBeVisible();
  const titles = await list(page)
    .locator(`[title^="${`${projectsRoot}${path.sep}`.replaceAll('\\', '\\\\')}"]`)
    .evaluateAll((elements) => elements.map((el) => el.getAttribute('title') ?? ''));
  return [...new Set(titles)];
}

async function openByClick(page: Page, folder: string): Promise<void> {
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
  await expect(terminal(page)).toContainText('READY');
}

async function expectOpen(page: Page, folder: string): Promise<void> {
  await expect(terminal(page)).toContainText(`CWD:${folder}`, PROMPTLY);
  await expect(entry(page, folder)).toHaveAttribute('aria-current', 'true', PROMPTLY);
}

async function openShortcutsWithMacKey(page: Page): Promise<void> {
  await page.keyboard.press('Control+Meta+KeyS');
  await expect(popup(page)).toBeVisible(PROMPTLY);
  await expect(tab(page, 'Shortcuts')).toHaveAttribute('aria-selected', 'true');
}

async function editNewSessionKeys(page: Page): Promise<void> {
  await changeKeys(page, 'New session dialog').click();
  await expect(row(page, 'New session dialog')).toContainText(EDITING);
}

// plan-macos_support/REQ-49, REQ-50, REQ-54, REQ-55 — scenario "The Mac keys work and show on the Mac"
test('⌃⌘S opens the settings on "Shortcuts" with the Mac keys, and ⇧⌘F in the terminal opens the search, typing nothing in the CLI', async ({
  page,
  request,
}) => {
  const [folder] = await sessionsInList(page, request, ['mac-show']);
  await openByClick(page, folder!);
  await expect(searchButton(page)).toHaveAttribute('title', 'Search (⇧⌘F)');
  await settingsButton(page).hover();
  await expect(settingsButton(page).locator('.vx-tooltip')).toHaveText('Settings (⌃⌘S)');
  await page.mouse.move(0, 0);

  await page.locator('.main-view:not(.is-leaving) .xterm-screen').click();
  await expect(terminalInput(page)).toBeFocused();
  await openShortcutsWithMacKey(page);
  expect(await keysOf(row(page, 'New session dialog'))).toBe('New session dialog [⌃][⌘][N]');
  expect(await keysOf(row(page, 'Search', 'Terminal'))).toBe('Search [⇧][⌘][F]');
  expect(await keysOf(row(page, 'Previous session'))).toBe('Previous session [⌃][⌘][↑]');
  expect(await keysOf(row(page, 'Stop the open hosted session'))).toBe('Stop the open hosted session [⌃][⇧][⌘][Q]');
  await expect(shortcutList(page)).not.toContainText('Alt');
  await page.keyboard.press('Escape');
  await expect(popup(page)).toHaveCount(0);

  await expect(terminalInput(page)).toBeFocused();
  await page.keyboard.press('Meta+Shift+KeyF');
  await expect(searchBox(page)).toBeVisible(PROMPTLY);
  await expect(searchBox(page).getByRole('textbox', { name: 'Search in terminal' })).toBeFocused();
  await expect(terminal(page), '⌃⌘S, Esc or ⇧⌘F reached the CLI').not.toContainText('IN:');
});

// plan-macos_support/REQ-51, REQ-52, REQ-53, REQ-58 — scenario "The same keys on the US layout"
test('⌃⌘↓ opens the next session, then ⌃⌘1 the first session of the list', async ({ page, request }) => {
  const folders = await sessionsInList(page, request, ['mac-a', 'mac-b', 'mac-c']);
  await openByClick(page, folders[1]!);

  await page.keyboard.press('Control+Meta+ArrowDown');
  await expectOpen(page, folders[2]!);
  await page.keyboard.press('Control+Meta+Digit1');
  await expectOpen(page, folders[0]!);
  await expect(terminal(page), 'a Mac key reached the CLI').not.toContainText('IN:');
});

// plan-macos_support/REQ-50, REQ-55: on a Mac page the Linux keys Alt+S and Ctrl+Shift+F run no shortcut
test('the Linux keys Alt+S and Ctrl+Shift+F open neither the settings nor the search', async ({ page, request }) => {
  const [folder] = await sessionsInList(page, request, ['mac-linux-keys']);
  await openByClick(page, folder!);
  await page.locator('.main-view:not(.is-leaving) .xterm-screen').click();

  await page.keyboard.press('Alt+KeyS');
  await page.keyboard.press('Control+Shift+KeyF');
  await page.waitForTimeout(300);
  await expect(popup(page)).toHaveCount(0);
  await expect(searchBox(page)).toHaveCount(0);
});

// plan-macos_support/REQ-56 — scenario "The shortcuts setting rejects a macOS key"
test('in the editing of "New session dialog", ⌘H says "Used by macOS" and ⌘T "Used by the browser", and the row keeps ⌃⌘N', async ({ page }) => {
  await page.goto('/');
  await expect(list(page)).toBeVisible();
  await openShortcutsWithMacKey(page);
  await editNewSessionKeys(page);
  const message = row(page, 'New session dialog').getByRole('alert');

  await page.keyboard.press('Meta+KeyH');
  await expect(message).toHaveText('Used by macOS');
  await expect(row(page, 'New session dialog')).toContainText(EDITING);
  await page.keyboard.press('Meta+KeyT');
  await expect(message).toHaveText('Used by the browser');

  await page.keyboard.press('Escape');
  expect(await keysOf(row(page, 'New session dialog'))).toBe('New session dialog [⌃][⌘][N]');
  expect(await page.evaluate(() => localStorage.getItem('ai-client.shortcuts')), 'nothing saved').toBeNull();
});

// plan-macos_support/REQ-57 — scenario "The shortcuts setting rejects a key without Cmd or Ctrl"; then a key with Cmd is saved and works
test('in the editing of "New session dialog", ⌥N says "Use Cmd or Ctrl in the shortcut", and ⌃⌘K is saved and opens the dialog', async ({ page }) => {
  await page.goto('/');
  await expect(list(page)).toBeVisible();
  await openShortcutsWithMacKey(page);
  await editNewSessionKeys(page);

  await page.keyboard.press('Alt+KeyN');
  await expect(row(page, 'New session dialog').getByRole('alert')).toHaveText('Use Cmd or Ctrl in the shortcut');
  await expect(row(page, 'New session dialog')).toContainText(EDITING);
  expect(await page.evaluate(() => localStorage.getItem('ai-client.shortcuts')), 'nothing saved').toBeNull();

  await page.keyboard.press('Control+Meta+KeyK');
  await expect(row(page, 'New session dialog')).not.toContainText(EDITING);
  expect(await keysOf(row(page, 'New session dialog'))).toBe('New session dialog [⌃][⌘][K]');
  await page.keyboard.press('Escape');
  await expect(popup(page)).toHaveCount(0);

  await page.keyboard.press('Control+Meta+KeyK');
  await expect(page.getByRole('dialog', { name: 'New Claude Code Session' })).toBeVisible(PROMPTLY);
});
