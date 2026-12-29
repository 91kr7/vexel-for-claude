// e2e of plan-needs_input_signal, batch session-card-state: the pulses of the card of a session that starts to need input.
// Hosted sessions run the fake CLI. The external one is given to the page by the test.
/// <reference lib="dom" />
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Page, type WebSocketRoute, expect, test } from '@playwright/test';
import { currentView, pageSettled } from './motion';
import { chooseInSettings } from './settings';

let projectsRoot: string;
const createdIds: string[] = [];
let events: WebSocketRoute | undefined;

const EXTERNAL = { id: 'ext-asks', folder: '/srv/elsewhere/ext-asks', label: 'Move the invoices', state: 'working', lastActivity: new Date().toISOString(), external: true };

interface Pulsed {
  name: string;
  times: number;
}

// The page shows only the sessions of the running test, and records every start of the pulses of a card.
test.beforeEach(async ({ page }) => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-needs-card-')));
  const own = (session: { folder?: unknown } | undefined) => typeof session?.folder === 'string' && session.folder.startsWith(projectsRoot + path.sep);
  await page.route(
    (url) => url.pathname === '/api/sessions',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      await route.fulfill({ response, json: [...((await response.json()) as { folder?: unknown }[]).filter(own), EXTERNAL] });
    },
  );
  await page.routeWebSocket(/\/api\/sessions\/events$/, (ws) => {
    events = ws;
    ws.connectToServer().onMessage((message) => {
      const frame = JSON.parse(String(message)) as { type?: string; session?: { folder?: unknown } };
      if (frame.type !== 'session' || own(frame.session)) ws.send(message);
    });
  });
  await page.addInitScript(() => {
    const pulsed: Pulsed[] = [];
    (window as unknown as { __pulsed: Pulsed[] }).__pulsed = pulsed;
    const known = new WeakSet<Animation>();
    const look = () => {
      for (const animation of document.getAnimations()) {
        if (animation.id !== 'request-pulse' || known.has(animation)) continue;
        known.add(animation);
        const effect = animation.effect as KeyframeEffect;
        const folder = effect.target?.querySelector('[title^="/"]')?.getAttribute('title') ?? '';
        pulsed.push({ name: folder.split('/').pop() ?? '', times: effect.getComputedTiming().iterations ?? 0 });
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
});

test.afterEach(async ({ page, request }) => {
  // A route handler can still wait on the server when a test ends: its error then must not fail the test.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  await rm(projectsRoot, { recursive: true, force: true });
});

test.use({ viewport: { width: 1440, height: 900 } });

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const item = (page: Page, name: string) => list(page).getByRole('listitem').filter({ has: page.locator(`[title$="/${name}"]`) });
const entry = (page: Page, name: string) => item(page, name).locator('.session-entry');
const railButton = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name, exact: true });
const filterButton = (page: Page, name: string) => list(page).getByRole('group', { name: 'Filter Sessions' }).getByRole('button', { name: new RegExp(`^${name}( \\d+)?$`) });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');

/** The cards that pulsed since the page loaded, in order. */
const pulsed = (page: Page) => page.evaluate(() => (window as unknown as { __pulsed: Pulsed[] }).__pulsed.map(({ name }) => name));
const pulsing = (page: Page, name: string) =>
  item(page, name).evaluate((li) => li.getAnimations({ subtree: true }).some((animation) => animation.id === 'request-pulse' && animation.playState === 'running'));

async function postHook(request: APIRequestContext, id: string, event: Record<string, string>): Promise<void> {
  expect((await request.post(`/api/sessions/${id}/hook-events`, { data: event })).status()).toBe(204);
}
const ask = (request: APIRequestContext, id: string) => postHook(request, id, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });

/** Starts a session that works, and gives its id. */
async function start(request: APIRequestContext, name: string): Promise<string> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder);
  const response = await request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  const { id } = (await response.json()) as { id: string };
  createdIds.push(id);
  await postHook(request, id, { hook_event_name: 'UserPromptSubmit', prompt: `Work on ${name}` });
  return id;
}

async function open(page: Page, name: string): Promise<void> {
  await entry(page, name).locator(`[title$="/${name}"]`).click();
  await expectOpen(page, name);
}
const expectOpen = (page: Page, name: string) => expect(terminal(page)).toContainText(`CWD:${path.join(projectsRoot, name)}`);

/** Pulses long enough for an action to land in them. */
const slowPulses = (page: Page) => page.evaluate(() => document.documentElement.style.setProperty('--motion-pulse-cycle', '40000ms'));

// REQ-5 — scenarios "A session that starts to wait turns amber and pulses", "A second request pulses again"
test('a new request pulses its card three times, then it is still, and a second request pulses it again', async ({ page, request }) => {
  const asks = await start(request, 'asks');
  await page.goto('/');
  await expect(entry(page, 'asks')).toContainText('Running');

  await ask(request, asks);
  await expect.poll(() => pulsed(page)).toEqual(['asks']);
  await expect(item(page, 'asks')).toContainText('Needs Input');
  await expect.poll(() => pulsing(page, 'asks'), 'the pulses end').toBe(false);

  await ask(request, asks);
  await expect.poll(() => pulsed(page)).toEqual(['asks', 'asks']);

  events!.send(JSON.stringify({ type: 'session', session: { ...EXTERNAL, state: 'needs_input' } }));
  await expect.poll(() => pulsed(page), 'an external session').toEqual(['asks', 'asks', 'ext-asks']);
  expect(await page.evaluate(() => (window as unknown as { __pulsed: Pulsed[] }).__pulsed.map(({ times }) => times))).toEqual([3, 3, 3]);
});

// REQ-6 — scenarios "The open session starts to wait", "The pulses do not come back"
test('the pulses never play for the open session, for a request older than the page or that came with its card hidden, nor again for the same request', async ({ page, request }) => {
  const [waits, opened, asks, hidden, filtered, last] = [
    await start(request, 'waits-before'),
    await start(request, 'opened'),
    await start(request, 'asks'),
    await start(request, 'list-hidden'),
    await start(request, 'filtered-out'),
    await start(request, 'last'),
  ];
  await ask(request, waits);
  await page.goto('/');
  await expect(item(page, 'waits-before')).toContainText('Needs Input');
  await slowPulses(page);
  await open(page, 'opened');

  await ask(request, opened);
  await expect(item(page, 'opened')).toContainText('Needs Input');
  await ask(request, asks);
  await expect.poll(() => pulsed(page)).toEqual(['asks']);

  await test.step('another filter', async () => {
    await filterButton(page, 'Favorites').click();
    await expect(item(page, 'asks')).toHaveCount(0);
    await ask(request, filtered);
    await filterButton(page, 'All').click();
    await expect(item(page, 'filtered-out')).toContainText('Needs Input');
  });
  await test.step('a hidden list', async () => {
    await railButton(page, 'Sessions').click();
    await expect(item(page, 'asks')).toBeHidden();
    await ask(request, hidden);
    await expect(railButton(page, 'Sessions')).toHaveText(/5/);
    await railButton(page, 'Sessions').click();
    await expect(item(page, 'list-hidden')).toContainText('Needs Input');
  });
  await test.step('the other list', async () => {
    await railButton(page, 'Projects').click();
    await expect(item(page, 'asks')).toHaveCount(0);
    await railButton(page, 'Sessions').click();
    await expect(item(page, 'asks')).toBeVisible();
  });
  await test.step('another theme', () => chooseInSettings(page, 'Light'));
  await test.step('another open session', () => open(page, 'last'));
  await open(page, 'waits-before');

  // A request that does pulse: everything before it has been drawn.
  await ask(request, last);
  await expect.poll(() => pulsed(page)).toEqual(['asks', 'last']);
});

// REQ-9 — scenario "The user has reduced motion"
test('with reduced motion a new request plays no pulses', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const [asks, last] = [await start(request, 'asks'), await start(request, 'last')];
  await page.goto('/');
  await expect(entry(page, 'asks')).toContainText('Running');
  await ask(request, asks);
  await expect(item(page, 'asks')).toContainText('Needs Input');

  // The next request, with motion again, is the first one that pulses.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await ask(request, last);
  await expect.poll(() => pulsed(page)).toEqual(['last']);
});

// REQ-7, REQ-10 — scenario "The user points at a waiting card while it pulses"
test('during the pulses the focus stays, and the card takes a drag, a click and the keyboard, with a visible focus', async ({ page, request }) => {
  const [first, dragged, clicked, typed] = [await start(request, 'first'), await start(request, 'dragged'), await start(request, 'clicked'), await start(request, 'typed')];
  await start(request, 'opened');
  await ask(request, first);
  await page.goto('/');
  await expect(item(page, 'first')).toContainText('Needs Input');
  await slowPulses(page);
  await open(page, 'opened');
  await currentView(page).getByRole('region', { name: /^Terminal/ }).click();
  const focused = () => page.evaluate(() => document.activeElement?.className);
  await expect.poll(focused).toContain('xterm-helper-textarea');

  await ask(request, dragged);
  await expect.poll(() => pulsing(page, 'dragged')).toBe(true);
  expect(await focused(), 'the focus stays in the terminal').toContain('xterm-helper-textarea');

  await test.step('drag', async () => {
    const order = () => list(page).locator('li').filter({ hasText: 'Needs Input' }).locator('[title^="/"]').evaluateAll((all) => all.map((el) => el.getAttribute('title')!.split('/').pop()));
    const before = await order();
    expect([...before].sort()).toEqual(['dragged', 'first']);
    const from = (await item(page, 'dragged').boundingBox())!;
    const to = (await item(page, 'first').boundingBox())!;
    const y = to.y + to.height * (before[0] === 'first' ? 0.25 : 0.75);
    await page.mouse.move(from.x + 20, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 24, from.y + from.height / 2 + 4, { steps: 2 });
    await page.mouse.move(to.x + to.width / 2, y, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2 + 1, y);
    expect(await pulsing(page, 'dragged'), 'the drag is during the pulses').toBe(true);
    await page.mouse.up();
    await expect.poll(order).toEqual([...before].reverse());
  });

  await test.step('click', async () => {
    await ask(request, clicked);
    await expect.poll(() => pulsing(page, 'clicked')).toBe(true);
    await open(page, 'clicked');
    expect(await pulsing(page, 'clicked'), 'the pulses end when the session opens').toBe(false);
  });

  await test.step('keyboard', async () => {
    await ask(request, typed);
    await expect.poll(() => pulsing(page, 'typed')).toBe(true);
    await entry(page, 'typed').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(entry(page, 'typed')).toBeFocused();
    const ring = () =>
      item(page, 'typed').evaluate((li) => {
        const shows = (style: CSSStyleDeclaration) => style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
        const button = document.activeElement!;
        return [li.firstElementChild!, button].some((el) => shows(getComputedStyle(el))) || shows(getComputedStyle(button, '::after'));
      });
    await expect.poll(ring, 'the focus is visible').toBe(true);
    expect(await pulsing(page, 'typed'), 'the keys come during the pulses').toBe(true);
    await page.keyboard.press('Enter');
    await expectOpen(page, 'typed');
  });
});

test.describe('on the phone', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  // REQ-5, REQ-6: the open session stays the open one behind the list
  test('a new request pulses its card once, not again after "Back to the List", and never for the session open behind the list', async ({ page, request }) => {
    const [asks, opened, last] = [await start(request, 'asks'), await start(request, 'opened'), await start(request, 'last')];
    await page.goto('/');
    await expect(page.locator('[data-phone-view="list"]')).toHaveCount(1);
    await expect(entry(page, 'asks')).toContainText('Running');
    await ask(request, asks);
    await expect.poll(() => pulsed(page)).toEqual(['asks']);

    await entry(page, 'opened').locator('[title$="/opened"]').tap();
    await expectOpen(page, 'opened');
    await pageSettled(page);
    await page.getByRole('button', { name: 'Back to the List', exact: true }).tap();
    await expect(item(page, 'asks')).toContainText('Needs Input');
    await ask(request, opened);
    await expect(item(page, 'opened')).toContainText('Needs Input');

    await ask(request, last);
    await expect.poll(() => pulsed(page)).toEqual(['asks', 'last']);
  });
});
