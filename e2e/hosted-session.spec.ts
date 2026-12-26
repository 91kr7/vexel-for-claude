// e2e of plan-claude_sessions_client-ui_redesign-material3_mock, batch hosted-session, brought to the Studio subbar and terminal panel
// of plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark, and to the footer of plan-session_list_width.
import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { clientKey } from './client-keys';
import { currentView, settled } from './motion';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

type Box = { x: number; y: number; width: number; height: number };

// Rounding of fractional layout sizes.
const TOLERANCE = 1;

let projectsRoot: string;
const createdIds: string[] = [];

test.beforeAll(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-hosted-')));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const mainArea = (page: Page) => page.getByRole('main');
const header = (page: Page) => mainArea(page).locator('header');
const panel = (page: Page) => mainArea(page).getByRole('region', { name: /^Terminal/ });
const footer = (page: Page) => currentView(page).locator('footer');
const zoomControls = (page: Page) => page.getByRole('group', { name: 'Terminal text size' });
const statePill = (page: Page, name: string) => header(page).getByText(name, { exact: true });
const snackbar = (page: Page) => page.getByRole('status').filter({ hasText: 'needs your input' });
const terminal = (page: Page) => page.locator('.xterm-rows');
const terminalInput = (page: Page) => page.locator('.xterm-helper-textarea');
const button = (page: Page, name: string) => header(page).getByRole('button', { name, exact: true });

/** Shows in the page only the sessions of this file: other tests start sessions on the same server at the same time. */
async function showOnlyOwnSessions(page: Page): Promise<void> {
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
}

/** A new folder `<name>` in its own directory, so that tests can reuse the board folder names. */
async function newFolder(name: string): Promise<string> {
  const folder = path.join(await mkdtemp(path.join(projectsRoot, 't-')), name);
  await mkdir(folder);
  return folder;
}

async function startViaApi(request: APIRequestContext, folder: string): Promise<string> {
  const response = await request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  const { id } = (await response.json()) as { id: string };
  createdIds.push(id);
  return id;
}

async function postHook(request: APIRequestContext, id: string, event: Record<string, string>): Promise<void> {
  const response = await request.post(`/api/sessions/${id}/hook-events`, { data: event });
  expect(response.status()).toBe(204);
}

async function openFromList(page: Page, folder: string): Promise<void> {
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
}

async function box(locator: Locator): Promise<Box> {
  const b = await locator.boundingBox();
  expect(b, 'element is rendered').not.toBeNull();
  return b!;
}

const near = (actual: number, expected: number, what: string) => expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected}`).toBeLessThanOrEqual(TOLERANCE);

/** Whether the terminal panel draws a focus mark: it has no shadow of its own. */
const showsRing = (target: Locator) => target.evaluate((el) => getComputedStyle(el).boxShadow !== 'none');

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-30 — scenario "The user interrupts Claude's turn from the header"
test('"Interrupt" on a working session sends Esc to the terminal and gives it the focus', async ({ page, request }) => {
  const folder = await newFolder('turno-in-corso');
  await startViaApi(request, folder);
  await page.goto('/');
  await openFromList(page, folder);
  await page.locator('.xterm-screen').click();
  await page.keyboard.type('WORK');
  await page.keyboard.press('Enter');
  await expect(statePill(page, 'Running')).toBeVisible();
  await expect(terminal(page)).toContainText('TICK1');

  await button(page, 'Interrupt').click();

  await expect(terminal(page)).toContainText('IN:1b');
  await expect(terminalInput(page)).toBeFocused();
  await page.keyboard.type('z');
  await expect(terminal(page)).toContainText('IN:7a');
});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-31 — scenario "The user sees no stop actions on an ended session"
test('a session whose process has ended shows its header without "Interrupt"', async ({ page, request }) => {
  const folder = await newFolder('finita');
  await startViaApi(request, folder);
  await page.goto('/');
  await openFromList(page, folder);
  await expect(button(page, 'Interrupt')).toBeVisible();
  await page.locator('.xterm-screen').click();
  await page.keyboard.type('/exit');
  await page.keyboard.press('Enter');

  await expect(statePill(page, 'Ended')).toBeVisible();
  await expect(header(page).getByRole('heading', { level: 2 })).toHaveText('finita');
  await expect(header(page).getByRole('button', { name: 'Interrupt' })).toHaveCount(0);});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-32, plan-dark_blue_theme/REQ-27; SessionView: the panel shows the focus ring while the terminal has the focus
test('the terminal panel shows the focus ring only while the terminal has the keyboard focus', async ({ page, request }) => {
  await showOnlyOwnSessions(page);
  const folder = await newFolder('anello');
  await startViaApi(request, folder);
  await page.goto('/');
  await openFromList(page, folder);
  await page.locator('.xterm-screen').click();
  await expect(terminalInput(page)).toBeFocused();
  await expect.poll(() => showsRing(panel(page))).toBe(true);

  await page.keyboard.press(clientKey('Control+Shift+L'));
  await expect(entry(page, folder)).toBeFocused();
  await expect.poll(() => showsRing(panel(page))).toBe(false);
});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-33, plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-42,
// plan-session_list_width/REQ-28: Ctrl+Shift+L works with no hint, and the snackbar never resizes the panel
test('Ctrl+Shift+L moves the focus to the list, and the snackbar outside the footer does not change the panel size', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await showOnlyOwnSessions(page);
  const folder = await newFolder('suggerimento');
  await startViaApi(request, folder);
  const waitingId = await startViaApi(request, await newFolder('attende-input'));
  await page.goto('/');
  await openFromList(page, folder);
  await expect(footer(page)).toBeVisible();
  await expect(footer(page)).not.toContainText('Ctrl');
  const before = await box(panel(page));

  await postHook(request, waitingId, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
  await expect(snackbar(page)).toBeVisible();
  await expect(footer(page).getByRole('status')).toHaveCount(0);
  expect(await box(panel(page))).toEqual(before);

  await page.locator('.xterm-screen').click();
  await page.keyboard.press(clientKey('Control+Shift+L'));
  await expect(entry(page, folder)).toBeFocused();
});

// NeedsInputSnackbar "Rules": at 1280 px a long folder name wraps inside the window minus 40 px; SessionFooter: the end is never cut
test('at 1280 px a long snackbar wraps within the window minus 40 px, and the footer controls stay whole', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await showOnlyOwnSessions(page);
  const folder = await newFolder('stretta');
  await startViaApi(request, folder);
  const waitingId = await startViaApi(request, await newFolder(`progetto-${'con-un-nome-molto-lungo-'.repeat(5)}fine`));
  await page.goto('/');
  await openFromList(page, folder);
  await postHook(request, waitingId, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
  await expect(snackbar(page)).toBeVisible();
  await settled(snackbar(page));

  const rowBox = await box(footer(page));
  const zoomBox = await box(zoomControls(page));
  expect(zoomBox.x + zoomBox.width, 'zoom controls inside the footer').toBeLessThanOrEqual(rowBox.x + rowBox.width + TOLERANCE);
  expect(await zoomControls(page).evaluate((el) => el.scrollWidth <= el.clientWidth), 'zoom controls not cut').toBe(true);
  const barBox = await box(snackbar(page));
  expect(barBox.width).toBeLessThanOrEqual(1280 - 40 + TOLERANCE);
  expect(barBox.x).toBeGreaterThanOrEqual(20 - TOLERANCE);
  near(1280 - (barBox.x + barBox.width), 20, 'gap to the right edge of the window');
  near(800 - (barBox.y + barBox.height), 20, 'gap to the bottom edge of the window');
  await expect(snackbar(page)).toContainText(`progetto-${'con-un-nome-molto-lungo-'.repeat(5)}fine`);
});

// plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-42: with no session open the snackbar sits 20 px from the bottom right of the window
test('with no session open the snackbar sits 20 px from the bottom right of the window', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await showOnlyOwnSessions(page);
  const waiting = await newFolder('nessuna-aperta');
  const waitingId = await startViaApi(request, waiting);
  await page.goto('/');
  await expect(entry(page, waiting)).toBeVisible();
  await postHook(request, waitingId, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
  await expect(snackbar(page)).toBeVisible();

  await expect(footer(page)).toHaveCount(0);
  await settled(snackbar(page));
  const bar = await box(snackbar(page));
  near(1440 - (bar.x + bar.width), 20, 'gap to the right edge of the window');
  near(900 - (bar.y + bar.height), 20, 'gap to the bottom edge of the window');
});
