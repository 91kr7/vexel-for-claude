// e2e of plan-unified_ui, batch session-list, and of plan-needs_input_signal, batch session-card-state: the filters, the shortcuts
// while a filter is on, and the cards at every list width and theme.
// Hosted sessions run the fake CLI. The external ones, and the lists of the card tests, are given to the page by the test.
/// <reference lib="dom" />
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { clientKey } from './client-keys';
import { READABLE, contrastOf } from './contrast';
import { currentView, pageSettled } from './motion';

let projectsRoot: string;
const createdIds: string[] = [];

test.beforeEach(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-filters-')));
});

test.afterEach(async ({ page, request }) => {
  // A route handler can still wait on the server when a test ends: its error then must not fail the test.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  await rm(projectsRoot, { recursive: true, force: true });
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const filterButton = (page: Page, name: 'All' | 'Needs input' | 'Running' | 'Favorites') =>
  list(page).getByRole('group', { name: 'Filter Sessions' }).getByRole('button', { name: new RegExp(`^${name}( \\d+)?$`) });
const filterNames = (page: Page) =>
  list(page)
    .getByRole('group', { name: 'Filter Sessions' })
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label') ?? button.textContent));
const pressedFilter = (page: Page) => list(page).getByRole('group', { name: 'Filter Sessions' }).locator('[aria-pressed="true"]');
const item = (page: Page, folder: string) => list(page).getByRole('listitem').filter({ has: page.getByTitle(folder, { exact: true }) });
const entry = (page: Page, folder: string) => list(page).locator('.session-entry').filter({ has: page.getByTitle(folder, { exact: true }) });
const railButton = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name, exact: true });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');

/** The groups on screen, each with the folder names of its sessions, top to bottom. */
const groups = (page: Page) =>
  list(page)
    .locator('.session-group')
    .evaluateAll((all) =>
      all.map((group) => [
        group.querySelector('h2')!.textContent,
        [...group.querySelectorAll('li:not(.is-leaving)')].map((li) => li.querySelector('[title^="/"]')!.getAttribute('title')!.split('/').pop()),
      ]),
    );

type Summary = { id: string; folder: string; label: string; state: string; lastActivity: string } & Record<string, unknown>;
const external = (name: string, state: string, extra: object = {}): Summary => ({
  id: `ext-${name}`,
  folder: `/srv/elsewhere/${name}`,
  label: `Work on ${name}`,
  state,
  lastActivity: new Date().toISOString(),
  external: true,
  ...extra,
});

/** Shows the sessions of this test and the given external ones. */
async function showOwn(page: Page, externals: Summary[] = []): Promise<void> {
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
    ws.connectToServer().onMessage((message) => {
      const frame = JSON.parse(String(message)) as { type?: string; session?: { folder?: unknown } };
      if (frame.type !== 'session' || own(frame.session)) ws.send(message);
    });
  });
}

async function postHook(request: APIRequestContext, id: string, event: Record<string, string>): Promise<void> {
  expect((await request.post(`/api/sessions/${id}/hook-events`, { data: event })).status()).toBe(204);
}

async function hosted(request: APIRequestContext, name: string, state: 'idle' | 'working' | 'needs_input' | 'ended' = 'idle'): Promise<{ id: string; folder: string }> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder);
  const response = await request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  const { id } = (await response.json()) as { id: string };
  createdIds.push(id);
  await postHook(request, id, { hook_event_name: 'SessionStart', session_id: randomUUID() });
  if (state === 'working') await postHook(request, id, { hook_event_name: 'UserPromptSubmit', prompt: `Work on ${name}` });
  if (state === 'needs_input') await postHook(request, id, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
  if (state === 'ended') {
    expect((await request.post(`/api/sessions/${id}/stop`)).ok()).toBe(true);
    const stateOf = async () => ((await (await request.get('/api/sessions')).json()) as Summary[]).find((session) => session.id === id)?.state;
    await expect.poll(stateOf).toBe('ended');
  }
  return { id, folder };
}

async function open(page: Page, folder: string): Promise<void> {
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expectOpen(page, folder);
}
const expectOpen = (page: Page, folder: string) => expect(terminal(page)).toContainText(`CWD:${folder}`);

/** The requests that rename, dismiss, resume or stop a session. */
function recordActions(page: Page): string[] {
  const sent: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() !== 'GET' && /\/(name|dismiss|resume|stop)$/.test(pathname)) sent.push(`${request.method()} ${pathname}`);
  });
  return sent;
}

test.describe('filters', () => {
  // plan-unified_ui/REQ-22, REQ-23, REQ-24, REQ-26 — scenario "a filter does not close the open session"
  test('each filter shows its sessions in their groups and order, with fixed counts, and the open session stays', async ({ page, request }) => {
    await hosted(request, 'work-1', 'working');
    const idle = await hosted(request, 'idle');
    await hosted(request, 'work-2', 'working');
    await hosted(request, 'ask', 'needs_input');
    await showOwn(page, [external('ext-ask', 'needs_input'), external('ext-work', 'working', { favorite: true }), external('ext-idle', 'idle')]);
    await page.goto('/');
    const names = ['All 7', 'Needs input 2', 'Running 3', 'Favorites'];
    await expect.poll(() => filterNames(page)).toEqual(names);
    await expect(pressedFilter(page)).toHaveText('All 7');
    const all = (await groups(page)) as [string, string[]][];
    expect(all.map(([title]) => title)).toEqual(['Needs Input', 'Running', 'In Other Terminals']);
    await open(page, idle.folder);

    // The order of a filter is the one of "All", with the other sessions left out.
    const only = (wanted: string[]) => all.map(([title, shown]) => [title, shown.filter((name) => wanted.includes(name))]).filter(([, shown]) => shown!.length > 0);
    for (const [name, wanted] of [
      ['Running', ['work-1', 'work-2', 'ext-work']],
      ['Needs input', ['ask', 'ext-ask']],
      ['Favorites', ['ext-work']],
    ] as const) {
      await filterButton(page, name).click();
      await expect.poll(() => groups(page), name).toEqual(only([...wanted]));
      await expect(pressedFilter(page)).toHaveCount(1);
      await expect(filterButton(page, name)).toHaveAttribute('aria-pressed', 'true');
      expect(await filterNames(page), `${name}: the counts cover the whole list`).toEqual(names);
      await expectOpen(page, idle.folder);
    }
    await filterButton(page, 'All').click();
    await expect.poll(() => groups(page)).toEqual(all);
    await expect(entry(page, idle.folder)).toHaveAttribute('aria-current', 'true');
  });

  // plan-unified_ui/REQ-23: the filter follows the state, with no reload
  test('a session enters and leaves "Running" as it starts and ends its turn', async ({ page, request }) => {
    const session = await hosted(request, 'turn');
    await showOwn(page);
    await page.goto('/');
    await filterButton(page, 'Running').click();
    await expect(list(page).getByText('No sessions here.', { exact: true })).toBeVisible();
    await postHook(request, session.id, { hook_event_name: 'UserPromptSubmit', prompt: 'Go' });
    await expect(item(page, session.folder)).toBeVisible();
    await expect.poll(() => filterNames(page)).toEqual(['All 1', 'Needs input 0', 'Running 1', 'Favorites']);
    await postHook(request, session.id, { hook_event_name: 'Stop' });
    await expect(item(page, session.folder)).toHaveCount(0);
    await expect.poll(() => filterNames(page)).toEqual(['All 1', 'Needs input 0', 'Running 0', 'Favorites']);
  });

  // plan-unified_ui/REQ-25 — scenario "a filter with no session"
  test('"Favorites" says that there is no session, and shows a session once it has the star', async ({ page, request }) => {
    const session = await hosted(request, 'star');
    await showOwn(page);
    await page.goto('/');
    await filterButton(page, 'Favorites').click();
    await expect(list(page).getByText('No sessions here.', { exact: true })).toBeVisible();
    await expect(list(page).getByRole('listitem')).toHaveCount(0);
    expect((await request.put(`/api/sessions/${session.id}/favorite`, { data: { favorite: true } })).status()).toBe(204);
    await expect(item(page, session.folder)).toBeVisible();
    await item(page, session.folder).getByRole('button', { name: 'Remove Favorite', exact: true }).click();
    await expect(list(page).getByText('No sessions here.', { exact: true })).toBeVisible();
  });

  // plan-unified_ui/REQ-27 — scenario "a new session brings back the whole list"; batch decision "Life of the filter"
  test('the filter stays through "Projects"; a started session and a reload bring back "All"', async ({ page, request }) => {
    await hosted(request, 'before');
    await showOwn(page);
    await page.goto('/');
    await filterButton(page, 'Needs input').click();
    await railButton(page, 'Projects').click();
    await expect(list(page).getByRole('group', { name: 'Filter Sessions' })).toHaveCount(0);
    await railButton(page, 'Sessions').click();
    await expect(filterButton(page, 'Needs input')).toHaveAttribute('aria-pressed', 'true');

    const folder = path.join(projectsRoot, 'started');
    await mkdir(folder);
    await railButton(page, 'New Claude Code Session').click();
    const field = page.getByRole('textbox', { name: 'Working Directory Path', exact: true });
    await expect(field).toHaveValue(os.homedir());
    await field.fill(folder);
    const answer = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/sessions' && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Start Session' }).click();
    createdIds.push(((await (await answer).json()) as { id: string }).id);
    await expectOpen(page, folder);
    await expect(filterButton(page, 'All')).toHaveAttribute('aria-pressed', 'true');
    await expect(list(page).getByRole('listitem')).toHaveCount(2);
    await expect(entry(page, folder)).toHaveAttribute('aria-current', 'true');

    await filterButton(page, 'Running').click();
    await page.reload();
    await expect(filterButton(page, 'All')).toHaveAttribute('aria-pressed', 'true');
  });

  // plan-unified_ui/REQ-88
  test('the keyboard reaches each filter in order, with a visible focus, and chooses it', async ({ page, request }) => {
    await hosted(request, 'keys');
    await showOwn(page);
    await page.goto('/');
    await expect(list(page).getByRole('listitem')).toHaveCount(1);
    await filterButton(page, 'All').focus();
    for (const [name, key] of [['Needs input', 'Enter'], ['Running', 'Space'], ['Favorites', 'Enter']] as const) {
      await page.keyboard.press('Tab');
      await expect(filterButton(page, name)).toBeFocused();
      const ring = () => filterButton(page, name).evaluate((el) => {
        const style = getComputedStyle(el);
        return (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== 'none';
      });
      await expect.poll(ring, `${name}: focus ring`).toBe(true);
      await page.keyboard.press(key);
      await expect(filterButton(page, name)).toHaveAttribute('aria-pressed', 'true');
      await expect(filterButton(page, name)).toBeFocused();
    }
  });
});

test.describe('order and drag', () => {
  // plan-unified_ui/REQ-34 — scenario "the user reorders the sessions"
  test('a drag reorders with "All" only, and a filter leaves the saved order as it is', async ({ page, request }) => {
    for (const name of ['c', 'b', 'a']) await hosted(request, name, 'working');
    await showOwn(page);
    await page.goto('/');
    await expect.poll(() => groups(page)).toEqual([['Running', ['a', 'b', 'c']]]);
    const drag = async (from: string, to: string) => {
      await pageSettled(page);
      const [source, target] = [(await item(page, path.join(projectsRoot, from)).boundingBox())!, (await item(page, path.join(projectsRoot, to)).boundingBox())!];
      await page.mouse.move(source.x + 20, source.y + source.height / 2);
      await page.mouse.down();
      await page.mouse.move(source.x + 24, source.y + source.height / 2 + 4, { steps: 2 });
      await page.mouse.move(target.x + target.width / 2, target.y + target.height * 0.25, { steps: 5 });
      await page.mouse.move(target.x + target.width / 2 + 1, target.y + target.height * 0.25);
      await page.mouse.up();
    };
    await drag('c', 'a');
    const moved = [['Running', ['c', 'a', 'b']]];
    await expect.poll(() => groups(page)).toEqual(moved);

    await filterButton(page, 'Running').click();
    await expect.poll(() => groups(page)).toEqual(moved);
    await drag('b', 'c');
    await page.waitForTimeout(500);
    expect(await groups(page), 'no drag with a filter').toEqual(moved);
    await filterButton(page, 'Needs input').click();
    await filterButton(page, 'All').click();
    await expect.poll(() => groups(page)).toEqual(moved);
    await page.reload();
    await expect.poll(() => groups(page), 'the saved order').toEqual(moved);
  });
});

test.describe('shortcuts with a filter', () => {
  // plan-unified_ui/REQ-35 — scenario "the shortcuts work with a filter"
  test('next, previous, position and "next that needs input" use the whole list, also when the filter shows no card', async ({ page, request }) => {
    for (const name of ['c', 'b', 'a']) await hosted(request, name);
    await hosted(request, 'ask', 'needs_input');
    const folder = (name: string) => path.join(projectsRoot, name);
    await showOwn(page);
    await page.goto('/');
    await expect.poll(() => groups(page)).toEqual([['Needs Input', ['ask']], ['Running', ['a', 'b', 'c']]]);
    await open(page, folder('b'));
    await filterButton(page, 'Favorites').click();
    await expect(list(page).getByRole('listitem')).toHaveCount(0);
    for (const [key, name] of [['Alt+ArrowDown', 'c'], ['Alt+ArrowUp', 'b'], ['Alt+Digit2', 'a'], ['Alt+KeyI', 'ask']] as const) {
      await page.keyboard.press(clientKey(key));
      await expectOpen(page, folder(name));
    }
    await expect(filterButton(page, 'Favorites'), 'no shortcut changes the filter').toHaveAttribute('aria-pressed', 'true');
  });

  // plan-unified_ui/REQ-35 — scenario "the shortcuts work with a filter"
  test('Alt+E renames the open session that the filter hides, and does nothing in "Projects"', async ({ page, request }) => {
    const session = await hosted(request, 'rename');
    await showOwn(page);
    await page.goto('/');
    await open(page, session.folder);
    await filterButton(page, 'Favorites').click();
    const sent = recordActions(page);
    const dialog = page.getByRole('dialog', { name: 'Rename session' });

    await railButton(page, 'Projects').click();
    await page.keyboard.press(clientKey('Alt+KeyE'));
    await page.waitForTimeout(500);
    await expect(page.getByRole('textbox', { name: 'Session Name', exact: true })).toHaveCount(0);
    await railButton(page, 'Sessions').click();

    await page.keyboard.press(clientKey('Alt+KeyE'));
    await expect(dialog).toHaveCount(1);
    await expect(dialog.getByRole('textbox', { name: 'Session Name', exact: true })).toBeFocused();
    await page.keyboard.type('New name');
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    expect(sent).toEqual([`PUT /api/sessions/${session.id}/name`]);
    await filterButton(page, 'All').click();
    await expect(entry(page, session.folder).getByTitle('New name', { exact: true })).toBeVisible();
  });

  // plan-unified_ui/REQ-32, REQ-35
  test('Alt+Shift+W dismisses the open ended session that the filter hides, once; a failure shows at the top of the list', async ({ page, request }) => {
    const ended = await hosted(request, 'gone', 'ended');
    const other = await hosted(request, 'other', 'working');
    await showOwn(page);
    await page.goto('/');
    await entry(page, ended.folder).getByTitle(ended.folder, { exact: true }).click();
    await expect(entry(page, ended.folder)).toHaveAttribute('aria-current', 'true');
    await filterButton(page, 'Running').click();
    await expect(item(page, ended.folder)).toHaveCount(0);
    const sent = recordActions(page);
    const press = () => page.keyboard.press(clientKey('Alt+Shift+KeyW'));

    await railButton(page, 'Projects').click();
    await press();
    await page.waitForTimeout(500);
    expect(sent, 'nothing in the Projects view').toEqual([]);
    await railButton(page, 'Sessions').click();

    const failing = (url: URL) => url.pathname.endsWith('/dismiss');
    await page.route(failing, (route) => route.fulfill({ status: 500, json: {} }));
    await press();
    const error = list(page).getByText('Could not dismiss the session.', { exact: true });
    await expect(error).toBeInViewport();
    expect((await error.boundingBox())!.y, 'over the cards').toBeLessThan((await item(page, other.folder).boundingBox())!.y);
    await page.unroute(failing);

    await press();
    await expect(page.getByText('No open session.')).toBeVisible();
    await expect(error).toHaveCount(0);
    expect(sent).toEqual([`POST /api/sessions/${ended.id}/dismiss`, `POST /api/sessions/${ended.id}/dismiss`]);
    await expect.poll(() => filterNames(page)).toEqual(['All 1', 'Needs input 0', 'Running 1', 'Favorites']);
  });
});

// One card of each kind, with long names and every figure.
const LONG = 'a-very-long-project-folder-name-that-never-fits';
const PROMPT = 'Rewrite the billing module and then move every invoice to the new schema, please';
function everyCard(): Summary[] {
  const minutes = (count: number) => new Date(Date.now() - count * 60_000).toISOString();
  const usage = (used: number, incomplete = false) => ({ context: { used, window: 200_000 }, cost: { usd: 1234.56, incomplete } });
  const work = {
    runningTool: { name: 'Bash', argument: 'npm run test -- --reporter=dot --workers=3', others: 2 },
    liveActivity: {
      atWork: true,
      latestText: { text: 'I read every caller of the module before I change its interface, then I run the tests', subagentType: 'general-purpose', at: minutes(12) },
      lastEventAt: minutes(12),
      waitingFor: 'response',
    },
  };
  const kinds: [string, string, object][] = [
    ['ask', 'needs_input', { waitingTool: 'mcp__a_long_server_name__a_long_tool_name', usage: usage(150_000, true) }],
    ['ask-bare', 'needs_input', {}],
    ['ext-ask', 'needs_input', { waitingTool: 'Edit', external: true, usage: usage(184_000) }],
    ['work', 'working', { ...work, usage: usage(184_000, true), favorite: true }],
    ['idle', 'idle', { usage: usage(45_200) }],
    ['ext-work', 'working', { ...work, external: true, usage: usage(150_000) }],
    ['ended', 'ended', { resumable: true, usage: usage(184_000, true) }],
    ['ext-ended', 'ended', { external: true, usage: usage(45_200) }],
  ];
  return kinds.map(([name, state, extra]) => ({ id: name, folder: `/srv/${LONG}-${name}`, label: PROMPT, state, lastActivity: minutes(47), ...extra }));
}

/** Gives the page a list that the server does not know. An opened session connects to nothing. */
async function showCards(page: Page, settings: Record<string, string> = {}): Promise<Summary[]> {
  const cards = everyCard();
  await page.route(
    (url) => url.pathname === '/api/sessions',
    (route) => route.fulfill({ json: cards }),
  );
  await page.routeWebSocket(/\/api\/(sessions|external-sessions)\/.*/, () => {});
  await page.addInitScript((entries) => entries.forEach(([key, value]) => localStorage.setItem(key, value)), Object.entries(settings));
  await page.goto('/');
  await expect(list(page).getByRole('listitem')).toHaveCount(cards.length);
  await pageSettled(page);
  return cards;
}

/** The room of the state band at the left of a card: its 1 px border and the widest band (SessionList "State band"). */
const BAND_ROOM = 7;

/** What the user can see of a card: the box of each text line and of each button, cut where the card cuts it. */
const visibleParts = (card: Locator) =>
  card.evaluate((li, bandRoom) => {
    const seen = (el: Element) => {
      for (let node: Element | null = el; node && node !== li.parentElement; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (Number(style.opacity) === 0 || style.visibility === 'hidden') return false;
      }
      return true;
    };
    type Part = { name: string; left: number; right: number; top: number; bottom: number; cut: boolean };
    const parts: Part[] = [];
    const add = (name: string, el: Element, rect: DOMRect) => {
      const part = { name, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, cut: false };
      for (let node: Element | null = el; node && li.contains(node); node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
        const clip = node.getBoundingClientRect();
        if (part.right > clip.right + 1 || part.left < clip.left - 1 || part.bottom > clip.bottom + 3) part.cut = true;
        part.left = Math.max(part.left, clip.left);
        part.right = Math.min(part.right, clip.right);
        part.top = Math.max(part.top, clip.top);
        part.bottom = Math.min(part.bottom, clip.bottom);
      }
      if (part.right - part.left > 1 && part.bottom - part.top > 1) parts.push(part);
      else if (rect.width > 1) parts.push({ ...part, cut: true });
    };
    for (const button of li.querySelectorAll('button:not(.session-entry)')) {
      // Of an icon button only the icon is visible: on the phone its touch area is larger.
      if (seen(button)) add(`button ${button.getAttribute('aria-label') ?? button.textContent}`, button, (button.querySelector('svg') ?? button).getBoundingClientRect());
    }
    const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement!;
      if (!node.textContent!.trim() || parent.closest('button:not(.session-entry), .visually-hidden') || !seen(parent)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const place = parent.closest('.session-card-line') ? 'request box: ' : '';
      for (const rect of range.getClientRects()) add(place + node.textContent!.trim(), parent, rect);
    }
    const card = li.getBoundingClientRect();
    const outside = parts.filter((part) => part.left < card.left - 0.5 || part.right > card.right + 0.5 || part.bottom > card.bottom + 0.5).map((part) => part.name);
    const underBand = parts.filter((part) => part.left < card.left + bandRoom).map((part) => part.name);
    // The boxes of two text lines one above the other can touch by the height of a descender. A cut text has a box for its ellipsis too.
    const overlapping = parts.flatMap((a, index) =>
      parts
        .slice(index + 1)
        .filter((b) => a.name !== b.name)
        .filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4)
        .map((b) => `${a.name} / ${b.name}`),
    );
    return { names: parts.map((part) => part.name), cut: parts.filter((part) => part.cut).map((part) => part.name), outside, underBand, overlapping };
  }, BAND_ROOM);

const THEMES = ['light', 'dark', 'dark-blue'];
const LOOKS = ['vexel', 'windows11'];

/** The texts and the icon buttons that show in `scope` with too little contrast. */
async function unreadableTexts(page: Page, scope: Locator, step: string): Promise<string[]> {
  const unreadable: string[] = [];
  await pageSettled(page);
  // Each element with a text of its own that shows, buttons with only an icon included.
  const targets = await scope.locator('*').evaluateAll((all) =>
    all.flatMap((el, index) => {
      const text = [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== '');
      const icon = el.matches('button') && el.querySelector('svg') !== null;
      // `contrastOf` does not see a gradient: `unified-look.spec.ts` checks the text of the primary buttons on it.
      return (text || icon) && !el.closest('.visually-hidden, .button-primary') && el.checkVisibility({ opacityProperty: true }) ? [index] : [];
    }),
  );
  expect(targets.length, step).toBeGreaterThan(0);
  for (const index of targets) {
    const target = scope.locator('*').nth(index);
    const icon = (await target.textContent())?.trim() === '';
    const ratio = await contrastOf(target);
    // An icon needs 3:1 (WCAG 1.4.11).
    if (ratio < (icon ? 3 : READABLE)) unreadable.push(`${step}: "${icon ? await target.getAttribute('aria-label') : await target.textContent()}" ${ratio.toFixed(2)}`);
  }
  return unreadable;
}

/** Texts of a card that no width may cut (SessionList "Width"). */
const NEVER_CUT = /^(Needs Input|Running|Idle|Ended|External|\d+%|\$[\d,.]+|\*|\d+m ago|\+2|·|12 min|button .*)$/;

test.describe('cards', () => {
  // plan-unified_ui/REQ-28, REQ-30 to REQ-33, plan-needs_input_signal/REQ-11: every list width shows the whole card
  for (const width of [180, 316, 480]) {
    test(`in a list ${width} px wide no card has a covered or lost part, at rest and under the pointer`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const cards = await showCards(page, { 'ai-client.list-width': String(width) });
      expect((await list(page).boundingBox())!.width).toBeCloseTo(width, 0);
      for (const { folder, id, state } of cards) {
        const card = item(page, folder);
        const heights: number[] = [];
        for (const place of ['at rest', 'under the pointer']) {
          await card.scrollIntoViewIfNeeded();
          if (place === 'at rest') await page.mouse.move(1, 1);
          else await card.hover();
          await pageSettled(page);
          heights.push((await card.boundingBox())!.height);
          const parts = await visibleParts(card);
          const step = `${id} ${place}`;
          expect.soft(parts.overlapping, `${step}: overlapping`).toEqual([]);
          expect.soft(parts.outside, `${step}: outside the card`).toEqual([]);
          expect.soft(parts.underBand, `${step}: under the state band`).toEqual([]);
          expect.soft(parts.cut.filter((name) => NEVER_CUT.test(name)), `${step}: cut`).toEqual([]);
          if (place === 'under the pointer') {
            const buttons = ['Rename', ...(state === 'ended' ? ['Dismiss'] : []), ...(id === 'ended' ? ['Resume'] : []), ...(id.startsWith('ask') ? ['Reply'] : [])];
            expect.soft(parts.names, step).toEqual(expect.arrayContaining(buttons.map((name) => `button ${name}`)));
          }
        }
        expect.soft(heights[1], `${id}: the card keeps its height under the pointer`).toBeCloseTo(heights[0]!, 0);
      }
      const chips = await list(page).getByRole('group', { name: 'Filter Sessions' }).getByRole('button').evaluateAll((all) => all.map((chip) => chip.getBoundingClientRect().toJSON() as DOMRect));
      const panel = (await list(page).boundingBox())!;
      for (const chip of chips) expect(chip.right, 'a filter stays inside the panel').toBeLessThanOrEqual(panel.x + panel.width);
    });
  }

  // plan-unified_ui/REQ-28, REQ-30; SessionList "Width": the time is never cut
  test('the request box shows its time at every list width, with a long tool name or a long prompt', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const at = new Date(Date.now() - 47 * 60_000).toISOString();
    const base = { state: 'needs_input', lastActivity: at };
    const cards = [
      { ...base, id: 'tool', folder: '/srv/tool', label: 'Write the tests', waitingTool: 'mcp__playwright__browser_navigate' },
      { ...base, id: 'prompt', folder: '/srv/prompt', label: `${PROMPT}, and tell me which customers this change touches` },
    ];
    await page.route(
      (url) => url.pathname === '/api/sessions',
      (route) => route.fulfill({ json: cards }),
    );
    await page.routeWebSocket(/\/api\/sessions\/events$/, () => {});
    const cut: string[] = [];
    await page.goto('/');
    for (const width of [180, 316, 480]) {
      await page.evaluate((value) => localStorage.setItem('ai-client.list-width', value), String(width));
      await page.reload();
      await expect(list(page).getByRole('listitem')).toHaveCount(2);
      await pageSettled(page);
      for (const { id, folder } of cards) {
        const parts = await visibleParts(item(page, folder));
        if (!parts.names.includes('request box: 47m ago') || parts.cut.includes('request box: 47m ago')) cut.push(`${id} at ${width} px`);
      }
    }
    expect(cut, 'the time is cut').toEqual([]);
  });

  // plan-unified_ui/REQ-87, plan-needs_input_signal/REQ-8: the Windows look is checked on the cards that need input
  for (const theme of THEMES) {
    for (const look of LOOKS) {
      const name = look === 'windows11' ? 'every text of a card that needs input is readable in the Windows look and' : 'every text of the list is readable in';
      test(`${name} the ${theme} theme, on a card at rest, under the pointer and open`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        const cards = await showCards(page, { 'ai-client.theme': theme, 'ai-client.look': look });
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('html')).toHaveAttribute('data-look', look);
        const unreadable: string[] = [];
        const check = async (scope: Locator, step: string) => unreadable.push(...(await unreadableTexts(page, scope, step)));
        await check(list(page).getByRole('group', { name: 'Filter Sessions' }), 'filters');
        for (const heading of await list(page).getByRole('heading').all()) await check(heading.locator('xpath=..'), 'list');
        for (const { folder, id } of cards.filter(({ state }) => look === 'vexel' || state === 'needs_input')) {
          const card = item(page, folder);
          await card.scrollIntoViewIfNeeded();
          await card.hover();
          await check(card, `${id} hovered`);
          await entry(page, folder).getByTitle(folder, { exact: true }).click();
          await expect(entry(page, folder)).toHaveAttribute('aria-current', 'true');
          await check(card, `${id} open and hovered`);
          await page.mouse.move(1, 1);
          await check(card, `${id} open`);
        }
        expect([...new Set(unreadable)]).toEqual([]);
      });
    }
  }
});

test.describe('on the phone', () => {
  test.use({ viewport: { width: 320, height: 667 }, hasTouch: true, isMobile: true });

  // plan-needs_input_signal/REQ-8
  test('every text of a card that needs input is readable in the three themes and in both window looks', async ({ page }) => {
    const waiting = (await showCards(page)).filter(({ state }) => state === 'needs_input');
    await expect(page.locator('[data-phone-view="list"]')).toHaveCount(1);
    const unreadable: string[] = [];
    for (const theme of THEMES) {
      for (const look of LOOKS) {
        await page.evaluate((choice) => {
          localStorage.setItem('ai-client.theme', choice.theme);
          localStorage.setItem('ai-client.look', choice.look);
        }, { theme, look });
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('html')).toHaveAttribute('data-look', look);
        for (const { folder, id } of waiting) unreadable.push(...(await unreadableTexts(page, item(page, folder), `${id}, ${theme}, ${look}`)));
      }
    }
    expect(unreadable).toEqual([]);
  });

  // plan-unified_ui/REQ-89, REQ-90, REQ-91, plan-needs_input_signal/REQ-11
  test('at 320 px the filters and the buttons of the cards take a touch 44 px high, with no sideways scroll, and the last card clears the bottom bar', async ({ page }) => {
    const cards = await showCards(page);
    await expect(page.locator('[data-phone-view="list"]')).toHaveCount(1);
    const small: string[] = [];
    const check = async (button: Locator, name: string) => {
      await button.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
      // The height that a finger can hit: what the browser gives at each pixel over the middle of the button.
      const height = await button.evaluate((el) => {
        const { left, width, top, height: own } = el.getBoundingClientRect();
        const hits = (y: number) => el.contains(document.elementFromPoint(left + width / 2, y));
        const middle = top + own / 2;
        let [up, down] = [middle, middle];
        while (up > middle - 40 && hits(up - 0.5)) up -= 0.5;
        while (down < middle + 40 && hits(down + 0.5)) down += 0.5;
        return down - up;
      });
      if (height < 43.5) small.push(`${name}: ${height}`);
    };
    for (const name of ['All', 'Needs input', 'Running', 'Favorites'] as const) await check(filterButton(page, name), name);
    let checked = 0;
    for (const { folder, id } of cards) {
      for (const button of await item(page, folder).locator('button:not(.session-entry)').all()) {
        await expect(button).toBeVisible();
        expect(await button.evaluate((el) => el.checkVisibility({ opacityProperty: true })) || (await button.getAttribute('aria-label')) === 'Mark as Favorite', `${id}: ${await button.getAttribute('aria-label')} shows`).toBe(true);
        await check(button, `${id} ${(await button.getAttribute('aria-label')) ?? 'Reply'}`);
        checked++;
      }
      const parts = await visibleParts(item(page, folder));
      expect(parts.overlapping, `${id}: overlapping`).toEqual([]);
      expect(parts.outside, `${id}: outside the card`).toEqual([]);
      expect(parts.underBand, `${id}: under the state band`).toEqual([]);
      expect(parts.cut.filter((name) => NEVER_CUT.test(name)), `${id}: cut`).toEqual([]);
    }
    // A star and a pencil on each card, "Reply" on two, "Dismiss" on two and "Resume" on one.
    expect(checked).toBe(cards.length * 2 + 5);
    expect(small, 'touch areas under 44 px').toEqual([]);
    expect(await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth, window.visualViewport!.scale])).toEqual([320, 320, 1]);
    const sideways = await list(page).locator('.session-list').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(sideways, 'the cards do not scroll sideways').toBeLessThanOrEqual(0);

    await list(page).locator('.session-list').evaluate((el) => el.scrollTo(0, el.scrollHeight));
    const bar = (await page.getByRole('navigation', { name: 'Main Navigation' }).boundingBox())!;
    const last = (await list(page).getByRole('listitem').last().boundingBox())!;
    expect(last.y + last.height, 'the last card is over the bottom bar').toBeLessThanOrEqual(bar.y + 1);
  });
});
