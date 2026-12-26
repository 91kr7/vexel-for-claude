// e2e of plan-claude_sessions_client-ui_redesign-material3_mock, batch session-list, brought to the Studio rows of plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark.
// The server runs the fake CLI (playwright.config.ts).
/// <reference lib="dom" />
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { E2E_CLAUDE_DIR } from './claude-dir';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

const SESSIONS_DIR = path.join(E2E_CLAUDE_DIR, 'sessions');
// The external scanner reads the sessions folder every 2 seconds.
const SCAN = { timeout: 20_000 };
const GROUPS = ['Needs Input', 'Running', 'In Other Terminals', 'Ended'];

let projectsRoot: string;
/** Folder of the current test: ended sessions of earlier tests stay on the server and must not show. */
let testRoot: string;
const createdIds: string[] = [];
const terminals: { process: ChildProcess; files: string[] }[] = [];

test.use({ colorScheme: 'light' });

test.beforeAll(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-entries-')));
  await mkdir(SESSIONS_DIR, { recursive: true });
});

test.beforeEach(async () => {
  testRoot = await mkdtemp(path.join(projectsRoot, 'test-'));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  for (const { process, files } of terminals.splice(0)) {
    process.kill('SIGKILL');
    for (const file of files) await rm(file, { force: true });
  }
});

const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const byFolder = (page: Page, folder: string) => page.getByTitle(folder, { exact: true });
/** The entry button of a session: a row, or the top button of the hosted needs-input card. */
const entry = (page: Page, folder: string) => list(page).locator('.session-entry').filter({ has: byFolder(page, folder) });
const card = (page: Page, folder: string) => list(page).locator('.session-card').filter({ has: byFolder(page, folder) });
const item = (page: Page, folder: string) => list(page).getByRole('listitem').filter({ has: byFolder(page, folder) });
const headings = (page: Page) => list(page).getByRole('heading', { level: 2 });
const heading = (page: Page, title: string) => list(page).getByRole('heading', { level: 2, name: title, exact: true });
const groupItems = (page: Page, title: string) => heading(page, title).locator('xpath=following::ul[1]/li');
const badge = (target: Locator) => target.locator('.state-badge');
const counter = (page: Page) => list(page).getByRole('status').filter({ hasText: /needs? input/ });
const terminal = (page: Page) => page.locator('.main-view:not(.is-leaving) .xterm-rows');

/** Shows in the page only the sessions of this file: other spec files start sessions on the same server at the same time. */
async function showOnlyOwnSessions(page: Page): Promise<void> {
  const own = (session: { folder?: unknown } | undefined) => typeof session?.folder === 'string' && session.folder.startsWith(testRoot + path.sep);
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
  const folder = path.join(testRoot, name);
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

async function stopViaApi(request: APIRequestContext, id: string): Promise<void> {
  expect((await request.post(`/api/sessions/${id}/stop`)).ok()).toBe(true);
}

async function labelOf(request: APIRequestContext, id: string): Promise<string> {
  const sessions = (await (await request.get('/api/sessions')).json()) as { id: string; label: string }[];
  const label = sessions.find((s) => s.id === id)?.label;
  expect(label, `session ${id} is listed`).toBeDefined();
  return label!;
}

/** Simulates Claude Code in another terminal: a live process, its `sessions/<pid>.json` and the `<pid>.<hash>.key` FIFO. */
async function runInTerminal(sessionId: string, folder: string, status = 'idle'): Promise<void> {
  const process = spawn('sleep', ['300'], { stdio: 'ignore' });
  const pid = process.pid ?? 0;
  const key = path.join(SESSIONS_DIR, `${pid}.5a6b7c8d.key`);
  const file = path.join(SESSIONS_DIR, `${pid}.json`);
  terminals.push({ process, files: [key, file] });
  execFileSync('mkfifo', [key]);
  const waiting = status === 'waiting' ? { waitingFor: 'permission' } : {};
  await writeFile(file, JSON.stringify({ pid, sessionId, cwd: folder, kind: 'interactive', status, ...waiting, updatedAt: Date.now() }));
}

async function openFromList(page: Page, folder: string): Promise<void> {
  // on the folder name: the centre of a short entry is the place of its star (plan-ui_restyle/REQ-29)
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
  await expect(entry(page, folder)).toHaveAttribute('aria-current', 'true');
}

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-16, REQ-17, REQ-22, REQ-23, plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-28 — scenario "The user answers a waiting session from its card"
test('the user answers a waiting session from its amber card with "Reply"', async ({ page, request }) => {
  await showOnlyOwnSessions(page);
  const web = await newFolder('web-dashboard');
  const billing = await newFolder('billing-api');
  const webId = await startViaApi(request, web);
  await startViaApi(request, billing);
  await page.goto('/');
  await openFromList(page, billing);
  await postHook(request, webId, { hook_event_name: 'UserPromptSubmit', prompt: 'rimuovi le dipendenze inutilizzate' });
  await postHook(request, webId, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });

  await expect(headings(page)).toHaveText(['Needs Input', 'Running']);
  await expect(groupItems(page, 'Needs Input')).toHaveCount(1);
  await expect(groupItems(page, 'Needs Input').locator('.session-card').filter({ has: byFolder(page, web) })).toBeVisible();
  await expect(groupItems(page, 'Running').filter({ has: byFolder(page, billing) })).toHaveCount(1);

  const webCard = card(page, web);
  await expect(entry(page, web)).toContainText('web-dashboard');
  await expect(entry(page, web)).toContainText('rimuovi le dipendenze inutilizzate');
  await expect(webCard.getByText('Needs Input', { exact: true })).toBeVisible();
  await expect(entry(page, web)).toHaveAccessibleDescription('Permission for Bash · Just now');
  await expect(terminal(page)).toContainText(`CWD:${billing}`);

  await webCard.getByRole('button', { name: 'Reply', exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${web}`);
  await expect(entry(page, web)).toHaveAttribute('aria-current', 'true');
  await expect(entry(page, billing)).not.toHaveAttribute('aria-current', /.*/);
});

// SessionList "Actions": a click anywhere on the hosted needs-input card opens the session
test('a click on the needs-input line of the card opens the session', async ({ page, request }) => {
  await showOnlyOwnSessions(page);
  const asks = await newFolder('card-click');
  const other = await newFolder('card-other');
  const asksId = await startViaApi(request, asks);
  await startViaApi(request, other);
  await page.goto('/');
  await openFromList(page, other);
  await postHook(request, asksId, { hook_event_name: 'PermissionRequest', tool_name: 'Write' });

  const line = await card(page, asks).getByText('Permission for').boundingBox();
  await page.mouse.click(line!.x + line!.width / 2, line!.y + line!.height / 2);
  await expect(terminal(page)).toContainText(`CWD:${asks}`);
  await expect(entry(page, asks)).toHaveAttribute('aria-current', 'true');
});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-22: the line names the tool of the permission prompt, or shows the label when no tool is known
test('the needs-input line names the waiting tool, or shows the label when no tool is known', async ({ page, request }) => {
  await showOnlyOwnSessions(page);
  const prompted = await newFolder('line-prompt');
  const elicited = await newFolder('line-elicit');
  const promptedId = await startViaApi(request, prompted);
  const elicitedId = await startViaApi(request, elicited);
  await page.goto('/');
  await postHook(request, promptedId, { hook_event_name: 'PreToolUse', tool_name: 'Edit' });
  await postHook(request, promptedId, { hook_event_name: 'Notification', notification_type: 'permission_prompt' });
  await postHook(request, elicitedId, { hook_event_name: 'UserPromptSubmit', prompt: 'Scegli il database' });
  await postHook(request, elicitedId, { hook_event_name: 'Notification', notification_type: 'elicitation_dialog' });

  await expect(entry(page, prompted)).toHaveAccessibleDescription('Permission for Edit · Just now');
  await expect(entry(page, elicited)).toHaveAccessibleDescription('Scegli il database · Just now');
  await expect(card(page, elicited)).not.toContainText('Permission for');

  await postHook(request, promptedId, { hook_event_name: 'PostToolUse', tool_name: 'Edit' });
  await expect(card(page, prompted)).toHaveCount(0);
  await expect(groupItems(page, 'Running').filter({ has: byFolder(page, prompted) })).toHaveCount(1);
  await expect(item(page, prompted)).not.toContainText('Permission for');
});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-16, REQ-17, REQ-18 and plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-1, REQ-2
test('sessions sit in their groups, in order, keep their place, and an empty group is hidden', async ({ page, request }) => {
  await showOnlyOwnSessions(page);
  const older = await newFolder('grp-older');
  const newer = await newFolder('grp-newer');
  const asking = await newFolder('grp-asking');
  const ended = await newFolder('grp-ended');
  const outsideBusy = await newFolder('grp-outside-busy');
  const outsideWaiting = await newFolder('grp-outside-waiting');
  const olderId = await startViaApi(request, older);
  await page.goto('/');
  await expect(headings(page)).toHaveText(['Running']);

  const newerId = await startViaApi(request, newer);
  await postHook(request, newerId, { hook_event_name: 'UserPromptSubmit', prompt: 'Running' });
  await expect(groupItems(page, 'Running')).toHaveCount(2);
  await expect(groupItems(page, 'Running').last()).toContainText('grp-newer');
  await postHook(request, olderId, { hook_event_name: 'UserPromptSubmit', prompt: 'Resume' });
  await expect(badge(item(page, older))).toHaveText('Running');
  await expect(groupItems(page, 'Running').first()).toContainText('grp-older');

  const askingId = await startViaApi(request, asking);
  await postHook(request, askingId, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
  await stopViaApi(request, await startViaApi(request, ended));
  await runInTerminal('e2e-groups-busy', outsideBusy, 'busy');
  await runInTerminal('e2e-groups-waiting', outsideWaiting, 'waiting');

  await expect(headings(page)).toHaveText(GROUPS, SCAN);
  await expect(groupItems(page, 'Needs Input').filter({ has: byFolder(page, asking) })).toHaveCount(1);
  await expect(groupItems(page, 'Needs Input').filter({ has: byFolder(page, outsideWaiting) })).toHaveCount(1);
  await expect(groupItems(page, 'Needs Input')).toHaveCount(2);
  await expect(groupItems(page, 'Running')).toHaveCount(2);
  await expect(groupItems(page, 'In Other Terminals')).toHaveCount(1);
  await expect(groupItems(page, 'In Other Terminals').filter({ has: byFolder(page, outsideBusy) })).toHaveCount(1);
  await expect(groupItems(page, 'Ended')).toHaveCount(1);
  await expect(groupItems(page, 'Ended').filter({ has: byFolder(page, ended) })).toHaveCount(1);
  await expect(badge(item(page, ended))).toHaveText('Ended');

  await postHook(request, askingId, { hook_event_name: 'PostToolUse', tool_name: 'Bash' });
  await expect(groupItems(page, 'Needs Input')).toHaveCount(1);
  await expect(groupItems(page, 'Running')).toHaveCount(3);
});

// plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-8, REQ-23 to REQ-27, REQ-29
test('working, external, ended and open entries show their state and time, and only the hosted working one a moving bar', async ({ page, request }) => {
  await showOnlyOwnSessions(page);
  const working = await newFolder('infra-terraform');
  const open = await newFolder('billing-api');
  const ended = await newFolder('docs-site');
  const outside = await newFolder('mobile-app');
  const workingId = await startViaApi(request, working);
  await startViaApi(request, open);
  const endedId = await startViaApi(request, ended);
  await postHook(request, workingId, { hook_event_name: 'UserPromptSubmit', prompt: 'esegui terraform plan su staging' });
  await stopViaApi(request, endedId);
  await runInTerminal('e2e-entries-outside', outside, 'busy');
  await page.goto('/');
  await expect(entry(page, outside)).toBeVisible(SCAN);
  await openFromList(page, open);

  await expect(headings(page)).toHaveText(['Running', 'In Other Terminals', 'Ended']);
  await expect(groupItems(page, 'Running').filter({ has: byFolder(page, working) })).toHaveCount(1);
  await expect(groupItems(page, 'Running').filter({ has: byFolder(page, open) })).toHaveCount(1);
  await expect(groupItems(page, 'In Other Terminals').filter({ has: byFolder(page, outside) })).toHaveCount(1);
  await expect(groupItems(page, 'Ended').filter({ has: byFolder(page, ended) })).toHaveCount(1);

  for (const [folder, state] of [
    [working, 'Running'],
    [open, 'Idle'],
    [ended, 'Ended'],
    [outside, 'Running'],
  ] as const) {
    await expect(badge(entry(page, folder)), folder).toHaveText(state);
    await expect(entry(page, folder).locator('time'), folder).toHaveText(/^(Just now|\d+m ago)$/);
  }
  await expect(entry(page, outside)).not.toContainText('External');

  const bar = entry(page, working).locator('.progress-bar');
  await expect(bar).toBeVisible();
  await expect(entry(page, open).locator('.progress-bar')).toHaveCount(0);
  await expect(entry(page, ended).locator('.progress-bar')).toHaveCount(0);
  await expect(entry(page, outside).locator('.progress-bar'), 'external working entry: no bar').toHaveCount(0);
  const indicator = bar.locator('*').first();
  const moves = await indicator.evaluate(async (el) => {
    const x0 = el.getBoundingClientRect().left;
    await new Promise((resolve) => setTimeout(resolve, 400));
    return { running: el.getAnimations().some((a) => a.playState === 'running'), moved: el.getBoundingClientRect().left !== x0 };
  });
  expect(moves, 'the indicator slides').toEqual({ running: true, moved: true });
});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-17, REQ-25 — scenario "The user sees an external session that waits for input"
test('an external session that waits for input is the row with "External" under "Needs Input", with no "Reply"', async ({ page }) => {
  await showOnlyOwnSessions(page);
  const outside = await newFolder('mobile-app');
  await runInTerminal('e2e-entries-waiting', outside, 'waiting');
  await page.goto('/');
  await expect(entry(page, outside)).toBeVisible(SCAN);

  await expect(headings(page)).toHaveText(['Needs Input']);
  const row = entry(page, outside);
  await expect(groupItems(page, 'Needs Input').filter({ has: byFolder(page, outside) })).toHaveCount(1);
  await expect(card(page, outside)).toHaveCount(0);
  await expect(item(page, outside).getByRole('button', { name: 'Reply' })).toHaveCount(0);
  // plan-session_list_improvements/REQ-25, plan-favorite_session/REQ-2: the entry button, "Mark as Favorite" and "Rename"
  await expect(item(page, outside).getByRole('button')).toHaveCount(3);
  await expect(item(page, outside).getByRole('button', { name: 'Mark as Favorite', exact: true })).toHaveCount(1);
  await expect(item(page, outside).getByRole('button', { name: 'Rename', exact: true })).toHaveCount(1);
  await expect(badge(row)).toHaveText('Needs Input');
  await expect(counter(page)).toHaveText('1 needs input');

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-27
  await expect(row.getByText('External', { exact: true })).toBeVisible();

  await row.getByTitle(outside, { exact: true }).click();
  await expect(row).toHaveAttribute('aria-current', 'true');
});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-19; RelativeTime: the time text refreshes every 30 s with no new data
test('the time of the last activity reads "Just now", then "1m ago" a minute later with no new data', async ({ page, request }) => {
  await page.clock.install();
  await showOnlyOwnSessions(page);
  const folder = await newFolder('time-refresh');
  await startViaApi(request, folder);
  await page.goto('/');
  const time = entry(page, folder).locator('time');
  await expect(time).toHaveText('Just now');
  await page.clock.fastForward('01:05');
  await expect(time).toHaveText('1m ago');
});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-21; ProgressBar: with reduced motion the indicator stays still at the start of the track
test('with reduced motion the progress indicator stays still at the start of the track', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await showOnlyOwnSessions(page);
  const folder = await newFolder('still-bar');
  const id = await startViaApi(request, folder);
  await postHook(request, id, { hook_event_name: 'UserPromptSubmit', prompt: 'Running' });
  await page.goto('/');
  const bar = entry(page, folder).locator('.progress-bar');
  await expect(bar).toBeVisible();
  const still = await bar.evaluate(async (track) => {
    const indicator = track.firstElementChild!;
    const first = indicator.getBoundingClientRect().left;
    await new Promise((resolve) => setTimeout(resolve, 400));
    return { atStart: Math.abs(first - track.getBoundingClientRect().left) <= 0.5, still: indicator.getBoundingClientRect().left === first };
  });
  expect(still).toEqual({ atStart: true, still: true });
});

// SessionList "Entry row": a long folder name and a long label are cut on one line with an ellipsis and keep the full value as tooltip
test('a long folder name and a long label are cut on one line with an ellipsis, with the full path and label as tooltip', async ({ page, request }) => {
  await showOnlyOwnSessions(page);
  const longName = `progetto-con-un-nome-davvero-molto-lungo-${'per-la-barra-laterale-'.repeat(6)}fine`;
  const long = await newFolder(longName);
  const longId = await startViaApi(request, long);
  await postHook(request, longId, {
    hook_event_name: 'UserPromptSubmit',
    prompt: `Riscrivi il modulo di autenticazione ${'e aggiorna la documentazione '.repeat(4)}`,
  });
  await postHook(request, longId, { hook_event_name: 'Stop' });
  await page.goto('/');
  await expect(entry(page, long)).toBeVisible();
  await expect(badge(entry(page, long))).toHaveText('Idle');
  const longLabel = await labelOf(request, longId);
  expect(longLabel.length, 'fixture label is long').toBeGreaterThan(60);

  for (const [tooltip, text] of [
    [long, longName],
    [longLabel, longLabel],
  ] as const) {
    const cut = await entry(page, long)
      .getByTitle(tooltip, { exact: true })
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return { text: el.textContent, whiteSpace: s.whiteSpace, textOverflow: s.textOverflow, overflowing: el.scrollWidth > el.clientWidth };
      });
    expect(cut.text, 'shown value').toBe(text);
    expect(cut.textOverflow, 'ellipsis').toBe('ellipsis');
    expect(cut.whiteSpace, 'one line').toBe('nowrap');
    expect(cut.overflowing, 'the value is cut').toBe(true);
  }

  const row = await entry(page, long).boundingBox();
  for (const part of [badge(entry(page, long)), entry(page, long).locator('time')]) {
    const box = await part.boundingBox();
    expect(box!.x + box!.width, 'inside the entry').toBeLessThanOrEqual(row!.x + row!.width + 0.5);
  }
});

// plan-claude_sessions_client-ui_redesign/REQ-14, plan-unified_ui/REQ-22; NeedsInputCounter: the count for assistive technology
test('the status and the filter count the sessions that need input, and stay whatever the main area shows', async ({
  page,
  request,
}) => {
  await showOnlyOwnSessions(page);
  const loaded = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/sessions' && r.request().method() === 'GET');
  await page.goto('/');
  await loaded;
  await expect(list(page).getByRole('status').filter({ hasText: 'Loading' })).toHaveCount(0);
  await expect(counter(page)).toHaveCount(0);
  const filter = (count: number) => list(page).getByRole('button', { name: `Needs input ${count}`, exact: true });
  await expect(filter(0)).toBeVisible();

  const folder = await newFolder('counter');
  const id = await startViaApi(request, folder);
  await postHook(request, id, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
  await expect(counter(page)).toHaveText('1 needs input');
  await expect(filter(1)).toBeVisible();

  await rail(page).getByRole('button', { name: 'New Claude Code Session', exact: true }).click();
  await expect(page.getByRole('form', { name: 'Choose the Project Folder' })).toBeVisible();
  await expect(filter(1), 'visible with the folder chooser').toBeInViewport();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await rail(page).getByRole('button', { name: 'Resume', exact: true }).click();
  const resume = page.getByRole('dialog', { name: 'Resume Session' });
  await expect(resume).toBeVisible();
  await expect(filter(1), 'visible with the resume dialog').toBeInViewport();
  await resume.getByRole('button', { name: 'Cancel', exact: true }).click();

  await openFromList(page, folder);
  await expect(filter(1), 'visible with an open session').toBeInViewport();
  await expect(counter(page)).toHaveText('1 needs input');
});
