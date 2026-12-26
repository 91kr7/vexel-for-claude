// e2e of plan-dark_blue_theme, batch window-frame: context pill of the bottom bar and toast.
// The tests write the transcripts that Claude Code would write, so this spec runs in the claude-dir group.
/// <reference lib="dom" />
import { appendFile, mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { E2E_CLAUDE_DIR } from './claude-dir';
import { clientKey } from './client-keys';
import { currentView, settled } from './motion';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

let projectsRoot: string;
const createdIds: string[] = [];
const transcripts: string[] = [];

test.beforeEach(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-window-frame-')));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  for (const file of transcripts.splice(0)) await rm(file, { force: true });
  await rm(projectsRoot, { recursive: true, force: true });
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).locator('.session-entry').filter({ has: page.getByTitle(folder, { exact: true }) });
const footer = (page: Page) => currentView(page).locator('footer');
const contextChip = (page: Page) => footer(page).locator('.session-figure-context');
const contextFill = (page: Page) => contextChip(page).locator('.session-figure-context-fill');
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');
const toast = (page: Page) => page.getByRole('status').filter({ hasText: 'No session needs input' });
const snackbar = (page: Page) => page.getByRole('status').filter({ hasText: 'needs your input' });

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  expect(b, 'element is rendered').not.toBeNull();
  return b!;
}

const near = (actual: number, expected: number, what: string, tolerance: number) =>
  expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected}`).toBeLessThanOrEqual(tolerance);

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

/** An idle hosted session whose transcript holds one response with `context` tokens of context (200k window, Haiku). */
async function hostedWithContext(request: APIRequestContext, folder: string, context: number): Promise<string> {
  const claudeSessionId = crypto.randomUUID();
  const file = path.join(E2E_CLAUDE_DIR, 'projects', folder.replace(/[^A-Za-z0-9]/g, '-'), `${claudeSessionId}.jsonl`);
  await mkdir(path.dirname(file), { recursive: true });
  transcripts.push(file);
  const lines = [
    { type: 'user', isSidechain: false, message: { role: 'user', content: 'Work' } },
    {
      type: 'assistant',
      uuid: crypto.randomUUID(),
      isSidechain: false,
      message: {
        id: `msg_e2e_window_frame_${claudeSessionId}`,
        model: 'claude-haiku-4-5',
        role: 'assistant',
        content: [{ type: 'text', text: 'Done.' }],
        usage: { input_tokens: 2_000, output_tokens: 1_000, cache_creation_input_tokens: 3_000, cache_read_input_tokens: context - 5_000 },
      },
    },
  ];
  await appendFile(file, lines.map((line) => `${JSON.stringify(line)}\n`).join(''));
  const id = await startViaApi(request, folder);
  await postHook(request, id, { hook_event_name: 'UserPromptSubmit', prompt: 'Work', session_id: claudeSessionId });
  await postHook(request, id, { hook_event_name: 'Stop', session_id: claudeSessionId });
  return id;
}

async function openSession(page: Page, folder: string): Promise<void> {
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
  await expect(footer(page)).toBeVisible();
}

test.describe('bottom bar of an open session', () => {
  // plan-dark_blue_theme/REQ-13: the fill follows the percentage, and each usage level has its own colour
  test('the context pill fills in proportion to its percentage, with another colour for each level', async ({ page, request }) => {
    const normal = await newFolder('fill-normal');
    const warning = await newFolder('fill-warning');
    const error = await newFolder('fill-error');
    await hostedWithContext(request, normal, 45_200);
    await hostedWithContext(request, warning, 150_000);
    await hostedWithContext(request, error, 190_000);
    await openPage(page);
    const colours: string[] = [];
    for (const [folder, percent] of [
      [normal, 23],
      [warning, 75],
      [error, 95],
    ] as const) {
      await openSession(page, folder);
      await expect(contextChip(page)).toContainText(`· ${percent}%`);
      await expect(contextFill(page)).toHaveCount(1);
      const chip = await contextChip(page).evaluate((el) => el.clientWidth);
      const fill = (await box(contextFill(page))).width;
      near(fill, (chip * percent) / 100, `${percent}%: fill width`, 1.5);
      colours.push(await contextFill(page).evaluate((el) => getComputedStyle(el).backgroundColor));
      await expect(contextFill(page), 'decorative').toHaveAttribute('aria-hidden', 'true');
    }
    expect(new Set(colours).size, colours.join(', ')).toBe(3);
  });
});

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
    await settled(snackbar(page));

    const t = await box(toast(page));
    const s = await box(snackbar(page));
    expect(t.y + t.height, 'toast above the snackbar').toBeLessThanOrEqual(s.y);
    expect(t.x + t.width, 'toast inside the window').toBeLessThanOrEqual(1280);
  });
});
