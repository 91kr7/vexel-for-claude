// e2e of plan-unified_ui, closing check (REQ-87 to REQ-93): one walk over every screen and window, on the PC and on the phone.
// What the specs of the earlier batches prove is not repeated here, e.g. the size of the terminal after a panel (turn-panel, terminal-width),
// the login page (remote-login), the keys and the message field (phone-screen), the cards at each width (session-filters).
/// <reference lib="dom" />
import { execFileSync } from 'node:child_process';
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { clientKey } from './client-keys';
import { READABLE, contrastOf } from './contrast';
import { currentView, pageSettled } from './motion';
import { type OwnServer, startOwnServer } from './own-server';
import { chooseInSessionMenu, moreActions, projectActions, sessionMenu } from './session-menu';

const PHONE = { width: 320, height: 667 };
const KEYBOARD_OPEN = 360;
const TOLERANCE = 1;

let server: OwnServer;

test.setTimeout(300_000);

test.beforeEach(async () => {
  server = await startOwnServer('every-screen');
  const api = await server.pastSession('api', 'api-1', 'Add the invoice filter', 1);
  for (let n = 2; n <= 12; n++) await server.pastSession('api', `api-${n}`, `Old task ${n} with a label that is longer than the width of the phone`, n);
  await server.pastSession('web', 'web-1', 'Fix the menu', 30);
  await rm(await server.pastSession('gone', 'gone-1', 'Work in a folder that is gone', 50), { recursive: true });
  for (let n = 1; n <= 9; n++) await server.pastSession(`tool-${n}`, `tool-${n}-1`, `Work on tool ${n}`, 60 + n);
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: api });
  git('init', '-q', '-b', 'main');
  await writeFile(path.join(api, 'invoice.ts'), 'const total = 1;\n');
  git('add', '.');
  git('commit', '-q', '-m', 'Add the invoice');
  await writeFile(path.join(api, 'invoice.ts'), 'const total = 2;\n');
});

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await server.stop();
});

const railButton = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name, exact: true });
const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const projectRow = (page: Page, name: string) => list(page).locator('.project-row').filter({ has: page.getByText(name, { exact: true }) });
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');
const entry = (page: Page, folder: string) => list(page).locator('.session-entry').filter({ has: page.getByTitle(folder, { exact: true }) });

type Visit = (step: string, scope: Locator) => Promise<void>;

async function startSession(folder: string): Promise<void> {
  const answer = await fetch(`${server.url}/api/sessions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: folder, name: 'Invoice work' }) });
  expect(answer.status).toBe(201);
}

/** Opens each screen and window of the client as the user does, and calls `visit` on it. */
async function everyScreen(page: Page, phone: boolean, visit: Visit): Promise<void> {
  const body = page.locator('body');
  const at = (step: string, scope: Locator) => test.step(step, async () => {
    await expect(scope).toBeVisible();
    await pageSettled(page);
    await visit(step, scope);
  });
  const closeWindow = async (window: Locator) => {
    await page.keyboard.press('Escape');
    await expect(window).toHaveCount(0);
  };
  await page.route('**/api/plan-usage', (route) =>
    route.fulfill({ json: { status: 'ok', limits: [20, 85, 97].map((percent, n) => ({ label: `Limit ${n + 1}`, percent, resetsAt: new Date(Date.now() + 90 * 60_000).toISOString() })) } }));
  await page.route('**/api/past-sessions', async (route) => {
    const response = await route.fetch();
    const groups = (await response.json()) as { sessions: { id: string; runningElsewhere: boolean }[] }[];
    for (const session of groups.flatMap((group) => group.sessions)) if (session.id === 'web-1') session.runningElsewhere = true;
    await route.fulfill({ response, json: groups });
  });
  await page.goto(server.url);
  await expect(list(page)).toContainText('No sessions');
  await at('no session', body);

  await railButton(page, 'Projects').click();
  await expect(projectRow(page, 'gone')).toContainText('Folder not found');
  await at('Projects', body);
  await projectActions(page, 'api').click();
  await at('project menu', sessionMenu(page));
  await closeWindow(sessionMenu(page));
  await projectRow(page, 'api').click();
  await at('name prompt', dialog(page, 'New session'));
  await closeWindow(dialog(page, 'New session'));

  await railButton(page, 'New Claude Code Session').click();
  const chooser = dialog(page, 'New Claude Code Session');
  await chooser.getByRole('radio', { name: 'web', exact: true }).click();
  await chooser.getByRole('textbox', { name: 'Working Directory Path' }).fill('web');
  await page.keyboard.press('Enter');
  await expect(chooser.getByRole('alert')).toHaveText('Enter an absolute path.');
  await at('New session', chooser);
  await closeWindow(chooser);

  await railButton(page, 'Resume').click();
  const resume = dialog(page, 'Resume Session');
  await resume.getByRole('radio', { name: 'Fix the menu', exact: true }).click();
  await expect(resume).toContainText('Running in a terminal');
  await at('Resume', resume);
  await button(resume, 'Resume').click();
  const warning = page.getByRole('alertdialog', { name: 'Session Running in a Terminal' });
  await at('running-elsewhere warning', warning);
  await closeWindow(warning);
  await resume.getByRole('textbox', { name: 'Search Past Sessions' }).fill('zzz');
  await expect(resume).toContainText('No sessions match "zzz"');
  await at('Resume with no match', resume);
  await closeWindow(resume);

  await railButton(page, 'Settings').click();
  const settings = dialog(page, 'Settings');
  for (const name of ['Appearance', 'Shortcuts', 'Processes', 'Remote access', 'Updates']) {
    await settings.getByRole('tab', { name, exact: true }).click();
    // The list replaces "Loading processes…": the texts are read once it is there.
    if (name === 'Processes') await expect(settings.getByRole('list', { name: 'Processes' })).toBeVisible();
    await at(`Settings, ${name}`, settings);
  }
  await closeWindow(settings);
  await button(page.getByRole('banner'), 'Plan Usage').click();
  const usage = dialog(page, 'Plan Usage');
  await expect(usage).toContainText('97%');
  await at('Plan Usage', usage);
  // On the PC, Esc closes it only with the focus inside: a mouse press leaves the focus where it was.
  if (!phone) await button(usage, 'Close').click();
  await closeWindow(usage);

  const api = path.join(server.home, 'api');
  await startSession(api);
  await railButton(page, 'Sessions').click();
  await entry(page, api).click();
  await expect(terminal(page)).toContainText('READY');
  await at('session', body);
  await moreActions(page).click();
  await at('session menu', sessionMenu(page));
  if (phone) {
    await button(sessionMenu(page), 'Rename session').click();
    await at('rename window', dialog(page, 'Rename session'));
    await closeWindow(dialog(page, 'Rename session'));
    await chooseInSessionMenu(page, 'Git changes');
  } else {
    await closeWindow(sessionMenu(page));
    await button(currentView(page), 'Git Explorer').click();
  }
  const git = currentView(page).locator('section[aria-label="Git Explorer"]');
  await git.getByRole('option').first().click();
  await expect(git).toContainText('const total = 2;');
  await at('Git Explorer', git);
  await button(git, 'Close Git Explorer').click();
  await expect(git).toHaveCount(0);
  if (phone) await chooseInSessionMenu(page, 'Subagents');
  else await button(currentView(page), 'Subagents').click();
  const subagents = currentView(page).locator('section[aria-label="Subagents"]');
  await at('Subagents', subagents);
  await button(subagents, 'Close Subagents').click();
  await expect(subagents).toHaveCount(0);

  await currentView(page).getByRole('region', { name: /^Terminal/ }).click();
  await page.keyboard.type('WORK');
  await page.keyboard.press('Enter');
  await expect(currentView(page).locator('.session-header').getByText('Running', { exact: true })).toBeAttached();
  await chooseInSessionMenu(page, 'Terminate session');
  const terminate = page.getByRole('alertdialog', { name: 'Terminate the Session?' });
  await at('terminate confirmation', terminate);
  await button(terminate, 'Terminate').click();
  await expect(currentView(page).locator('.session-header').getByText('Ended', { exact: true })).toBeAttached();
  await at('ended session', body);

  const external = { id: 'external-1', folder: api, label: 'Work in a terminal', state: 'idle', lastActivity: new Date().toISOString(), external: true };
  await page.route('**/api/sessions', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: [external] }) : route.fallback()));
  await page.routeWebSocket(/\/api\/external-sessions\/[^/]+\/conversation$/, (socket) =>
    socket.send(JSON.stringify({ type: 'items', items: [{ kind: 'user', text: 'Add the filter' }, { kind: 'assistant', text: 'The filter is there. See `invoice.ts`.' }] })));
  await page.reload();
  await entry(page, api).click();
  await expect(currentView(page)).toContainText('The filter is there.');
  await at('external session', body);
}

/** The texts of the scope under 4.5:1, without the logo, that AA leaves out. The primary buttons have a gradient, that `unified-look.spec.ts` checks. */
async function unreadableTexts(scope: Locator): Promise<string[]> {
  const count = await scope.evaluate((root) => {
    document.querySelectorAll('[data-text-check]').forEach((el) => el.removeAttribute('data-text-check'));
    const texts = [root, ...root.querySelectorAll('*')].filter((el) => {
      const text = el.matches('input:not([type="radio"], [type="checkbox"]), textarea') || [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== '');
      return text && !el.closest('.visually-hidden, .logo-mark, .button-primary,.message-avatar-claude, .xterm, :disabled, script, style') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    });
    texts.forEach((el, index) => el.setAttribute('data-text-check', String(index)));
    return texts.length;
  });
  expect(count, 'texts on the screen').toBeGreaterThan(0);
  const found: string[] = [];
  for (let index = 0; index < count; index++) {
    const target = scope.page().locator(`[data-text-check="${index}"]`);
    const what = await target.evaluate((el) => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? { text: el.value || el.placeholder, pseudo: el.value === '' ? '::placeholder' : undefined } : { text: el.textContent!.slice(0, 40), pseudo: undefined }));
    const ratio = await contrastOf(target, what.pseudo);
    if (ratio < READABLE) found.push(`"${what.text}" ${ratio.toFixed(2)}`);
  }
  return [...new Set(found)];
}

/** Each control that a finger cannot hit over 44 px of height, once it is scrolled into view: too low, or covered. */
const smallTargets = (scope: Locator) =>
  scope.evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>('button, [role="tab"], [role="option"], label:has(input[type="radio"])')].flatMap((el) => {
      if (el.closest('.xterm') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return [];
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const { left, width, top, height } = el.getBoundingClientRect();
      const hits = (y: number) => el.contains(document.elementFromPoint(left + width / 2, y));
      const middle = top + height / 2;
      let [up, down] = [middle, middle];
      while (up > middle - 40 && hits(up - 0.5)) up -= 0.5;
      while (down < middle + 40 && hits(down + 0.5)) down += 0.5;
      // `elementFromPoint` rounds the point, so a 44 px button beside another element measures 43.
      return down - up < 43 ?[`${el.getAttribute('aria-label') ?? el.textContent!.slice(0, 40)}: ${down - up}`] : [];
    }),
  );

/** Sideways scroll of the page, and the controls past its edges that no row of their own scrolls to. */
const sidewaysFaults = (page: Page) =>
  page.evaluate(() => {
    const right = document.documentElement.clientWidth;
    const scrollsInside = (el: Element) => {
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
        if (['auto', 'scroll'].includes(getComputedStyle(up).overflowX) && up.scrollWidth > up.clientWidth) return true;
      }
      return false;
    };
    window.scrollTo(500, 0);
    const scrolled = window.scrollX;
    window.scrollTo(0, 0);
    const past = [...document.querySelectorAll('button, input, h1, h2, h3, [role="tab"]')].filter((el) => {
      const box = el.getBoundingClientRect();
      return box.width > 1 && !el.closest('.xterm') && el.checkVisibility({ visibilityProperty: true }) && (box.left < -0.5 || box.right > right + 0.5) && !scrollsInside(el);
    });
    return [...(scrolled === 0 ? [] : [`the page scrolls ${scrolled}`]), ...past.map((el) => el.getAttribute('aria-label') ?? el.textContent!.slice(0, 40))];
  });

/** Presses Tab through the scope from its first button, up to the terminal, and gives the stops with no visible focus. */
async function stopsWithNoRing(page: Page, scope: Locator): Promise<{ stops: number; hidden: string[] }> {
  // A key press first: the browser shows the ring of a scripted focus only after the keyboard was used.
  await page.keyboard.press('Shift');
  await scope.locator('button:not(:disabled)').first().focus();
  const hidden: string[] = [];
  await scope.evaluate(() => document.querySelectorAll('[data-tab-stop]').forEach((el) => el.removeAttribute('data-tab-stop')));
  let stops = 0;
  for (; stops < 150; stops++) {
    if (stops > 0) await page.keyboard.press('Tab');
    const stop = await scope.evaluate((root) => {
      const active = document.activeElement!;
      if (!root.contains(active) || active === document.body || active.hasAttribute('data-tab-stop') || active.closest('.xterm')) return null;
      active.setAttribute('data-tab-stop', '');
      const probe = document.createElement('i');
      probe.style.color = 'var(--color-focus-ring)';
      active.parentElement!.append(probe);
      const ring = getComputedStyle(probe).color;
      probe.remove();
      let shows = false;
      for (let el: Element | null = active, up = 0; el && up < 4; el = el.parentElement, up++) {
        const style = getComputedStyle(el);
        shows ||= (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 && style.outlineColor === ring) || style.boxShadow.includes(ring) || style.borderTopColor === ring;
      }
      return { shows, name: active.getAttribute('aria-label') ?? active.textContent!.slice(0, 40) };
    });
    if (stop === null) break;
    if (!stop.shows) hidden.push(stop.name);
  }
  return { stops, hidden };
}

/** Stands in for the on-screen keyboard: Chromium has no real one. */
async function openKeyboard(page: Page): Promise<void> {
  await page.evaluate((height) => {
    Object.defineProperty(window.visualViewport!, 'height', { configurable: true, get: () => height });
    window.visualViewport!.dispatchEvent(new Event('resize'));
  }, KEYBOARD_OPEN);
  await pageSettled(page);
}

for (const [device, use] of [
  ['the PC', { viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false }],
  ['the phone', { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true }],
] as const) {
  test.describe(`on ${device}`, () => {
    test.use(use);
    const phone = use.isMobile;

    // plan-unified_ui/REQ-87
    for (const theme of ['light', 'dark', 'dark-blue']) {
      test(`${theme}: every text of every screen and window is readable`, async ({ page }) => {
        await page.addInitScript((name) => localStorage.setItem('ai-client.theme', name), theme);
        const unreadable: string[] = [];
        await everyScreen(page, phone, async (step, scope) => {
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
          for (const text of await unreadableTexts(scope)) unreadable.push(`${step}: ${text}`);
        });
        expect(unreadable).toEqual([]);
      });
    }

    // plan-unified_ui/REQ-93: the walk plays effects, and none with reduced motion; the cursor of the terminal still blinks
    test('the windows and menus play their effects, and with reduced motion none plays', async ({ page }) => {
      await page.addInitScript(() => {
        const played: string[] = [];
        (window as unknown as { __played: string[] }).__played = played;
        for (const type of ['animationstart', 'transitionrun']) {
          document.addEventListener(type, (event) => {
            const target = event.target as Element;
            const longest = Math.max(0, ...target.getAnimations({ subtree: true }).map((animation) => Number(animation.effect?.getComputedTiming().duration)));
            if (longest > 0 && !target.closest('.xterm')) played.push(`${type} ${target.className} ${longest} ms`);
          }, true);
        }
      });
      const played = () => page.evaluate(() => (window as unknown as { __played: string[] }).__played.splice(0));
      const quiet: string[] = [];
      const moving: string[] = [];
      let reduced = false;
      const visit: Visit = async (step) => {
        const effects = await played();
        if (reduced) moving.push(...effects.map((effect) => `${step}: ${effect}`));
        else if (/menu|prompt|New session|^Resume$|Appearance|Plan Usage|confirmation/.test(step) && effects.length === 0) quiet.push(step);
        // The cursor blinks only with the focus in the terminal: on the phone a tap gives the focus to the message field.
        if (step === 'session' && reduced && !phone) {
          await currentView(page).getByRole('region', { name: /^Terminal/ }).click();
          await expect
            .poll(() => terminal(page).locator('.xterm-cursor').evaluate((el) => parseFloat(getComputedStyle(el).animationDuration) > 0 && getComputedStyle(el).animationName !== 'none'), { message: 'the cursor blinks' })
            .toBe(true);
        }
      };
      await everyScreen(page, phone, visit);
      expect(quiet, 'windows and menus with no effect').toEqual([]);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await server.stop();
      server = await startOwnServer('every-screen-reduced');
      reduced = true;
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const [project, label] of [['api', 'Add the invoice filter'], ['web', 'Fix the menu'], ['gone', 'Work in a folder that is gone']] as const) {
        const folder = await server.pastSession(project, `${project}-1`, label, 1);
        if (project === 'gone') await rm(folder, { recursive: true });
        if (project === 'api') {
          execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: folder });
          await writeFile(path.join(folder, 'invoice.ts'), 'const total = 2;\n');
        }
      }
      await everyScreen(page, phone, visit);
      expect(moving, 'effects with reduced motion').toEqual([]);
    });
  });
}

test.describe('on the PC, with the keyboard', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // plan-unified_ui/REQ-88
  test('Tab goes through every screen and window with a visible focus', async ({ page }) => {
    const hidden: string[] = [];
    await everyScreen(page, false, async (step, scope) => {
      const found = await stopsWithNoRing(page, scope);
      expect(found.stops, `${step}: stops`).toBeGreaterThan(0);
      hidden.push(...found.hidden.map((name) => `${step}: ${name}`));
    });
    expect(hidden).toEqual([]);
  });

  // plan-unified_ui/REQ-88 — scenario "the user works with the keyboard only"
  test('with Tab and Enter the user opens a session, its menu and Settings, and the focus comes back', async ({ page }) => {
    const api = path.join(server.home, 'api');
    await startSession(api);
    await page.goto(server.url);
    await expect(entry(page, api)).toBeVisible();
    const tabTo = async (target: Locator, key: 'Tab' | 'Shift+Tab') => {
      for (let presses = 0; presses < 60 && !(await target.evaluate((el) => el === document.activeElement)); presses++) await page.keyboard.press(key);
      await expect(target).toBeFocused();
    };
    await tabTo(entry(page, api), 'Tab');
    await page.keyboard.press('Enter');
    await expect(terminal(page)).toContainText('READY');
    // The terminal takes Tab for Claude Code: the shortcut gives the focus back to the list.
    await page.keyboard.press(clientKey('Alt+l'));
    await expect(entry(page, api)).toBeFocused();
    await tabTo(moreActions(page), 'Tab');
    await page.keyboard.press('Enter');
    await expect(sessionMenu(page).locator('button:focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(moreActions(page)).toBeFocused();
    await tabTo(railButton(page, 'Settings'), 'Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(dialog(page, 'Settings')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(railButton(page, 'Settings')).toBeFocused();
  });
});

test.describe('on the narrowest phone', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  // plan-unified_ui/REQ-89, REQ-90, REQ-91: each control is scrolled into view, so one that a bar covers for good fails too
  test('every control of every screen and window takes a touch 44 px high, free of the bars, with no sideways scroll', async ({ page }) => {
    const faults: string[] = [];
    await everyScreen(page, true, async (step, scope) => {
      for (const what of await smallTargets(scope)) faults.push(`${step}, touch: ${what}`);
      for (const what of await sidewaysFaults(page)) faults.push(`${step}, sideways: ${what}`);
    });
    expect(faults).toEqual([]);
  });

  // plan-unified_ui/REQ-91: `phone-screen.spec.ts` checks the terminal and the Resume window
  test('with the keyboard open, the last project and the fields and buttons of the windows can be reached', async ({ page }) => {
    await page.goto(server.url);
    await railButton(page, 'Projects').tap();
    await list(page).getByRole('textbox', { name: 'Search projects' }).tap();
    await openKeyboard(page);
    const last = list(page).locator('.project-row').last();
    await last.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    expect(await last.evaluate((el) => {
      const { left, bottom } = el.getBoundingClientRect();
      return bottom <= window.visualViewport!.height + 1 && el.contains(document.elementFromPoint(left + 60, bottom - 4));
    }), 'the last project shows above the keyboard').toBe(true);

    const aboveKeyboard = async (window: Locator, field: Locator) => {
      await field.tap();
      await pageSettled(page);
      for (const target of [field, button(window, 'Start Session')]) {
        const box = (await target.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(KEYBOARD_OPEN + TOLERANCE);
      }
      await page.keyboard.press('Escape');
      await expect(window).toHaveCount(0);
    };
    await projectRow(page, 'api').tap();
    const prompt = dialog(page, 'New session');
    await aboveKeyboard(prompt, prompt.getByRole('textbox', { name: 'Session name' }));
    await page.evaluate(() => {
      Reflect.deleteProperty(window.visualViewport!, 'height');
      window.visualViewport!.dispatchEvent(new Event('resize'));
    });
    await railButton(page, 'New Claude Code Session').tap();
    await openKeyboard(page);
    const chooser = dialog(page, 'New Claude Code Session');
    await aboveKeyboard(chooser, chooser.getByRole('textbox', { name: 'Working Directory Path' }));
  });

  // plan-unified_ui/REQ-17, REQ-37, REQ-91: `phone-screen.spec.ts` turns the phone on an open session
  test('a turned phone keeps the filter of the projects and the open Resume window, whole on the screen', async ({ page }) => {
    await page.goto(server.url);
    await railButton(page, 'Projects').tap();
    const favorites = list(page).getByRole('group', { name: 'Filter Projects' }).getByRole('button', { name: 'Favorites', exact: true });
    await favorites.tap();
    await projectRow(page, 'api').waitFor({ state: 'detached' });
    await railButton(page, 'Resume').tap();
    const resume = dialog(page, 'Resume Session');
    const search = resume.getByRole('textbox', { name: 'Search Past Sessions' });
    await search.fill('Old task');
    for (const size of [{ width: 667, height: 320 }, PHONE]) {
      await page.setViewportSize(size);
      await pageSettled(page);
      await expect(search).toHaveValue('Old task');
      for (const target of [resume, search, button(resume, 'Resume'), button(resume, 'Close (Esc)')]) await expect(target).toBeInViewport({ ratio: 0.99 });
      const last = resume.getByRole('radio').last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
      await expect(favorites).toHaveAttribute('aria-pressed', 'true');
    }
  });
});
