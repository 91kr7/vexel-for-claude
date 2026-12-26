// e2e of plan-unified_ui, batch look-and-settings: the text contrast in the three themes, Settings and the plan usage on the phone, the plan usage popover.
import { type Locator, type Page, expect, test } from '@playwright/test';
import { pageSettled } from './motion';
import { settingsButton, settingsPopup } from './settings';

const PHONE = { width: 390, height: 844 };
const MENUS = ['Appearance', 'Shortcuts', 'Processes', 'Remote access', 'Updates'];
// Rounding of fractional layout sizes.
const TOLERANCE = 1;

const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const usageButton = (page: Page) => button(page.getByRole('banner'), 'Plan Usage');
const usageView = (page: Page) => page.getByRole('dialog', { name: 'Plan Usage', exact: true });
const box = async (target: Locator) => (await target.boundingBox())!;

async function planUsage(page: Page, body: unknown): Promise<() => number> {
  let reads = 0;
  await page.route(
    (url) => url.pathname === '/api/plan-usage',
    (route) => {
      reads += 1;
      return route.fulfill({ json: body });
    },
  );
  return () => reads;
}
const limits = (count: number) => ({
  status: 'ok',
  limits: Array.from({ length: count }, (_, n) => ({ label: `Limit ${n + 1}`, percent: 40 + n, resetsAt: new Date(Date.now() + 90 * 60_000).toISOString() })),
});

/** The sheet is whole on the screen, takes its width, and its close button is a touch target. */
async function expectSheet(page: Page, sheet: Locator): Promise<void> {
  await pageSettled(page);
  const frame = await box(sheet);
  expect(frame.x).toBeGreaterThanOrEqual(-TOLERANCE);
  expect(frame.y).toBeGreaterThanOrEqual(0);
  expect(frame.width).toBeGreaterThanOrEqual(PHONE.width - TOLERANCE);
  expect(frame.y + frame.height).toBeLessThanOrEqual(PHONE.height + TOLERANCE);
  const close = await box(button(sheet, 'Close (Esc)'));
  expect(Math.min(close.width, close.height), 'the close button is a touch target').toBeGreaterThanOrEqual(44);
}

for (const theme of ['light', 'dark', 'dark-blue']) {
  // plan-unified_ui/REQ-87, REQ-4, ThemeTokens rules: text reaches 4.5:1, the focus and accent outlines 3:1, on the page and on the window glass
  test(`${theme}: every text tone reaches its contrast on the page, on the primary button, in the terminal and on the window glass`, async ({ page }) => {
    await page.goto('/');
    await page.evaluate((name) => document.documentElement.setAttribute('data-theme', name), theme);
    await settingsButton(page).click();
    await expect(settingsPopup(page)).toBeVisible();
    const failures = await settingsPopup(page).evaluate((frame) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      const colour = (parent: Element, value: string) => {
        const probe = document.createElement('i');
        probe.style.color = value;
        parent.append(probe);
        const found = getComputedStyle(probe).color;
        probe.remove();
        return found;
      };
      const luminance = (layers: string[]) => {
        for (const layer of layers) {
          context.fillStyle = layer;
          context.fillRect(0, 0, 1, 1);
        }
        const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((c) => {
          const s = c / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const page = document.body;
      const dim = colour(page, 'var(--color-backdrop)');
      const glass = colour(page, 'color-mix(in srgb, var(--bg-surface-1) 60%, transparent)');
      const found: string[] = [];
      const check = (what: string, below: string[], over: string, needed: number) => {
        const [a, b] = [luminance(below), luminance([...below, over])];
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (ratio < needed) found.push(`${what}: ${ratio.toFixed(2)} < ${needed}`);
      };
      const token = (name: string, parent: Element = page) => colour(parent, `var(${name})`);
      const status = [['--emerald-400', '--emerald-500-15'], ['--amber-400', '--amber-500-15'], ['--rose-400', '--rose-500-15']] as const;
      const texts = ['--text-primary', '--text-secondary', '--text-muted', '--accent-text', ...status.map(([text]) => text)];
      for (const surface of ['--bg-canvas', '--bg-surface-1', '--bg-surface-2', '--bg-surface-3', '--role-card-active']) {
        for (const text of texts) check(`${text} on ${surface}`, [token(surface)], token(text), 4.5);
        for (const [text, tint] of status) check(`${text} on its tint over ${surface}`, [token(surface), token(tint)], token(text), 4.5);
        check(`--accent-primary on ${surface}`, [token(surface)], token('--accent-primary'), 3);
      }
      check('--on-accent on the accent', [token('--accent-primary')], token('--on-accent'), 4.5);
      const root = getComputedStyle(document.documentElement);
      for (const fill of ['--primary-fill', '--primary-fill-hover'])
        for (const stop of root.getPropertyValue(fill).match(/#[0-9a-f]{6}/gi) ?? ['no gradient'])
          check(`--on-primary on ${stop} of ${fill}`, [stop], token('--on-primary'), 4.5);
      check('terminal text', [token('--term-bg')], token('--term-fg'), 4.5);
      check('selected terminal text', [token('--term-bg'), token('--term-selection')], token('--term-fg'), 4.5);
      for (const mark of ['--term-match-bg', '--term-match-current-bg']) check(`terminal text on ${mark}`, [token(mark)], token('--term-fg'), 4.5);
      if (document.documentElement.dataset.theme === 'light')
        for (const name of ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'])
          for (const ansi of [`--term-ansi-${name}`, `--term-ansi-bright-${name}`]) check(ansi, [token('--term-bg')], token(ansi), 4.5);
      for (const surface of ['--bg-canvas', '--bg-surface-1', '--bg-surface-2', '--bg-surface-3', '--role-card-active', '--term-bg'])
        for (const [what, layers] of [['window', [dim, glass]], ['menu', [glass]]] as const) {
          const below = [token(surface), ...layers];
          for (const text of texts) check(`${text} on the ${what} glass over ${surface}`, below, token(text, frame), 4.5);
        }
      return found;
    });
    expect(failures).toEqual([]);
  });
}

// plan-unified_ui/REQ-21, PlanUsagePopover: with many limits the view stays in the window and its last limit can be reached
test('a long plan usage view fits a low window, and the user can scroll to its last limit', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await planUsage(page, limits(14));
  await page.goto('/');
  await usageButton(page).click();
  const items = usageView(page).getByRole('listitem');
  await expect(items).toHaveCount(14);
  await pageSettled(page);
  const panel = await box(usageView(page));
  expect(panel.x + panel.width).toBeLessThanOrEqual(1280);
  expect(panel.y + panel.height).toBeLessThanOrEqual(600);
  await items.last().scrollIntoViewIfNeeded();
  await expect(items.last()).toBeInViewport();
});

test.describe('phone', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  // plan-unified_ui/REQ-82, REQ-85, SettingsDialog "Phone layout": the sections of the PC, in the same order, in a sheet
  test('Settings is a sheet with the sections of the PC and "Updates" last', async ({ page }) => {
    await page.goto('/');
    await settingsButton(page).tap();
    const settings = settingsPopup(page);
    await expectSheet(page, settings);
    const menu = settings.getByRole('tablist', { name: 'Settings sections' });
    await expect(menu).toHaveAttribute('aria-orientation', 'horizontal');
    await expect(menu.getByRole('tab')).toHaveText(MENUS);
    for (const item of await menu.getByRole('tab').all()) expect((await box(item)).height, 'a menu item is a touch target').toBeGreaterThanOrEqual(44);
  });

  // plan-unified_ui/REQ-83, REQ-85: each section has the fields of the PC interface
  test('each section of Settings has the same fields on the phone as on the PC', async ({ page, browser, baseURL }) => {
    const fields = async (target: Page, press: 'tap' | 'click') => {
      await target.goto(baseURL!);
      await settingsButton(target)[press]();
      const found: Record<string, string[]> = {};
      for (const name of MENUS) {
        await settingsPopup(target).getByRole('tab', { name, exact: true })[press]();
        const panel = settingsPopup(target).getByRole('tabpanel');
        await expect(panel).toBeVisible();
        const controls = panel.locator('input, [role="switch"], button');
        await expect(controls.first()).toBeVisible();
        const own = name === 'Processes' ? panel.getByRole('button', { name: 'Refresh', exact: true }) : controls;
        found[name] = await own.evaluateAll((all) => all.map((el) => el.getAttribute('aria-label') ?? (el as HTMLInputElement).labels?.[0]?.textContent ?? el.textContent ?? ''));
      }
      return found;
    };
    const pc = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });
    try {
      const onPc = await fields(await pc.newPage(), 'click');
      expect(onPc['Remote access']!.length, 'fields of "Remote access"').toBeGreaterThanOrEqual(5);
      expect(await fields(page, 'tap')).toEqual(onPc);
    } finally {
      await pc.close();
    }
  });

  // plan-unified_ui/REQ-20, REQ-21, PlanUsagePopover "phone layout": a sheet, one read at each opening, closed by its button only
  test('the plan usage is a sheet with one read at each opening, and a tap on the dark layer does not close it', async ({ page }) => {
    const reads = await planUsage(page, limits(2));
    await page.goto('/');
    await usageButton(page).tap();
    await expect(usageView(page).getByRole('progressbar')).toHaveCount(2);
    await expect(usageView(page)).toContainText('40%');
    await expectSheet(page, usageView(page));
    await page.touchscreen.tap(PHONE.width / 2, 60);
    await expect(usageView(page)).toBeVisible();
    await button(usageView(page), 'Close (Esc)').tap();
    await expect(usageView(page)).toHaveCount(0);
    expect(reads()).toBe(1);
    await usageButton(page).tap();
    await expect(usageView(page).getByRole('progressbar')).toHaveCount(2);
    expect(reads()).toBe(2);
  });

  // plan-unified_ui/REQ-21: the "not available" state in the sheet
  test('the plan usage sheet says that the usage is not available, with no figure', async ({ page }) => {
    await planUsage(page, { status: 'unavailable' });
    await page.goto('/');
    await usageButton(page).tap();
    await expect(usageView(page)).toContainText('Plan usage is not available');
    await expect(usageView(page).getByRole('progressbar')).toHaveCount(0);
    await expect(usageView(page)).not.toContainText('%');
  });
});
