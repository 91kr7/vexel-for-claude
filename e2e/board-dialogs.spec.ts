// e2e of plan-claude_sessions_client-ui_redesign-material3_mock, batch dialogs, brought to the Studio modal (`#modal-new-session`)
// of plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark.
// The server reads the fixture Claude Code folder E2E_CLAUDE_DIR: the file name matches `claudeDirSpecs` in playwright.config.ts.
/// <reference lib="dom" />
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { E2E_CLAUDE_DIR } from './claude-dir';

type Box = { x: number; y: number; width: number; height: number };

// Rounding of fractional layout sizes.
const TOLERANCE = 1;

let projectsRoot: string;
const startedIds: string[] = [];
const terminals: ChildProcess[] = [];

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeAll(async () => {
  // A short root keeps the sample paths on one line, as the board draws them.
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'bd-')));
});

test.beforeEach(async () => {
  await rm(E2E_CLAUDE_DIR, { recursive: true, force: true });
  await mkdir(path.join(E2E_CLAUDE_DIR, 'projects'), { recursive: true });
});

test.afterEach(async ({ request }) => {
  for (const id of startedIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  for (const terminal of terminals.splice(0)) terminal.kill('SIGKILL');
});

test.afterAll(async () => {
  await rm(E2E_CLAUDE_DIR, { recursive: true, force: true });
  await rm(projectsRoot, { recursive: true, force: true });
});

const railButton = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name, exact: true });
const chooser = (page: Page) => page.getByRole('dialog', { name: 'New Claude Code Session' });
const pathField = (page: Page) => page.getByRole('textbox', { name: 'Working Directory Path', exact: true });
const recents = (page: Page) => chooser(page).getByRole('radiogroup', { name: 'Recent Projects' });
const recent = (page: Page, name: string) => recents(page).getByRole('radio', { name, exact: true });
/** A row of a radio group: a direct child of the group that holds the radio. */
const rowOf = (group: Locator, name: string) => group.locator(':scope > *').filter({ has: group.page().getByRole('radio', { name, exact: true }) });
const history = (page: Page) => page.getByRole('dialog', { name: 'Resume Session' });
const pastSessions = (page: Page) => history(page).getByRole('radiogroup', { name: 'Past Sessions' });
const warning = (page: Page) => page.getByRole('alertdialog', { name: 'Session Running in a Terminal' });
const action = (dialog: Locator, name: string) => dialog.getByRole('button', { name, exact: true });
const loading = (scope: Locator) => scope.getByRole('status').filter({ hasText: 'Loading…' });
const terminal = (page: Page) => page.locator('.xterm-rows');

const isPastSessionsRequest = (url: string, method: string) => new URL(url).pathname === '/api/past-sessions' && method === 'GET';
const isStartRequest = (url: string, method: string) => new URL(url).pathname === '/api/sessions' && method === 'POST';

function record(page: Page, match: (url: string, method: string) => boolean): string[] {
  const urls: string[] = [];
  page.on('request', (r) => {
    if (match(r.url(), r.method())) urls.push(r.url());
  });
  return urls;
}

/** A new folder `<name>` in its own directory, so that tests can reuse the board folder names. */
async function newFolder(name: string): Promise<string> {
  const folder = path.join(await mkdtemp(projectsRoot + path.sep), name);
  await mkdir(folder);
  return folder;
}

/** Writes a session as Claude Code leaves it after a session in the terminal. */
async function pastSession(id: string, folder: string, firstMessage: string, modified: Date): Promise<void> {
  const dir = path.join(E2E_CLAUDE_DIR, 'projects', folder.replaceAll('/', '-'));
  await mkdir(dir, { recursive: true });
  const common = { cwd: folder, sessionId: id, isSidechain: false };
  const lines = [
    { ...common, type: 'user', message: { role: 'user', content: firstMessage } },
    { ...common, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Fatto.' }] } },
  ];
  const file = path.join(dir, `${id}.jsonl`);
  await writeFile(file, lines.map((line) => JSON.stringify(line)).join('\n') + '\n');
  await utimes(file, modified, modified);
}

/** Simulates Claude Code running the session in a terminal: a live process with its `sessions/<pid>.json`. */
async function runInTerminal(sessionId: string): Promise<void> {
  const process = spawn('sleep', ['120'], { stdio: 'ignore' });
  terminals.push(process);
  await mkdir(path.join(E2E_CLAUDE_DIR, 'sessions'), { recursive: true });
  await writeFile(path.join(E2E_CLAUDE_DIR, 'sessions', `${process.pid}.json`), JSON.stringify({ pid: process.pid, sessionId }));
}

/** The "Recent" sample of the board: "billing-api" (latest, two sessions), then "infra-terraform", then "docs-site". */
async function boardRecents(): Promise<{ billing: string; infra: string; docs: string }> {
  const billing = await newFolder('billing-api');
  const infra = await newFolder('infra-terraform');
  const docs = await newFolder('docs-site');
  await pastSession('board-billing-old', billing, 'Sessione più vecchia', new Date('2026-10-01T10:00:00Z'));
  await pastSession('board-docs', docs, 'Aggiorna la guida', new Date('2026-11-01T10:00:00Z'));
  await pastSession('board-infra', infra, 'Aggiungi il modulo VPC', new Date('2026-11-02T10:00:00Z'));
  await pastSession('board-billing', billing, "Aggiungi la validazione dell'IBAN", new Date('2026-11-03T10:00:00Z'));
  return { billing, infra, docs };
}

async function openChooser(page: Page): Promise<void> {
  await railButton(page, 'New Claude Code Session').click();
  await expect(chooser(page)).toBeVisible();
  await expect(pathField(page)).toHaveValue(os.homedir());
  await expect(loading(chooser(page))).toHaveCount(0);
}

async function openHistory(page: Page): Promise<void> {
  await railButton(page, 'Resume').click();
  await expect(history(page)).toBeVisible();
  await expect(loading(history(page))).toHaveCount(0);
}

async function box(locator: Locator): Promise<Box> {
  const b = await locator.boundingBox();
  expect(b, 'element is rendered').not.toBeNull();
  return b!;
}

const bottom = (b: Box) => b.y + b.height;
const near = (actual: number, expected: number, what: string) => expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected}`).toBeLessThanOrEqual(TOLERANCE);

/** Waits for the opening fade and zoom of the dialog (plan-ui_transitions/REQ-1): sizes and colours are measured at rest. */
async function settled(dialog: Locator): Promise<void> {
  await dialog.evaluate((el) =>
    Promise.all(
      (el.closest('.modal-backdrop') ?? el)
        .getAnimations({ subtree: true })
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished),
    ),
  );
}

test.describe('new-session dialog', () => {
  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-44, REQ-45
  test('has the field, "Recent" with each past folder once, most recent first, and "Cancel" and "Start Session"', async ({ page }) => {
    const { billing, infra, docs } = await boardRecents();
    const requests = record(page, isPastSessionsRequest);
    await page.goto('/');
    await openChooser(page);

    await expect(pathField(page)).toBeVisible();
    await expect(chooser(page).getByText('Recent', { exact: true })).toBeVisible();
    const radios = recents(page).getByRole('radio');
    await expect(radios).toHaveCount(3);
    const expected = [
      ['billing-api', billing],
      ['infra-terraform', infra],
      ['docs-site', docs],
    ];
    for (const [index, [name, folder]] of expected.entries()) {
      await expect(radios.nth(index)).toHaveAccessibleName(name!);
      await expect(radios.nth(index)).toHaveAccessibleDescription(folder!);
      await expect(rowOf(recents(page), name!)).toContainText(folder!);
    }
    await expect(action(chooser(page), 'Cancel')).toBeVisible();
    await expect(action(chooser(page), 'Start Session')).toBeVisible();
    await page.waitForTimeout(300);
    expect(requests, 'the dialog asks the past sessions once').toHaveLength(1);
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-45 and gatekeeper decision G4: no maximum, the list scrolls inside the dialog
  test('"Recent" has no maximum, and only the dialog body scrolls', async ({ page }) => {
    const names: string[] = [];
    for (let i = 0; i < 14; i++) {
      const name = `progetto-${String(i).padStart(2, '0')}`;
      names.push(name);
      await pastSession(`board-many-${i}`, await newFolder(name), `Sessione ${i}`, new Date(Date.UTC(2026, 9, 30 - i, 10)));
    }
    await page.goto('/');
    await openChooser(page);

    const radios = recents(page).getByRole('radio');
    await expect(radios).toHaveCount(14);
    for (const [index, name] of names.entries()) await expect(radios.nth(index)).toHaveAccessibleName(name);

    // Dialog "Shows": the backdrop pads the frame by 16 px. Measured once the opening zoom has settled.
    await settled(chooser(page));
    const frame = await box(chooser(page));
    expect(frame.y, 'the frame keeps 16 px above').toBeGreaterThanOrEqual(16 - TOLERANCE);
    expect(bottom(frame), 'the frame keeps 16 px below').toBeLessThanOrEqual(900 - 16 + TOLERANCE);
    const fieldBefore = await box(pathField(page));
    const actionsBefore = await box(action(chooser(page), 'Start Session'));
    expect(bottom(actionsBefore), 'the buttons are inside the viewport').toBeLessThanOrEqual(900);

    await radios.last().scrollIntoViewIfNeeded();

    const last = await box(radios.last());
    expect(last.y, 'the last row shows inside the frame').toBeGreaterThanOrEqual(frame.y);
    expect(bottom(last), 'the last row shows inside the frame').toBeLessThanOrEqual(bottom(frame));
    near((await box(pathField(page))).y, fieldBefore.y, 'the field does not scroll');
    near((await box(action(chooser(page), 'Start Session'))).y, actionsBefore.y, 'the buttons do not scroll');
    expect(await page.evaluate(() => window.scrollY), 'the page does not scroll').toBe(0);
  });

  // FolderChooser: with no past session, no "Recent"; the dialog still works
  test('with no past session there is no "Recent", and the folder browser works', async ({ page }) => {
    await page.goto('/');
    await openChooser(page);

    await expect(chooser(page).getByText('Recent', { exact: true })).toHaveCount(0);
    await expect(chooser(page).getByRole('radiogroup')).toHaveCount(0);
    await expect(chooser(page).getByText('Folders', { exact: true })).toBeVisible();
    await expect(action(chooser(page), '..')).toBeVisible();
  });

  // FolderChooser: a failed PastSessionListRoute hides "Recent" and shows no error
  test('when the past sessions do not load there is no "Recent" and no error', async ({ page }) => {
    await page.route('**/api/past-sessions', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"internal"}' }));
    await page.goto('/');
    await openChooser(page);
    await page.waitForTimeout(300);

    await expect(chooser(page).getByText('Recent', { exact: true })).toHaveCount(0);
    await expect(chooser(page).getByRole('radiogroup')).toHaveCount(0);
    await expect(chooser(page).getByRole('alert')).toHaveCount(0);
    await expect(action(chooser(page), '..')).toBeVisible();
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-46: the field fills at once, the row is checked, then the listing follows
  test('choosing a recent folder fills the field at once, checks its row and lists that folder', async ({ page }) => {
    const { billing, infra, docs } = await boardRecents();
    await mkdir(path.join(infra, 'modules'));
    await page.goto('/');
    await openChooser(page);
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(
      (url) => url.pathname === '/api/folders',
      async (route) => {
        await held;
        await route.continue();
      },
    );

    await rowOf(recents(page), 'infra-terraform').getByText('infra-terraform', { exact: true }).click();

    await expect(pathField(page)).toHaveValue(infra);
    await expect(recent(page, 'infra-terraform')).toBeChecked();
    await expect(recent(page, 'billing-api')).not.toBeChecked();
    await expect(recent(page, 'docs-site')).not.toBeChecked();
    release();
    await expect(action(chooser(page), 'modules')).toBeVisible();
    await expect(pathField(page)).toHaveValue(infra);

    await recent(page, 'infra-terraform').focus();
    await page.keyboard.press('ArrowDown');
    await expect(recent(page, 'docs-site')).toBeChecked();
    await expect(pathField(page)).toHaveValue(docs);

    await pathField(page).fill(`${billing} `);
    await expect(recent(page, 'billing-api'), 'the row of the trimmed field text is checked').toBeChecked();
    await expect(recent(page, 'docs-site')).not.toBeChecked();
  });

  // FolderChooser: Enter on a "Recent" radio is "Start Session"
  test('Enter on a recent folder starts the session in that folder', async ({ page }) => {
    const { infra } = await boardRecents();
    const starts = record(page, isStartRequest);
    await page.goto('/');
    await openChooser(page);
    await recent(page, 'infra-terraform').click();
    await expect(pathField(page)).toHaveValue(infra);
    await expect(loading(chooser(page))).toHaveCount(0);

    const started = page.waitForResponse((r) => isStartRequest(r.url(), r.request().method()));
    await recent(page, 'infra-terraform').press('Enter');
    const response = await started;
    expect(response.status()).toBe(201);
    expect(response.request().postDataJSON()).toEqual({ path: infra });
    startedIds.push(((await response.json()) as { id: string }).id);

    await expect(chooser(page)).toBeHidden();
    await expect(terminal(page)).toContainText(`CWD:${infra}`);
    expect(starts).toHaveLength(1);
  });

  // FolderChooser rule and gatekeeper decision: a recent folder that no longer exists stays in the field, with "The folder does not exist."
  test('a recent folder that no longer exists stays in the field and shows "The folder does not exist."', async ({ page }) => {
    const { docs } = await boardRecents();
    await page.goto('/');
    await openChooser(page);
    await rm(docs, { recursive: true });

    await recent(page, 'docs-site').click();

    await expect(chooser(page).getByRole('alert')).toHaveText('The folder does not exist.');
    await expect(pathField(page)).toHaveValue(docs);
    await expect(recent(page, 'docs-site')).toBeChecked();
    await expect(chooser(page)).toBeVisible();
  });

  // Dialog: a radio group is one Tab stop, the checked radio or any radio when none is checked
  test('Tab enters "Recent" once and leaves it with the next Tab, both with and without a checked row', async ({ page }) => {
    await boardRecents();
    await page.goto('/');
    await openChooser(page);
    const radioInGroup = () => recents(page).evaluate((group) => group.contains(document.activeElement) && document.activeElement?.getAttribute('type') === 'radio');

    await expect(pathField(page)).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await radioInGroup(), 'with no checked row, Tab from the field lands on a radio').toBe(true);
    await page.keyboard.press('Tab');
    expect(await radioInGroup(), 'the next Tab leaves the group').toBe(false);
    expect(await chooser(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);

    await recent(page, 'infra-terraform').click();
    await expect(loading(chooser(page))).toHaveCount(0);
    await pathField(page).focus();
    await page.keyboard.press('Tab');
    await expect(recent(page, 'infra-terraform'), 'Tab lands on the checked radio').toBeFocused();
    await page.keyboard.press('Tab');
    expect(await radioInGroup(), 'the next Tab leaves the group').toBe(false);
    await page.keyboard.press('Shift+Tab');
    await expect(recent(page, 'infra-terraform'), 'Shift+Tab comes back to the checked radio').toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(pathField(page)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(action(chooser(page), 'Close (Esc)'), 'Shift+Tab from the field reaches the close button, the first stop').toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(action(chooser(page), 'Start Session'), 'Shift+Tab from the first stop wraps to the last').toBeFocused();
    await page.keyboard.press('Tab');
    await expect(action(chooser(page), 'Close (Esc)'), 'Tab from the last stop wraps to the first').toBeFocused();
    await page.keyboard.press('Tab');
    await expect(pathField(page)).toBeFocused();
  });
});

test.describe('resume history and running-elsewhere warning', () => {
  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-8, REQ-12, REQ-47 — the past sessions by folder
  test('the resume history has one radio row per past session under the path of its folder', async ({ page }) => {
    const billing = await newFolder('billing-api');
    const docs = await newFolder('docs-site');
    await pastSession('board-history-1', billing, "Aggiungi la validazione dell'IBAN", new Date('2026-11-03T10:00:00Z'));
    await pastSession('board-history-2', billing, 'Correggi il calcolo delle commissioni', new Date('2026-11-02T10:00:00Z'));
    await pastSession('board-history-3', docs, 'Aggiorna la guida', new Date('2026-11-01T10:00:00Z'));
    await runInTerminal('board-history-3');
    await page.goto('/');
    await openHistory(page);
    await page.mouse.move(0, 0);

    await expect(history(page), 'no description').toHaveAccessibleDescription('');

    await expect(pastSessions(page)).toBeVisible();
    const sections = pastSessions(page).getByRole('region');
    await expect(sections).toHaveCount(2);
    await expect(sections.nth(0)).toHaveAccessibleName(billing);
    await expect(sections.nth(1)).toHaveAccessibleName(docs);
    const radios = pastSessions(page).getByRole('radio');
    await expect(radios).toHaveCount(3);
    await expect(pastSessions(page).getByRole('radio', { checked: true })).toHaveCount(0);
    const first = history(page).getByRole('radio', { name: "Aggiungi la validazione dell'IBAN", exact: true });
    await expect(first).toHaveAccessibleDescription(/03\/11\/2026/);
    await first.click();
    await expect(first).toBeChecked();
    const running = history(page).getByRole('radio', { name: 'Aggiorna la guida', exact: true });
    await expect(running).toHaveAccessibleDescription(/Running in a terminal/);
    const chip = history(page).getByText('Running in a terminal', { exact: true });
    await expect(chip).toBeVisible();
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-49 — the running-elsewhere warning
  test('the running-elsewhere warning says the risk and has the focus on "Cancel"', async ({ page }) => {
    const folder = await newFolder('billing-api');
    await pastSession('board-warning', folder, 'Sessione nel terminale', new Date('2026-11-03T10:00:00Z'));
    await runInTerminal('board-warning');
    await page.goto('/');
    await openHistory(page);
    await history(page).getByRole('radio', { name: 'Sessione nel terminale', exact: true }).click();

    await action(history(page), 'Resume').click();

    await expect(warning(page)).toBeVisible();
    await expect(action(warning(page), 'Cancel')).toBeFocused();
    await expect(warning(page)).toHaveAccessibleDescription(
      'This session is still running in another terminal. If you resume it here too, the two instances can damage the conversation.',
    );
  });
});
