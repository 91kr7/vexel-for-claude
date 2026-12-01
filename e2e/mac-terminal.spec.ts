// e2e of plan-macos_support, batch mac-terminal: the terminal and the text fields in a page that reports macOS, on any machine.
// The keys go through CDP as Chrome on macOS sends them: Option with the character of the layout, and Cmd with the editing
// command that macOS binds to it (copy, paste, …). The fake CLI echoes each input chunk as `IN:<hex>`, each line as `LINE:<text>`.
import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Page, expect, test } from '@playwright/test';
import { reportMacPlatform } from './client-keys';

const SITE = 'https://example.test';
const PLAIN = `${SITE}/plain/page`;

let projectsRoot: string;
const createdIds: string[] = [];

test.beforeAll(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-mac-terminal-')));
});

test.beforeEach(async ({ page }) => {
  await reportMacPlatform(page);
});

test.afterEach(async ({ request }) => {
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

/** Opens a new hosted session and waits for the fake CLI. */
async function openSession(page: Page, request: APIRequestContext, name: string): Promise<string> {
  const folder = path.join(await mkdtemp(path.join(projectsRoot, 't-')), name);
  await mkdir(folder);
  const response = await request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  createdIds.push(((await response.json()) as { id: string }).id);
  await page.goto('/');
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

interface MacKey {
  key: string;
  code: string;
  keyCode: number;
  /** CDP modifier mask: Alt 1, Ctrl 2, Meta 4, Shift 8. */
  modifiers: number;
  text?: string;
  /** The editing command macOS binds to the key, run by the page unless the keydown is cancelled. */
  command?: string;
}

const ALT = 1;
const META = 4;
const SHIFT = 8;

/** Presses one key as Chrome on macOS delivers it, on the focused element. */
async function pressMacKey(page: Page, { key, code, keyCode, modifiers, text, command }: MacKey): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const common = { key, code, windowsVirtualKeyCode: keyCode, modifiers };
  await cdp.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...common, text, unmodifiedText: text, commands: command ? [command] : [] });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
  await cdp.detach();
}

const cmd = (letter: 'a' | 'c' | 'v' | 'x' | 'z', command: string): MacKey => ({
  key: letter,
  code: `Key${letter.toUpperCase()}`,
  keyCode: letter.toUpperCase().charCodeAt(0),
  modifiers: META,
  command,
});
const CMD_A = cmd('a', 'selectAll');
const CMD_C = cmd('c', 'copy');
const CMD_V = cmd('v', 'paste');
const CMD_X = cmd('x', 'cut');
const CMD_Z = cmd('z', 'undo');

/** Stale user keys from before the Mac rules: two rows on ⌘C and ⌘V. */
async function storeStaleUserKeys(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem(
      'ai-client.shortcuts',
      JSON.stringify({
        'new-session': { code: 'KeyC', modifiers: ['Meta'], character: 'c' },
        'resume-history': { code: 'KeyV', modifiers: ['Meta'], character: 'v' },
      }),
    );
  });
}

const readClipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

/** No dialog opened by a stale user key, and no command took the key. */
async function expectNoDialog(page: Page): Promise<void> {
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

// plan-macos_support/REQ-59 — scenario "The user types in the terminal on the Mac"
test('Ctrl keys reach the CLI as control characters, Ctrl+C included while the CLI works', async ({ page, request }) => {
  await openSession(page, request, 'mac-ctrl');
  await page.keyboard.type('WORK');
  await page.keyboard.press('Enter');
  await expect(terminal(page)).toContainText('TICK1');

  await page.keyboard.press('Control+KeyC');
  await expect(terminal(page)).toContainText(`IN:${hex('\x03')}`);
  await page.keyboard.press('Control+KeyR');
  await expect(terminal(page)).toContainText(`IN:${hex('\x12')}`);
  await page.keyboard.press('Control+KeyD');
  await expect(terminal(page)).toContainText(`IN:${hex('\x04')}`);
});

// plan-macos_support/REQ-60 — scenario "The user types in the terminal on the Mac" (Italian layout)
test('Option with a key types the character of the layout, with no Meta prefix', async ({ page, request }) => {
  await openSession(page, request, 'mac-option');
  const italian: MacKey[] = [
    { key: '@', code: 'Semicolon', keyCode: 186, modifiers: ALT, text: '@' },
    { key: '#', code: 'Quote', keyCode: 222, modifiers: ALT, text: '#' },
    { key: '[', code: 'BracketLeft', keyCode: 219, modifiers: ALT, text: '[' },
    { key: ']', code: 'BracketRight', keyCode: 221, modifiers: ALT, text: ']' },
    { key: '{', code: 'BracketLeft', keyCode: 219, modifiers: ALT | SHIFT, text: '{' },
    { key: '}', code: 'BracketRight', keyCode: 221, modifiers: ALT | SHIFT, text: '}' },
  ];
  for (const key of italian) await pressMacKey(page, key);
  await page.keyboard.press('Enter');

  await expect(terminal(page)).toContainText('LINE:@#[]{}');
  expect(await received(page)).toBe(hex('@#[]{}\r'));
});

// plan-macos_support/REQ-61, REQ-62 — scenario "Copy and paste with Cmd", with stale user keys on ⌘C and ⌘V
test('⌘C copies the terminal selection, and ⌘V pastes it in "Session Name" and in the terminal', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await storeStaleUserKeys(page);
  const folder = await openSession(page, request, 'mac-copy');
  await page.keyboard.type('PASTE');
  await page.keyboard.press('Enter');
  await expect(terminal(page)).toContainText('PASTE-ON');

  const word = await cell(page, 'PASTE-ON', 2);
  await page.mouse.dblclick(word.x, word.y);
  await expect(page.locator('.main-view:not(.is-leaving) .xterm-selection > div').first()).toBeAttached();
  await expect(terminalInput(page)).toBeFocused();
  await pressMacKey(page, CMD_C);
  await expect.poll(() => readClipboard(page)).toBe('PASTE-ON');
  await expectNoDialog(page);

  await item(page, folder).getByRole('button', { name: 'Rename', exact: true }).click();
  const field = nameField(page, folder);
  await expect(field).toBeFocused();
  await field.fill('');
  await pressMacKey(page, CMD_V);
  await expect(field).toHaveValue('PASTE-ON');
  await expectNoDialog(page);
  await field.press('Escape');
  await expect(field).toHaveCount(0);

  await screen(page).click();
  await expect(terminalInput(page)).toBeFocused();
  await pressMacKey(page, CMD_V);
  // Bracketed paste is on: the paste marks wrap the text.
  await expect(terminal(page)).toContainText(`IN:${hex('\x1b[200~PASTE-ON\x1b[201~')}`);
  await expectNoDialog(page);
  expect(await received(page), 'only the typed line and the paste reached the CLI').toBe(hex('PASTE\r\x1b[200~PASTE-ON\x1b[201~'));
});

// plan-macos_support/REQ-61, REQ-62: ⌘A, ⌘X, ⌘V and ⌘Z edit a text field, also with stale user keys on ⌘C and ⌘V
test('⌘A, ⌘X, ⌘V and ⌘Z select, cut, paste and undo in "Session Name"', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await storeStaleUserKeys(page);
  const folder = await openSession(page, request, 'mac-field');
  await item(page, folder).getByRole('button', { name: 'Rename', exact: true }).click();
  const field = nameField(page, folder);
  await expect(field).toBeFocused();
  await field.fill('');
  await page.keyboard.type('alpha');

  await pressMacKey(page, CMD_A);
  await pressMacKey(page, CMD_X);
  await expect(field).toHaveValue('');
  await expect.poll(() => readClipboard(page)).toBe('alpha');
  await pressMacKey(page, CMD_Z);
  await expect(field).toHaveValue('alpha');
  await pressMacKey(page, CMD_A);
  await pressMacKey(page, CMD_V);
  await expect(field).toHaveValue('alpha');
  await page.keyboard.type('!');
  await pressMacKey(page, CMD_A);
  await pressMacKey(page, CMD_C);
  await expect.poll(() => readClipboard(page)).toBe('alpha!');
  await expectNoDialog(page);
});

// plan-macos_support/REQ-61, REQ-62: in the terminal no Cmd editing key reaches the CLI or runs a client command
test('⌘C, ⌘V, ⌘X, ⌘Z and ⌘A send no key to the CLI and open nothing, with stale user keys on ⌘C and ⌘V', async ({ page, request }) => {
  await storeStaleUserKeys(page);
  await openSession(page, request, 'mac-editing-keys');
  for (const key of [CMD_C, CMD_V, CMD_X, CMD_Z, CMD_A]) await pressMacKey(page, { ...key, command: undefined });
  await page.keyboard.type('q');
  await expect(terminal(page)).toContainText(`IN:${hex('q')}`);

  expect(await received(page)).toBe(hex('q'));
  await expectNoDialog(page);
});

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

async function clickWith(page: Page, modifier: 'Meta' | 'Control', point: { x: number; y: number }): Promise<void> {
  await page.keyboard.down(modifier);
  await page.mouse.click(point.x, point.y);
  await page.keyboard.up(modifier);
}

/** Moves the pointer on `point`, from outside the link, and waits for the hand of a link. */
async function hover(page: Page, point: { x: number; y: number }): Promise<void> {
  await page.mouse.move(point.x, point.y + 40);
  await page.mouse.move(point.x, point.y);
  await expect.poll(() => page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)!).cursor, [point.x, point.y] as const)).toBe('pointer');
}

// plan-macos_support/REQ-64 — scenario "A dropped file and a link on the Mac"
test('⌘+click on a web address opens it in a new tab, and Ctrl+click opens nothing', async ({ page, request }) => {
  await page.context().route(`${SITE}/**`, (route) => route.fulfill({ contentType: 'text/plain', body: 'opened' }));
  await openSession(page, request, 'mac-link');
  await page.keyboard.type('LINKS');
  await page.keyboard.press('Enter');
  await expect(terminal(page)).toContainText('LINKS-DONE');
  const client = page.url();
  const point = await cell(page, 'WEB:', 12);

  await hover(page, point);
  const opened = page.context().waitForEvent('page');
  await clickWith(page, 'Meta', point);
  const tab = await opened;
  await tab.waitForLoadState();
  expect(tab.url()).toBe(PLAIN);
  await tab.close();
  expect(page.url()).toBe(client);

  // Last: on a Mac, Ctrl+click is also the secondary click, which moves the terminal input under the pointer.
  let tabs = 0;
  page.context().on('page', () => (tabs += 1));
  await hover(page, point);
  await clickWith(page, 'Control', point);
  await page.waitForTimeout(1000);
  expect(tabs, 'Ctrl+click opened a tab').toBe(0);
  expect(page.url()).toBe(client);
  await expect(terminal(page)).toContainText('LINKS-DONE');
});
