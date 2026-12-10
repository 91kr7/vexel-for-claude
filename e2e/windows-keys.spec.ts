// e2e of plan-windows_native, batch windows-keys, in the browser: the keys, the terminal and the dropped paths of a page served by
// a Windows backend. A routed signal stands in for that backend on any machine, and the page reports Windows as its platform.
// AltGr goes through CDP as Chrome on Windows sends it: Ctrl+Alt with the character of the layout. The fake CLI echoes each input
// chunk as `IN:<hex>` and each line as `LINE:<text>`.
import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { settingsPopup } from './settings';

const SIGNAL = '/api/backend-platform.js';
const EDITING = 'Press new keys, Esc to cancel';
const PROMPTLY = { timeout: 15_000 };
/** Path of each dropped file, by file name, as File Explorer gives it. */
const WINDOWS_PATHS: Record<string, string> = {
  'plan.md': 'C:\\Users\\me\\My Docs\\plan.md',
  'notes.txt': 'C:\\Users\\me\\notes.txt',
};

let projectsRoot: string;
const createdIds: string[] = [];

test.beforeAll(async () => {
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-windows-keys-')));
});

test.beforeEach(async ({ page }) => {
  await page.route(`**${SIGNAL}`, (route) =>
    route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' },
      body: `document.documentElement.setAttribute('data-backend-platform', 'windows');\n`,
    }),
  );
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Win32', configurable: true });
    Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => ({ platform: 'Windows', brands: [], mobile: false }), configurable: true });
  });
});

test.afterEach(async ({ page, request }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
});

const hex = (text: string) => Buffer.from(text, 'utf8').toString('hex');
const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const byFolder = (page: Page, folder: string) => page.getByTitle(folder, { exact: true });
const entry = (page: Page, folder: string) => list(page).getByRole('button').filter({ has: byFolder(page, folder) });
const item = (page: Page, folder: string) => list(page).getByRole('listitem').filter({ has: byFolder(page, folder) });
const nameField = (page: Page, folder: string) => item(page, folder).getByRole('textbox', { name: 'Session Name', exact: true });
const terminal = (page: Page) => page.locator('.main-view:not(.is-leaving) .xterm-rows');
const terminalInput = (page: Page) => page.locator('.main-view:not(.is-leaving) .xterm-helper-textarea');
const screen = (page: Page) => page.locator('.main-view:not(.is-leaving) .xterm-screen');
const searchBox = (page: Page) => page.getByRole('search', { name: 'Terminal search' });
const readClipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const writeClipboard = (page: Page, text: string) => page.evaluate((value) => navigator.clipboard.writeText(value), text);

/** Opens a new hosted session and waits for the fake CLI. */
async function openSession(page: Page, request: APIRequestContext, name: string): Promise<string> {
  const folder = path.join(await mkdtemp(path.join(projectsRoot, 't-')), name);
  await mkdir(folder);
  const response = await request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  createdIds.push(((await response.json()) as { id: string }).id);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-backend-platform', 'windows');
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
  await expect(terminal(page)).toContainText('READY');
  await screen(page).click();
  await expect(terminalInput(page)).toBeFocused();
  return folder;
}

/** Everything the CLI received, as hex: the `IN:` chunks joined, so that the pty may split or join them. */
const received = (page: Page) =>
  terminal(page).evaluate((element) =>
    [...element.children]
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((row) => row.textContent?.trim() ?? '')
      .filter((row) => row.startsWith('IN:'))
      .map((row) => row.slice('IN:'.length))
      .join(''),
  );

interface LayoutKey {
  key: string;
  code: string;
  keyCode: number;
  /** CDP modifier mask: Alt 1, Ctrl 2, Meta 4, Shift 8. */
  modifiers: number;
  text: string;
}

const ALT = 1;
const CTRL = 2;
const SHIFT = 8;
const ALT_GR = CTRL | ALT;

/** AltGr keys of the Italian layout, as Chrome on Windows reports them. */
const ITALIAN_ALT_GR: LayoutKey[] = [
  { key: '@', code: 'Semicolon', keyCode: 192, modifiers: ALT_GR, text: '@' },
  { key: '#', code: 'Quote', keyCode: 222, modifiers: ALT_GR, text: '#' },
  { key: '[', code: 'BracketLeft', keyCode: 186, modifiers: ALT_GR, text: '[' },
  { key: ']', code: 'BracketRight', keyCode: 187, modifiers: ALT_GR, text: ']' },
  { key: '{', code: 'BracketLeft', keyCode: 186, modifiers: ALT_GR | SHIFT, text: '{' },
  { key: '}', code: 'BracketRight', keyCode: 187, modifiers: ALT_GR | SHIFT, text: '}' },
  // Alt+E alone is the key of "Rename the open session": AltGr+E must type the euro sign and run nothing.
  { key: '€', code: 'KeyE', keyCode: 69, modifiers: ALT_GR, text: '€' },
];
const TYPED = '@#[]{}€';

/** Presses one key as Chrome on Windows delivers it, on the focused element. */
async function pressLayoutKey(page: Page, { key, code, keyCode, modifiers, text }: LayoutKey): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const common = { key, code, windowsVirtualKeyCode: keyCode, modifiers };
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...common, text, unmodifiedText: text });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
  await cdp.detach();
}

async function expectNoDialog(page: Page): Promise<void> {
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Centre of the character `column` (0-based) of the row that starts with `marker`. */
async function cell(page: Page, marker: string, column: number): Promise<{ x: number; y: number }> {
  return terminal(page).evaluate(
    (rows, [marker, column]) => {
      const row = [...rows.children].find((element) => element.textContent?.startsWith(marker as string));
      if (!row) throw new Error(`no row ${marker}`);
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      let offset = column as number;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const length = node.textContent?.length ?? 0;
        if (offset < length) {
          const range = document.createRange();
          range.setStart(node, offset);
          range.setEnd(node, offset + 1);
          const box = range.getBoundingClientRect();
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        }
        offset -= length;
      }
      throw new Error(`no column ${column} in row ${marker}`);
    },
    [marker, column] as const,
  );
}

// plan-windows_native/REQ-50, REQ-57 — scenario "AltGr types the characters of the Italian layout"
test('AltGr types the characters of the Italian layout in the terminal and runs no shortcut', async ({ page, request }) => {
  await openSession(page, request, 'win-altgr-terminal');
  for (const key of ITALIAN_ALT_GR) await pressLayoutKey(page, key);
  await page.keyboard.press('Enter');

  await expect(terminal(page)).toContainText(`LINE:${TYPED}`);
  expect(await received(page), 'only the layout characters and Enter reached the CLI').toBe(hex(`${TYPED}\r`));
  await expectNoDialog(page);
  await expect(searchBox(page)).toHaveCount(0);
});

// plan-windows_native/REQ-50 — scenario "AltGr types the characters of the Italian layout", in the session name field.
// Chromium on Linux inserts no text for a Ctrl+Alt key, so the check is that the client leaves the browser default (typing)
// to every AltGr key and runs nothing; the typed value itself shows only in a browser on Windows.
test('AltGr keys in "Session Name" keep their browser default and run no shortcut', async ({ page, request }) => {
  const folder = await openSession(page, request, 'win-altgr-field');
  await item(page, folder).getByRole('button', { name: 'Rename', exact: true }).click();
  const field = nameField(page, folder);
  await expect(field).toBeFocused();
  await field.fill('draft');
  await page.evaluate(() => {
    const prevented: string[] = [];
    (window as unknown as { prevented: string[] }).prevented = prevented;
    window.addEventListener('keydown', (event) => {
      if (event.defaultPrevented) prevented.push(event.key);
    });
  });
  for (const key of ITALIAN_ALT_GR) await pressLayoutKey(page, key);

  expect(await page.evaluate(() => (window as unknown as { prevented: string[] }).prevented), 'AltGr keys whose typing was prevented').toEqual([]);
  await expect(field).toBeFocused();
  await expectNoDialog(page);
  await field.press('Escape');
});

// plan-windows_native/REQ-54, REQ-55 — scenario "The shortcuts and the Ctrl keys work on Windows"
test('Ctrl+Shift+C copies the terminal selection, and Ctrl+C, Ctrl+V and Ctrl+R reach the CLI as control characters', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openSession(page, request, 'win-copy');
  await page.keyboard.type('PASTE');
  await page.keyboard.press('Enter');
  await expect(terminal(page)).toContainText('PASTE-ON');
  const before = await received(page);

  // With no selection, nothing is copied.
  await writeClipboard(page, 'UNTOUCHED');
  await page.keyboard.press('Control+Shift+KeyC');
  await page.waitForTimeout(300);
  expect(await readClipboard(page)).toBe('UNTOUCHED');

  const word = await cell(page, 'PASTE-ON', 2);
  await page.mouse.dblclick(word.x, word.y);
  await expect(page.locator('.main-view:not(.is-leaving) .xterm-selection > div').first()).toBeAttached();
  await expect(terminalInput(page)).toBeFocused();
  await page.keyboard.press('Control+Shift+KeyC');
  await expect.poll(() => readClipboard(page)).toBe('PASTE-ON');
  await expectNoDialog(page);
  expect(await received(page), 'Ctrl+Shift+C sends nothing to the CLI').toBe(before);

  await page.keyboard.press('Control+KeyC');
  await expect(terminal(page)).toContainText(`IN:${hex('\x03')}`);
  await page.keyboard.press('Control+KeyV');
  await expect(terminal(page)).toContainText(`IN:${hex('\x16')}`);
  await page.keyboard.press('Control+KeyR');
  await expect(terminal(page)).toContainText(`IN:${hex('\x12')}`);
  expect(await received(page), 'Ctrl+V sends its control character, not the clipboard text').toBe(before + hex('\x03\x16\x12'));
});

// plan-windows_native/REQ-55 — scenario "The shortcuts and the Ctrl keys work on Windows"
test('Ctrl+Shift+V pastes the clipboard once, in the paste marks, and an empty clipboard pastes nothing', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openSession(page, request, 'win-paste');
  await page.keyboard.type('PASTE');
  await page.keyboard.press('Enter');
  await expect(terminal(page)).toContainText('PASTE-ON');
  const before = await received(page);

  await writeClipboard(page, '');
  await page.keyboard.press('Control+Shift+KeyV');
  await page.waitForTimeout(500);
  expect(await received(page), 'an empty clipboard pastes nothing').toBe(before);

  await writeClipboard(page, 'from clipboard');
  await page.keyboard.press('Control+Shift+KeyV');
  const paste = hex('\x1b[200~from clipboard\x1b[201~');
  await expect(terminal(page)).toContainText(`IN:${paste}`);
  await page.waitForTimeout(500);
  expect(await received(page), 'the text goes in once').toBe(before + paste);
  await expectNoDialog(page);
});

// plan-windows_native/REQ-48, REQ-57 — scenario "The shortcuts and the Ctrl keys work on Windows" (US layout)
test('Alt+N opens "New Claude Code Session" and Ctrl+Shift+F opens the terminal search, with the Linux keys', async ({ page, request }) => {
  await openSession(page, request, 'win-shortcuts');

  await page.keyboard.press('Control+Shift+KeyF');
  await expect(searchBox(page)).toBeVisible(PROMPTLY);
  await page.keyboard.press('Escape');
  await expect(searchBox(page)).toHaveCount(0);
  await expect(terminalInput(page)).toBeFocused();

  await page.keyboard.press('Alt+KeyN');
  await expect(page.getByRole('dialog', { name: 'New Claude Code Session' })).toBeVisible(PROMPTLY);
  expect(await received(page), 'no shortcut key reached the CLI').toBe('');
});

const shortcutList = (page: Page) => settingsPopup(page).getByRole('region', { name: 'Shortcut List' });
const changeKeys = (page: Page, action: string) => shortcutList(page).getByRole('button', { name: `Change Keys: ${action}`, exact: true });
const row = (page: Page, action: string) =>
  shortcutList(page).locator('li').filter({ has: page.getByRole('button', { name: `Change Keys: ${action}`, exact: true }) });

/** Keys of a row as `[badge]` texts joined like the row shows them, without its buttons and message. */
const keysOf = (locator: Locator) =>
  locator.evaluate((li) => {
    const clone = li.cloneNode(true) as HTMLElement;
    for (const el of clone.querySelectorAll('button, [role="alert"]')) el.remove();
    for (const badge of clone.querySelectorAll('.kbd-badge')) badge.textContent = `[${badge.textContent ?? ''}]`;
    for (const el of clone.querySelectorAll('*')) el.append(' ');
    return (clone.textContent ?? '').replace(/\s+/g, ' ').replace(/\]\s*(\+?)\s*\[/g, ']$1[').trim();
  });

// plan-windows_native/REQ-52, REQ-53 — scenario "The shortcuts setting rejects the Windows keys"
test('"Change Keys" on "New session dialog" rejects Ctrl+Alt+N, Alt+F4 and Win+N with "Used by Windows" and keeps Alt+N', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-backend-platform', 'windows');
  await expect(list(page)).toBeVisible();
  await page.keyboard.press('Alt+KeyS');
  await expect(shortcutList(page)).toBeVisible(PROMPTLY);
  await changeKeys(page, 'New session dialog').click();
  await expect(row(page, 'New session dialog')).toContainText(EDITING);
  const message = row(page, 'New session dialog').getByRole('alert');

  for (const keys of ['Control+Alt+KeyN', 'Alt+F4', 'Meta+KeyN']) {
    await page.keyboard.press(keys);
    await expect(message, keys).toHaveText('Used by Windows');
    await expect(row(page, 'New session dialog')).toContainText(EDITING);
  }
  await expect(settingsPopup(page), 'the rejected keys did not close the popup').toBeVisible();

  await page.keyboard.press('Escape');
  expect(await keysOf(row(page, 'New session dialog'))).toBe('New session dialog [Alt]+[N]');
  expect(await page.evaluate(() => localStorage.getItem('ai-client.shortcuts')), 'nothing saved').toBeNull();
});

async function installDesktopBridge(page: Page): Promise<void> {
  await page.addInitScript((paths) => {
    Object.assign(window, {
      desktopBridge: {
        reportOpenSession: () => {},
        onOpenSession: () => () => {},
        getPathForFile: (file: File) => paths[file.name] ?? '',
      },
    });
  }, WINDOWS_PATHS);
}

/** Dispatches a drop of files made by the page on `target`. Returns whether its default was prevented. */
const drop = (target: Locator, files: string[]) =>
  target.evaluate((element, names) => {
    const transfer = new DataTransfer();
    for (const name of names) transfer.items.add(new File(['x'], name));
    const event = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  }, files);

// plan-windows_native/REQ-56 — scenario "A dropped file inserts its Windows path"
test('a dropped file with a space in its path inserts its Windows path in double quotes', async ({ page, request }) => {
  await installDesktopBridge(page);
  await openSession(page, request, 'win-drop-space');

  expect(await drop(screen(page), ['plan.md'])).toBe(true);

  const pasted = '"C:\\Users\\me\\My Docs\\plan.md" ';
  await expect(terminal(page)).toContainText(`IN:${hex(pasted)}`);
  await page.waitForTimeout(500);
  expect(await received(page)).toBe(hex(pasted));
});

// plan-windows_native/REQ-56: a Windows path with no space or special character stays as it is
test('a dropped file with a plain Windows path inserts it with no quotes, after the quoted one', async ({ page, request }) => {
  await installDesktopBridge(page);
  await openSession(page, request, 'win-drop-plain');

  expect(await drop(screen(page), ['plan.md', 'notes.txt'])).toBe(true);

  const pasted = '"C:\\Users\\me\\My Docs\\plan.md" C:\\Users\\me\\notes.txt ';
  await expect(terminal(page)).toContainText(`IN:${hex(pasted)}`);
});
