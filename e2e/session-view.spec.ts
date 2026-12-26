// e2e of plan-unified_ui, batch open-session: the header and the footer of the open session in narrow windows, and the focus mark of the terminal.
/// <reference lib="dom" />
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Page, expect, test } from '@playwright/test';
import { currentView, pageSettled } from './motion';

type Session = { folder?: string; state?: string } & Record<string, unknown>;

const LONG_LABEL = 'refactor the whole billing module and then migrate every invoice table to the new schema without downtime please';
const NAME = 'a-project-with-quite-a-long-folder-name';
const USAGE = {
  context: { used: 184_000, window: 200_000 },
  tokens: { input: 1_600, output: 4_400, cacheWrite: 60_000, cacheRead: 912_000 },
  cost: { usd: 128.27, incomplete: true },
};
const WIDTHS = [1100, 740, 667, 600, 520];

let projectsRoot: string;
const createdIds: string[] = [];

test.beforeEach(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-session-view-')));
});

test.afterEach(async ({ page, request }) => {
  // A route handler can still wait on the server when a test ends: its error then must not fail the test.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  await rm(projectsRoot, { recursive: true, force: true });
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');
const terminalPanel = (page: Page) => currentView(page).getByRole('region', { name: /^Terminal/ });

/** Shows only the sessions of the running test, each with all the figures, plus the `extra` ones. */
async function showOwnSessions(page: Page, extra: Session[] = []): Promise<void> {
  const own = (session: Session | undefined) => typeof session?.folder === 'string' && session.folder.startsWith(projectsRoot + path.sep);
  const withFigures = (session: Session) => ({ ...session, usage: USAGE, ...(session.state === 'ended' ? { resumable: true } : {}) });
  await page.route(
    (url) => url.pathname === '/api/sessions',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      const sessions = (await response.json()) as Session[];
      await route.fulfill({ response, json: [...sessions.filter(own).map(withFigures), ...extra] });
    },
  );
  await page.routeWebSocket(/\/api\/sessions\/events$/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) => {
      const frame = JSON.parse(String(message)) as { type?: string; session?: Session };
      if (frame.type !== 'session') ws.send(message);
      else if (frame.session && own(frame.session)) ws.send(JSON.stringify({ ...frame, session: withFigures(frame.session) }));
    });
  });
}

/** A folder that is a git repository, so that the header shows "Git Explorer". */
async function newRepository(): Promise<string> {
  const folder = path.join(projectsRoot, NAME);
  await mkdir(folder);
  await writeFile(path.join(folder, 'README.md'), '# test\n');
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: folder, stdio: 'ignore' });
  git('init', '-q');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  return folder;
}

/** A hosted session with a long label, waiting for a permission. */
async function startWaiting(request: APIRequestContext, folder: string): Promise<string> {
  const started = await request.post('/api/sessions', { data: { path: folder } });
  expect(started.status()).toBe(201);
  const { id } = (await started.json()) as { id: string };
  createdIds.push(id);
  for (const event of [
    { hook_event_name: 'UserPromptSubmit', prompt: LONG_LABEL },
    { hook_event_name: 'PermissionRequest', tool_name: 'Bash' },
  ]) {
    expect((await request.post(`/api/sessions/${id}/hook-events`, { data: event })).status()).toBe(204);
  }
  return id;
}

async function openFromList(page: Page, folder: string): Promise<void> {
  await page.goto('/');
  await list(page).getByTitle(folder, { exact: true }).click();
}

/** What is wrong in a bar: an item outside it, cut by it, over another item, or a button that something covers. */
function faultsOf(page: Page, bar: '.session-header' | '.session-footer'): Promise<string[]> {
  return currentView(page)
    .locator(bar)
    .evaluate((root) => {
      const faults: string[] = [];
      const nameOf = (el: Element) => el.getAttribute('aria-label') ?? (el.textContent?.trim().slice(0, 30) || el.className);
      const items = [...root.querySelectorAll('h2, button, .status-pill, .session-header-label, .read-only-chip, .session-footer-place, .session-figure')].filter((el) => {
        const { width, height } = el.getBoundingClientRect();
        return width > 0 && height > 0 && el.checkVisibility({ visibilityProperty: true });
      });
      if (items.length < 4) faults.push(`only ${items.length} items`);
      const shortens = (el: Element) => el.matches('h2, .session-header-label, .session-footer-place');
      items.forEach((el, index) => {
        const { left, right, top, bottom } = el.getBoundingClientRect();
        for (let up = el.parentElement; up; up = up === root ? null : up.parentElement) {
          if (up !== root && getComputedStyle(up).overflowX === 'visible') continue;
          const outer = up.getBoundingClientRect();
          if (left < outer.left - 1 || right > outer.right + 1 || top < outer.top - 1 || bottom > outer.bottom + 1) faults.push(`"${nameOf(el)}" is cut by .${up.className}`);
        }
        if (!shortens(el) && !el.matches('.session-figure-tokens') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) faults.push(`"${nameOf(el)}" has its text cut`);
        for (const other of items.slice(index + 1)) {
          if (el.contains(other) || other.contains(el)) continue;
          const next = other.getBoundingClientRect();
          if (Math.min(right, next.right) - Math.max(left, next.left) > 1 && Math.min(bottom, next.bottom) - Math.max(top, next.top) > 1) {
            faults.push(`"${nameOf(el)}" is over "${nameOf(other)}"`);
          }
        }
        if (!el.matches('button')) return;
        for (const x of [left + 3, (left + right) / 2, right - 3]) {
          const hit = document.elementFromPoint(x, (top + bottom) / 2);
          if (!hit || !el.contains(hit)) faults.push(`"${nameOf(el)}" is covered by ${hit ? `.${hit.className}` : 'nothing'}`);
        }
      });
      return faults;
    });
}

/** At every width, each bar has its buttons in this order and nothing is cut or covered. */
async function expectBarsWhole(page: Page, headerButtons: string[], footerButtons: (string | RegExp)[] | null): Promise<void> {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    await pageSettled(page);
    for (const [bar, names] of [['.session-header', headerButtons], ['.session-footer', footerButtons]] as const) {
      if (!names) continue;
      const buttons = currentView(page).locator(bar).getByRole('button');
      await expect(buttons, `${width} px, ${bar}`).toHaveCount(names.length);
      for (const [index, name] of names.entries()) await expect.soft(buttons.nth(index), `${width} px, ${bar}`).toHaveAccessibleName(name);
      expect.soft(await faultsOf(page, bar), `${width} px, ${bar}`).toEqual([]);
    }
  }
}

const TEXT_SIZE = ['Smaller text', /^Default text size/, 'Larger text'];

test.describe('narrow windows', () => {
  test.use({ viewport: { width: 1100, height: 800 } });

  // plan-unified_ui/REQ-45, REQ-47, REQ-53
  test('no control of the header and of the footer is cut or covered with a running session', async ({ page, request }) => {
    await showOwnSessions(page);
    const folder = await newRepository();
    await startWaiting(request, folder);
    await openFromList(page, folder);
    await expect(terminal(page)).toContainText('READY');
    await expect(currentView(page).locator('.session-figure-tokens')).toBeVisible();
    await expectBarsWhole(page, ['Git Explorer', 'Subagents', 'Search', 'Interrupt', 'More actions'], TEXT_SIZE);
  });

  // plan-unified_ui/REQ-52, REQ-53
  test('no control of the header and of the footer is cut or covered with an ended session', async ({ page, request }) => {
    await showOwnSessions(page);
    const folder = await newRepository();
    const id = await startWaiting(request, folder);
    await openFromList(page, folder);
    await expect(terminal(page)).toContainText('READY');
    expect((await request.post(`/api/sessions/${id}/stop`)).ok()).toBe(true);
    await expect(currentView(page).getByRole('button', { name: 'Resume session', exact: true })).toBeVisible();
    await expectBarsWhole(page, ['Git Explorer', 'Subagents', 'Search', 'More actions'], ['Resume session', ...TEXT_SIZE]);
  });

  // plan-unified_ui/REQ-54
  test('no control of the header is cut or covered with an external session', async ({ page }) => {
    const folder = `/srv/external/${NAME}`;
    await showOwnSessions(page, [
      { id: 'external-narrow', folder, label: LONG_LABEL, state: 'needs_input', lastActivity: new Date().toISOString(), external: true, usage: USAGE },
    ]);
    await page.routeWebSocket(/\/api\/external-sessions\/[^/]+\/conversation$/, (ws) => {
      ws.send(JSON.stringify({ type: 'items', items: [{ kind: 'assistant', text: 'Hello from Claude' }] }));
    });
    await openFromList(page, folder);
    await expect(currentView(page)).toContainText('Hello from Claude');
    await expect(currentView(page).locator('.read-only-chip')).toBeVisible();
    await expectBarsWhole(page, ['Subagents', 'Resume Here', 'More actions'], null);
  });
});

// plan-unified_ui/REQ-88
for (const theme of ['dark', 'dark-blue', 'light']) {
  test(`the terminal shows when it has the keyboard focus, ${theme} theme`, async ({ page, request }) => {
    await page.addInitScript((name) => localStorage.setItem('ai-client.theme', name), theme);
    await showOwnSessions(page);
    const folder = await newRepository();
    await startWaiting(request, folder);
    await openFromList(page, folder);
    await expect(terminal(page)).toContainText('READY');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const mark = () => terminalPanel(page).evaluate((el) => `${getComputedStyle(el).boxShadow} ${getComputedStyle(el).borderTopColor}`);

    await page.locator('.xterm-screen').click();
    await expect(page.locator('.xterm-helper-textarea')).toBeFocused();
    await pageSettled(page);
    const focused = await mark();
    await currentView(page).getByRole('button', { name: 'More actions', exact: true }).focus();
    await pageSettled(page);
    expect(await mark()).not.toBe(focused);
  });
}
