// e2e of plan-dark_blue_theme, batch window-frame: the toast.
/// <reference lib="dom" />
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { clientKey } from './client-keys';
import { settled } from './motion';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

let projectsRoot: string;
const createdIds: string[] = [];

test.beforeEach(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-window-frame-')));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  await rm(projectsRoot, { recursive: true, force: true });
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).locator('.session-entry').filter({ has: page.getByTitle(folder, { exact: true }) });
const toast = (page: Page) => page.getByRole('status').filter({ hasText: 'No session needs input' });
const snackbar = (page: Page) => page.getByRole('status').filter({ hasText: 'needs your input' });

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  expect(b, 'element is rendered').not.toBeNull();
  return b!;
}

async function openPage(page: Page): Promise<void> {
  await page.goto('/');
  await expect(list(page)).toBeVisible();
}

/** Shows in the page only the sessions of the running test: other specs start sessions on the same server. */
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

async function newFolder(name: string): Promise<string> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder);
  return folder;
}

async function postHook(request: APIRequestContext, id: string, event: Record<string, string>): Promise<void> {
  expect((await request.post(`/api/sessions/${id}/hook-events`, { data: event })).status()).toBe(204);
}

async function startViaApi(request: APIRequestContext, folder: string): Promise<string> {
  const started = await request.post('/api/sessions', { data: { path: folder } });
  expect(started.status()).toBe(201);
  const { id } = (await started.json()) as { id: string };
  createdIds.push(id);
  return id;
}

test.describe('short-message toast', () => {
  test.beforeEach(async ({ page }) => {
    await showOnlyOwnSessions(page);
  });

  // plan-dark_blue_theme/REQ-15, AppLayout "Shows": above the needs-input snackbar while that shows
  test('while the needs-input snackbar shows, the toast sits above it and never over it', async ({ page, request }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const folder = await newFolder('toast-snackbar');
    const id = await startViaApi(request, folder);
    await openPage(page);
    await expect(entry(page, folder)).toBeVisible();

    await page.keyboard.press(clientKey('Alt+KeyI'));
    await expect(toast(page)).toBeVisible();
    await postHook(request, id, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
    await expect(snackbar(page)).toBeVisible();
    await expect(toast(page), 'the toast still shows').toBeVisible();
    await settled(toast(page));
    await settled(snackbar(page), true);

    const t = await box(toast(page));
    const s = await box(snackbar(page));
    expect(t.y + t.height, 'toast above the snackbar').toBeLessThanOrEqual(s.y);
    expect(t.x + t.width, 'toast inside the window').toBeLessThanOrEqual(1280);
  });
});
