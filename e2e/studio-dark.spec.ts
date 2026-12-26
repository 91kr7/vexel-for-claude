// e2e of plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark, batch studio-dark-restyle.
/// <reference lib="dom" />
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, type WebSocketRoute, expect, test } from '@playwright/test';
import { currentView } from './motion';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

type Box = { x: number; y: number; width: number; height: number };

const TOLERANCE = 1;
const CONVERSATION = /\/api\/external-sessions\/[^/]+\/conversation$/;

let projectsRoot: string;
const createdIds: string[] = [];

test.use({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });

test.beforeEach(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-studio-')));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  await rm(projectsRoot, { recursive: true, force: true });
});

const topBar = (page: Page) => page.getByRole('banner');
const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const railButton = (page: Page, name: string) => rail(page).getByRole('button', { name, exact: true });
const panel = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => panel(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const counter = (page: Page) => panel(page).getByRole('status').filter({ hasText: /needs? input/ });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');
const chooser = (page: Page) => page.getByRole('dialog', { name: 'New Claude Code Session' });
const history = (page: Page) => page.getByRole('dialog', { name: 'Resume Session' });
const button = (scope: Locator, name: string) => scope.getByRole('button', { name, exact: true });

/** Shows in the page only the sessions of this test, plus the given external entries. Returns the conversation socket getter. */
async function showOnly(page: Page, externals: object[] = []): Promise<() => Promise<WebSocketRoute>> {
  const own = (session: { folder?: unknown } | undefined) => typeof session?.folder === 'string' && session.folder.startsWith(projectsRoot + path.sep);
  await page.route(
    (url) => url.pathname === '/api/sessions',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      const sessions = (await response.json()) as { folder?: unknown }[];
      await route.fulfill({ response, json: [...sessions.filter(own), ...externals] });
    },
  );
  await page.routeWebSocket(/\/api\/sessions\/events$/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) => {
      const frame = JSON.parse(String(message)) as { type?: string; session?: { folder?: unknown } };
      if (frame.type !== 'session' || own(frame.session)) ws.send(message);
    });
  });
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(CONVERSATION, (ws) => {
    socket = ws;
  });
  return async () => {
    await expect.poll(() => socket !== undefined, { message: 'conversation socket connected' }).toBe(true);
    return socket!;
  };
}

async function newFolder(name: string): Promise<string> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder, { recursive: true });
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

const startWorking = (request: APIRequestContext, id: string) => postHook(request, id, { hook_event_name: 'UserPromptSubmit', prompt: 'esegui i test' });
const askPermission = (request: APIRequestContext, id: string) => postHook(request, id, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });

async function openFromList(page: Page, folder: string): Promise<void> {
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
}

async function box(locator: Locator): Promise<Box> {
  const b = await locator.boundingBox();
  expect(b, 'element is rendered').not.toBeNull();
  return b!;
}

// ---------------------------------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------------------------------
test.describe('page frame', () => {
  // REQ-14, REQ-16, plan-ui_restyle/REQ-2, plan-settings_dialog/REQ-24: logo mark, "Vexel for Claude" and "Plan Usage", nothing else
  test('the top bar shows the "VX" mark, "Vexel for Claude" and only "Plan Usage"', async ({ page }) => {
    await page.goto('/');
    await expect(topBar(page)).toContainText('Vexel');
    await expect(topBar(page)).toContainText('for Claude');
    // plan-usage_limits/REQ-1: the usage button joins the bar; plan-settings_dialog/REQ-16, REQ-24: the switches and the shortcuts button leave it.
    await expect(topBar(page).getByRole('button')).toHaveCount(1);
    await expect(button(topBar(page), 'Keyboard Shortcuts')).toHaveCount(0);
    await expect(button(topBar(page), 'Plan Usage')).toBeVisible();
    await expect(button(topBar(page), 'New Session')).toHaveCount(0);
  });

  // REQ-14: the rail and the list panel no longer show the logo or the brand
  test('the rail and the list panel show no logo and no brand', async ({ page }) => {
    await page.goto('/');
    await expect(rail(page)).not.toContainText('Vexel');
    await expect(panel(page)).not.toContainText('Vexel');
    await expect(rail(page).locator('[role="img"]')).toHaveCount(0);
    await expect(panel(page).getByRole('button', { name: 'New Session' })).toHaveCount(0);
  });

  // REQ-18, plan-unified_ui/REQ-8: a tooltip where no visible text gives the name, and none that repeats a visible name
  test('"New Claude Code Session" shows its name in a tooltip on hover, and "Resume" under its icon', async ({ page }) => {
    await page.goto('/');
    const newSession = railButton(page, 'New Claude Code Session');
    const tooltip = newSession.getByText('New Claude Code Session', { exact: true });
    const opacity = () => tooltip.evaluate((el) => Number(getComputedStyle(el).opacity));
    expect(await opacity(), 'hidden before hover').toBe(0);
    await newSession.hover();
    await expect.poll(opacity).toBe(1);
    const tip = await box(tooltip);
    const btn = await box(newSession);
    expect(tip.x, 'the tooltip does not cover the button').toBeGreaterThan(btn.x + btn.width - TOLERANCE);
    await expect(railButton(page, 'Resume').getByText('Resume', { exact: true })).toHaveCount(1);
    await expect(railButton(page, 'Resume').getByText('Resume', { exact: true })).toBeVisible();
  });

  // REQ-20, REQ-21: the badge and the counter
  test('one session needing input gives a "1" on "Sessions" and "1 needs input" over the list', async ({ page, request }) => {
    await showOnly(page);
    const id = await startViaApi(request, await newFolder('needs-badge'));
    await page.goto('/');
    await expect(entry(page, path.join(projectsRoot, 'needs-badge'))).toBeVisible();
    const sessions = railButton(page, 'Sessions');
    const badge = sessions.getByText('1', { exact: true });
    await expect(badge).toHaveCount(0);

    await askPermission(request, id);
    await expect(badge).toBeVisible();
    await expect(counter(page)).toHaveText('1 needs input');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe('session list', () => {
  // REQ-9, Decisions "Motion": under reduced motion the dots stop
  test('with reduced motion the working dot does not pulse', async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await showOnly(page);
    const folder = await newFolder('reduced-motion');
    await startWorking(request, await startViaApi(request, folder));
    await page.goto('/');
    await expect(entry(page, folder)).toContainText('Running');
    const dot = entry(page, folder).locator('[aria-hidden="true"]').first();
    const animation = await dot.evaluate((el) => {
      const s = getComputedStyle(el);
      return { name: s.animationName, state: s.animationPlayState, duration: s.animationDuration };
    });
    expect(animation.name === 'none' || animation.state === 'paused' || animation.duration === '0s', JSON.stringify(animation)).toBe(true);
  });

  // REQ-8: an external session that waits for the user
  test('an external needs-input row says "External" and what it waits for, with no "Reply"', async ({ page }) => {
    const external = { id: 'ext-studio-3', folder: '/srv/esterni/api', label: 'Aggiorna', state: 'needs_input', waitingTool: 'Edit', lastActivity: new Date().toISOString(), external: true };
    await showOnly(page, [external]);
    await page.goto('/');
    const row = entry(page, external.folder);
    await expect(row.getByText('External', { exact: true })).toBeVisible();
    await expect(button(row, 'Reply')).toHaveCount(0);
    await expect(row).toContainText('Permission for Edit');
  });
});

// ---------------------------------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------------------------------
test.describe('dialogs', () => {
  // REQ-45 — scenario "The new-session dialog uses the Studio modal": the close button closes as "Cancel", the open session stays
  test('a click on the close button closes the new-session dialog and the open session does not change', async ({ page, request }) => {
    await showOnly(page);
    const folder = await newFolder('esc-keeps-open');
    await startViaApi(request, folder);
    await page.goto('/');
    await openFromList(page, folder);
    await railButton(page, 'New Claude Code Session').click();
    await expect(chooser(page)).toBeVisible();
    await button(chooser(page), 'Close (Esc)').click();
    await expect(chooser(page)).toHaveCount(0);
    await expect(entry(page, folder)).toHaveAttribute('aria-current', 'true');
    await expect(terminal(page)).toContainText(`CWD:${folder}`);
  });

  // REQ-45, Dialog "Keyboard": the close button is in the focus trap
  test('Tab from "Start Session" wraps to the close button inside the dialog', async ({ page }) => {
    await page.goto('/');
    await railButton(page, 'New Claude Code Session').click();
    const dialog = chooser(page);
    await button(dialog, 'Start Session').focus();
    await page.keyboard.press('Tab');
    await expect(button(dialog, 'Close (Esc)')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(button(dialog, 'Start Session')).toBeFocused();
  });

  // REQ-45: the close button of the resume dialog closes it too
  test('a click on the close button closes the resume dialog', async ({ page }) => {
    await page.route('**/api/past-sessions', (route) => route.fulfill({ json: [] }));
    await page.goto('/');
    await railButton(page, 'Resume').click();
    await expect(history(page)).toBeVisible();
    await button(history(page), 'Close (Esc)').click();
    await expect(history(page)).toHaveCount(0);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
