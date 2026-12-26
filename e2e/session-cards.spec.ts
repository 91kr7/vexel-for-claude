// e2e of plan-dark_blue_theme, batch session-cards: list panel width and the session cards.
// The tests write the transcripts that Claude Code would write, so this spec runs in the claude-dir group.
/// <reference lib="dom" />
import { appendFile, mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { E2E_CLAUDE_DIR } from './claude-dir';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

const LIST_WIDTH_KEY = 'ai-client.list-width';

let projectsRoot: string;
const createdIds: string[] = [];
const transcripts: string[] = [];

test.beforeEach(async ({ page }) => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-session-cards-')));
  await showOnlyOwnSessions(page);
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  for (const file of transcripts.splice(0)) await rm(file, { force: true });
  await rm(projectsRoot, { recursive: true, force: true });
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).locator('.session-entry').filter({ has: page.getByTitle(folder, { exact: true }) });
const dotOf = (card: Locator) => card.locator('.state-dot').first();

/** Waits for the effects that end (list cascade, entry slide-in, pops): a box read while one plays sits where the effect has moved it. */
const effectsDone = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );

async function box(locator: Locator) {
  await effectsDone(locator.page());
  const b = await locator.boundingBox();
  expect(b, 'element is rendered').not.toBeNull();
  return b!;
}

const near = (actual: number, expected: number, what: string, tolerance = 1) =>
  expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected}`).toBeLessThanOrEqual(tolerance);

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

async function openIn(page: Page): Promise<void> {
  await page.goto('/');
  await expect(list(page)).toBeVisible();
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

/** A hosted session whose transcript holds one response with 45.2k tokens of context (23 % of 200k) and a known cost. */
async function hostedWithUsage(request: APIRequestContext, folder: string, state: 'idle' | 'working'): Promise<string> {
  const claudeSessionId = crypto.randomUUID();
  const file = path.join(E2E_CLAUDE_DIR, 'projects', folder.replace(/[^A-Za-z0-9]/g, '-'), `${claudeSessionId}.jsonl`);
  await mkdir(path.dirname(file), { recursive: true });
  transcripts.push(file);
  const lines: object[] = [
    { type: 'user', isSidechain: false, message: { role: 'user', content: 'Work' } },
    {
      type: 'assistant',
      uuid: crypto.randomUUID(),
      isSidechain: false,
      message: {
        id: `msg_e2e_session_cards_${claudeSessionId}`,
        model: 'claude-haiku-4-5',
        role: 'assistant',
        content: [{ type: 'text', text: 'Working.' }],
        usage: { input_tokens: 2_000, output_tokens: 1_000, cache_creation_input_tokens: 3_000, cache_read_input_tokens: 40_200 },
      },
    },
  ];
  if (state === 'working') {
    lines.push({
      type: 'assistant',
      isSidechain: false,
      message: { role: 'assistant', content: [{ type: 'tool_use', id: `tool_${claudeSessionId}`, name: 'Bash', input: { command: 'npm test' } }] },
    });
  }
  await appendFile(file, lines.map((line) => `${JSON.stringify(line)}\n`).join(''));
  const id = await startViaApi(request, folder);
  await postHook(request, id, { hook_event_name: 'UserPromptSubmit', prompt: 'Work', session_id: claudeSessionId });
  if (state === 'idle') await postHook(request, id, { hook_event_name: 'Stop', session_id: claudeSessionId });
  return id;
}

async function idleHosted(request: APIRequestContext, folder: string): Promise<string> {
  const id = await startViaApi(request, folder);
  await postHook(request, id, { hook_event_name: 'UserPromptSubmit', prompt: 'Work' });
  await postHook(request, id, { hook_event_name: 'Stop' });
  return id;
}

test.describe('list panel width', () => {
  // plan-dark_blue_theme/REQ-17 — scenario "a saved list width stays"
  for (const saved of [320, 224]) {
    test(`a saved width of ${saved} px stays after a reload`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [LIST_WIDTH_KEY, String(saved)] as const);
      await openIn(page);
      near((await box(list(page))).width, saved, 'list panel width', 0.5);
      await page.reload();
      await expect(list(page)).toBeVisible();
      near((await box(list(page))).width, saved, 'list panel width after a reload', 0.5);
      expect(await page.evaluate((key) => localStorage.getItem(key), LIST_WIDTH_KEY), 'saved width untouched').toBe(String(saved));
    });
  }
});

test.describe('session cards', () => {
  // plan-dark_blue_theme/REQ-21, REQ-22 — scenario "the session list shows cards like the mock"
  test('a working card shows line 1, line 2, the tool line and progress bar, then line 3', async ({ page, request }) => {
    const folder = await newFolder('cards-lines');
    await hostedWithUsage(request, folder, 'working');
    await openIn(page);
    const card = entry(page, folder);
    await expect(card.locator('.session-entry-tool')).toContainText('Bash');
    await expect(card.locator('.session-entry-context')).toHaveText('23%');
    await expect(card.locator('.session-entry-cost')).toContainText('$');
    // plan-session_activity: the "Working." text of the transcript is the latest-text line, between the tool line and the bar
    await expect(card.locator('.session-entry-latest')).toContainText('Working.');

    const dot = await box(dotOf(card));
    const name = await box(card.getByTitle(folder, { exact: true }));
    const star = await box(list(page).locator('li').filter({ has: page.getByTitle(folder, { exact: true }) }).getByRole('button', { name: 'Mark as Favorite' }));
    const stateName = await box(card.getByText('Running', { exact: true }));
    const label = await box(card.locator('.session-entry-label'));
    const tool = await box(card.locator('.session-entry-tool'));
    const bar = await box(card.locator('.progress-bar'));
    const metrics = card.locator('.session-entry-metrics');
    const line3 = await box(metrics);

    const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
    for (const [what, b] of [['folder name', name], ['star', star], ['state name', stateName]] as const) {
      near(middle(b), middle(dot), `line 1: ${what} on the row of the dot`, 3);
    }
    expect(dot.x, 'dot before the folder name').toBeLessThan(name.x);
    expect(name.x, 'folder name before the star').toBeLessThan(star.x);
    expect(star.x + star.width, 'star before the state name').toBeLessThanOrEqual(stateName.x + 1);

    expect(label.y, 'line 2 below line 1').toBeGreaterThanOrEqual(name.y + name.height - 1);
    const latest = await box(card.locator('.session-entry-latest'));
    expect(tool.y, 'tool line below line 2').toBeGreaterThanOrEqual(label.y + label.height - 1);
    expect(latest.y, 'latest-text line below the tool line').toBeGreaterThanOrEqual(tool.y + tool.height - 1);
    expect(bar.y, 'progress bar below the latest-text line').toBeGreaterThanOrEqual(latest.y + latest.height - 1);
    expect(line3.y, 'line 3 below the progress bar').toBeGreaterThanOrEqual(bar.y + bar.height - 1);
    expect(line3.y + line3.height, 'line 3 inside the card').toBeLessThanOrEqual((await box(card)).y + (await box(card)).height);

    for (const part of ['.session-entry-context', '.session-entry-cost', '.session-entry-time']) {
      await expect(metrics.locator(part).first(), `${part} on line 3`).toBeVisible();
    }
  });
});

test.describe('working dot', () => {
  /** The names of the running animations of an element. */
  const animationsOf = (target: Locator) => target.evaluate((el) => el.getAnimations().map((a) => (a as CSSAnimation).animationName));

  // plan-dark_blue_theme/REQ-23 — scenario "the session list shows cards like the mock"
  test('the dot of a working session pulses; an idle dot does not', async ({ page, request }) => {
    const working = await newFolder('dot-working');
    const idle = await newFolder('dot-idle');
    await hostedWithUsage(request, working, 'working');
    await idleHosted(request, idle);
    await openIn(page);
    const dot = dotOf(entry(page, working));
    await expect(entry(page, working).getByText('Running', { exact: true })).toBeVisible();

    expect(await animationsOf(dot), 'one animation on the working dot').toHaveLength(1);

    await expect(entry(page, idle)).toBeVisible();
    expect(await animationsOf(dotOf(entry(page, idle))), 'idle dot').toEqual([]);
  });

  // plan-dark_blue_theme/REQ-24 — scenario "no pulse with reduced motion"
  test('with reduced motion the dot of a working session does not pulse', async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const working = await newFolder('dot-reduced');
    await hostedWithUsage(request, working, 'working');
    await openIn(page);
    await expect(entry(page, working).getByText('Running', { exact: true })).toBeVisible();
    expect(await animationsOf(dotOf(entry(page, working))), 'no animation').toEqual([]);
  });
});