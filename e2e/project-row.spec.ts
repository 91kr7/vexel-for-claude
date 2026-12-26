// e2e of plan-ui_restyle, batch project-row. The server reads the fixture Claude Code folder E2E_CLAUDE_DIR.
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { E2E_CLAUDE_DIR } from './claude-dir';
import { pageSettled } from './motion';
import { projectActions, sessionMenu } from './session-menu';

let projectsRoot: string;

test.beforeEach(async () => {
  await rm(E2E_CLAUDE_DIR, { recursive: true, force: true });
  await mkdir(path.join(E2E_CLAUDE_DIR, 'projects'), { recursive: true });
  // The macOS temp folder is 44 characters longer than /tmp: the long path would make a Claude Code project folder name
  // longer than 255 bytes. /private/tmp keeps it close to its length on Linux.
  const tempRoot = process.platform === 'darwin' ? '/private/tmp' : os.tmpdir();
  projectsRoot = await mkdtemp(path.join(tempRoot, 'ai-client-e2e-project-row-'));
});

test.afterEach(async () => {
  await rm(projectsRoot, { recursive: true, force: true });
});

test.afterAll(async () => {
  await rm(E2E_CLAUDE_DIR, { recursive: true, force: true });
});

const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const railButton = (page: Page, name: string) => rail(page).getByRole('button', { name, exact: true });
const panel = (page: Page) => page.getByRole('region', { name: 'Session List' });
const rows = (page: Page) => panel(page).locator('.project-row');
const row = (page: Page, folder: string) => rows(page).filter({ has: page.getByText(folder, { exact: true }) });
const item = (page: Page, folder: string) => panel(page).locator('li').filter({ has: page.locator('.project-row').getByText(folder, { exact: true }) });
const pathText = (page: Page, folder: string) => row(page, folder).getByText(folder, { exact: true });
const nameText = (page: Page, folder: string) => row(page, folder).getByText(path.basename(folder), { exact: true });
const markButton = (page: Page, folder: string) => item(page, folder).getByRole('button', { name: 'Mark as Favorite', exact: true });
const unmarkButton = (page: Page, folder: string) => item(page, folder).getByRole('button', { name: 'Remove Favorite', exact: true });
const nameDialog = (page: Page) => page.getByRole('dialog', { name: 'New session' });
const isFavoriteRequest = (url: URL) => url.pathname === '/api/projects/favorite';

async function project(name: string, modified: Date): Promise<string> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder, { recursive: true });
  const id = `${path.basename(name)}-session`;
  const dir = path.join(E2E_CLAUDE_DIR, 'projects', folder.replaceAll('/', '-'));
  await mkdir(dir, { recursive: true });
  const common = { cwd: folder, sessionId: id, isSidechain: false };
  const lines = [
    { ...common, type: 'user', message: { role: 'user', content: `Work in ${name}` } },
    { ...common, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] } },
  ];
  const file = path.join(dir, `${id}.jsonl`);
  await writeFile(file, lines.map((line) => JSON.stringify(line)).join('\n') + '\n');
  await utimes(file, modified, modified);
  return folder;
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);

async function openProjects(page: Page): Promise<void> {
  const loaded = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/past-sessions');
  await railButton(page, 'Projects').click();
  await loaded;
}

/** Projects A and B, A the most recent, with the list open and the pointer away from the rows. */
async function twoProjects(page: Page) {
  const a = await project('alpha', hoursAgo(1));
  const b = await project('bravo', hoursAgo(2));
  await page.goto('/');
  await openProjects(page);
  await expect(rows(page)).toHaveCount(2);
  await page.mouse.move(5, 5);
  return { a, b };
}

/** The value the browser computes for a CSS property set to `value` on a probe element. */
async function computed(page: Page, property: 'color' | 'backgroundColor', value: string): Promise<string> {
  return page.evaluate(
    ([prop, val]) => {
      const probe = document.createElement('div');
      probe.style[prop as 'color'] = val!;
      document.body.append(probe);
      const result = getComputedStyle(probe)[prop as 'color'];
      probe.remove();
      return result;
    },
    [property, value],
  );
}

async function focusedShowsRing(page: Page): Promise<boolean> {
  const ring = await computed(page, 'color', 'var(--color-focus-ring)');
  return page.evaluate((ringColour) => {
    const el = document.activeElement;
    if (!el) return false;
    const s = getComputedStyle(el);
    const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && s.outlineColor === ringColour;
    return outline || s.boxShadow.includes(ringColour);
  }, ring);
}

/** Opacity the user sees: the product of the opacities of the element and its ancestors. */
const seenOpacity = (locator: Locator) =>
  locator.evaluate((el) => {
    let value = 1;
    for (let node: Element | null = el; node; node = node.parentElement) value *= Number(getComputedStyle(node).opacity);
    return value;
  });

const starFilled = (button: Locator) => button.locator('svg').evaluate((svg) => svg.classList.contains('icon-filled'));

/** Records, from page load, the computed animation of a star button each time it starts to carry the class "pop". */
const recordPops = () =>
  `(() => {
    window.__pops = [];
    const hadPop = new WeakMap();
    const check = (el) => {
      const hasPop = el.classList.contains('pop');
      if (hasPop && !hadPop.get(el)) window.__pops.push(getComputedStyle(el).animationName);
      hadPop.set(el, hasPop);
    };
    new MutationObserver((records) => {
      const touched = new Set();
      for (const r of records) {
        if (r.type === 'attributes' && r.target instanceof Element) touched.add(r.target);
        for (const node of r.addedNodes) if (node instanceof Element) for (const el of [node, ...node.querySelectorAll('*')]) touched.add(el);
      }
      for (const el of touched) if (el.classList.contains('star-button')) check(el);
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  })()`;
const pops = (page: Page) => page.evaluate(() => (window as unknown as { __pops: string[] }).__pops);

// plan-ui_restyle/REQ-12, REQ-23, plan-unified_ui/REQ-39
test('a row with a long path shows no "New session" label and no path tooltip, and the star and "⋯" cover no text of it', async ({ page }) => {
  const long = await project(`deep/${'very-long-folder-segment-'.repeat(4)}end/project-with-a-very-long-name-that-the-row-has-to-cut`, hoursAgo(1));
  await page.goto('/');
  await openProjects(page);
  await row(page, long).hover();
  await expect.poll(() => seenOpacity(markButton(page, long))).toBeGreaterThan(0);

  await expect(item(page, long)).not.toContainText('New session');
  await pathText(page, long).hover();
  const titles = await pathText(page, long).evaluate((el) => {
    const found: string[] = [];
    for (let node: Element | null = el; node && node.tagName !== 'LI'; node = node.parentElement) if (node.hasAttribute('title')) found.push(node.tagName);
    return found;
  });
  expect(titles, 'elements with a title around the path').toEqual([]);

  expect(await pathText(page, long).evaluate((el) => el.scrollWidth > el.clientWidth), 'the long path is cut').toBe(true);
  // The project rows rise in cascade (plan-ui_transitions/REQ-17): they are measured at rest.
  await pageSettled(page);
  const boxOf = async (target: Locator) => (await target.boundingBox())!;
  const menu = await boxOf(projectActions(page, path.basename(long)));
  const star = await boxOf(markButton(page, long));
  for (const target of [nameText(page, long), pathText(page, long), row(page, long).locator('time')]) {
    const text = await boxOf(target);
    for (const cover of [menu, star]) {
      const apart = text.x + text.width <= cover.x + 0.5 || cover.x + cover.width <= text.x + 0.5 || text.y + text.height <= cover.y + 0.5 || cover.y + cover.height <= text.y + 0.5;
      expect(apart, `${JSON.stringify(text)} clear of ${JSON.stringify(cover)}`).toBe(true);
    }
  }
});

// plan-ui_restyle/REQ-14, REQ-15, REQ-16, REQ-28
test('an unmarked star is a hidden outline that shows on row hover; a marked star is always shown, filled', async ({ page }) => {
  const { a, b } = await twoProjects(page);
  await expect.poll(() => seenOpacity(markButton(page, b)), 'hidden with no hover and no focus').toBe(0);
  await row(page, b).hover();
  await expect.poll(() => seenOpacity(markButton(page, b)), 'outline on row hover').toBeGreaterThan(0);
  expect(await starFilled(markButton(page, b))).toBe(false);

  await row(page, a).hover();
  await markButton(page, a).click();
  await expect(unmarkButton(page, a)).toHaveCount(1);
  await page.mouse.move(5, 5);
  await expect.poll(() => seenOpacity(unmarkButton(page, a)), 'a marked star stays shown').toBe(1);
  await expect.poll(() => seenOpacity(markButton(page, b))).toBe(0);
  expect(await starFilled(unmarkButton(page, a))).toBe(true);
});

// plan-ui_restyle/REQ-17, REQ-24 — scenario "The user marks a project from the star next to its name"
test('a click on the outline star marks the project with a short pop, starts no session, and the pop never plays on load or from another page', async ({ page, context }) => {
  await context.addInitScript(recordPops());
  const { a, b } = await twoProjects(page);
  await row(page, b).hover();
  await markButton(page, b).click();
  await expect(unmarkButton(page, b)).toHaveCount(1);
  await expect.poll(() => pops(page)).toHaveLength(1);
  expect(await pops(page), 'an animation runs').not.toEqual(['none']);
  await expect(unmarkButton(page, b)).not.toHaveClass(/\bpop\b/);
  await page.mouse.move(5, 5);
  await expect.poll(() => seenOpacity(unmarkButton(page, b))).toBe(1);
  await expect(nameDialog(page)).toHaveCount(0);

  await row(page, b).hover();
  await unmarkButton(page, b).click();
  await expect(markButton(page, b)).toHaveCount(1);
  expect(await pops(page), 'no pop on unmark').toHaveLength(1);

  const other = await context.newPage();
  await other.goto('/');
  await openProjects(other);
  await row(page, a).hover();
  await markButton(page, a).click();
  await expect(unmarkButton(other, a)).toHaveCount(1);
  expect(await pops(other), 'no pop for a mark from another page').toEqual([]);

  await page.reload();
  await openProjects(page);
  await expect(unmarkButton(page, a)).toHaveCount(1);
  expect(await pops(page), 'no pop on load').toEqual([]);
});

// plan-ui_restyle/REQ-18 — scenario "No pop with reduced motion"
test('with reduced motion the star fills with no animation', async ({ page, context }) => {
  await context.addInitScript(recordPops());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { a } = await twoProjects(page);
  await row(page, a).hover();
  await markButton(page, a).click();
  await expect(unmarkButton(page, a)).toHaveCount(1);
  expect(await starFilled(unmarkButton(page, a))).toBe(true);
  for (const pop of await pops(page)) expect(pop, 'no animation under reduced motion').toBe('none');
});

// plan-ui_restyle/REQ-26, REQ-27, REQ-28, plan-unified_ui/REQ-88 — scenario "The star works from the keyboard"
test('Tab goes row, star, "⋯"; the star shows on focus with the ring on a row that is not hovered', async ({ page }) => {
  const { a, b } = await twoProjects(page);
  await panel(page).getByRole('group', { name: 'Filter Projects' }).getByRole('button', { name: 'Favorites', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(row(page, a)).toBeFocused();
  await expect.poll(() => seenOpacity(markButton(page, a)), 'outline on row focus').toBeGreaterThan(0);
  await expect.poll(() => seenOpacity(markButton(page, b)), 'other rows stay hidden').toBe(0);

  await page.keyboard.press('Tab');
  await expect(markButton(page, a)).toBeFocused();
  await expect(markButton(page, a)).toHaveAccessibleName('Mark as Favorite');
  await expect.poll(() => seenOpacity(markButton(page, a)), 'full opacity on its own focus').toBe(1);
  expect(await focusedShowsRing(page), 'focus ring on the star').toBe(true);
  expect(await starFilled(markButton(page, a))).toBe(false);

  await page.keyboard.press('Enter');
  await expect(unmarkButton(page, a)).toHaveAccessibleName('Remove Favorite');
  expect(await starFilled(unmarkButton(page, a))).toBe(true);
  await expect(nameDialog(page)).toHaveCount(0);

  await unmarkButton(page, a).focus();
  await page.keyboard.press('Tab');
  await expect(projectActions(page, 'alpha')).toBeFocused();
  expect(await focusedShowsRing(page), 'focus ring on "⋯"').toBe(true);
});

// plan-ui_restyle/REQ-13, REQ-24 — scenario "A click on the row still starts a session"
test('a click on the star or on "⋯" starts no session; a click on the row opens the session start', async ({ page }) => {
  const { b } = await twoProjects(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(isFavoriteRequest, async (route) => {
    await held;
    await route.continue();
  });
  await row(page, b).hover();
  await markButton(page, b).click();
  await expect(nameDialog(page)).toHaveCount(0);
  release();
  await expect(unmarkButton(page, b)).toHaveCount(1);

  await projectActions(page, 'alpha').click();
  await expect(sessionMenu(page)).toBeVisible();
  await expect(nameDialog(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(sessionMenu(page)).toHaveCount(0);

  const rowBox = (await row(page, b).boundingBox())!;
  await page.mouse.click(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height - 6);
  await expect(nameDialog(page)).toBeVisible();
  await expect(nameDialog(page)).toContainText('bravo');
});
