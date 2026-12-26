// e2e of plan-dark_blue_theme, batch shared-shapes. The server reads the fixture Claude Code folder E2E_CLAUDE_DIR.
/// <reference lib="dom" />
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { E2E_CLAUDE_DIR } from './claude-dir';
import { pageSettled } from './motion';
import { settingsButton, settingsPopup } from './settings';

type Theme = 'light' | 'dark';
const THEMES: Theme[] = ['light', 'dark'];

let projectsRoot: string;

test.beforeEach(async () => {
  await rm(E2E_CLAUDE_DIR, { recursive: true, force: true });
  await mkdir(path.join(E2E_CLAUDE_DIR, 'projects'), { recursive: true });
  projectsRoot = await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-shared-shapes-'));
});

test.afterEach(async () => {
  await rm(projectsRoot, { recursive: true, force: true });
});

test.afterAll(async () => {
  await rm(E2E_CLAUDE_DIR, { recursive: true, force: true });
});

const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });

/** A project folder with one past conversation, so the Resume dialog and the project list show a row. */
async function pastConversation(name: string): Promise<{ folder: string; prompt: string }> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder, { recursive: true });
  const id = randomUUID();
  const prompt = `Work in ${name}`;
  const dir = path.join(E2E_CLAUDE_DIR, 'projects', folder.replaceAll('/', '-'));
  await mkdir(dir, { recursive: true });
  const common = { cwd: folder, sessionId: id, isSidechain: false };
  const lines = [
    { ...common, type: 'user', message: { role: 'user', content: prompt } },
    { ...common, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] } },
  ];
  await writeFile(path.join(dir, `${id}.jsonl`), lines.map((line) => JSON.stringify(line)).join('\n') + '\n');
  return { folder, prompt };
}

async function openIn(page: Page, theme: Theme, look: 'macos' | 'windows11' = 'macos'): Promise<void> {
  await page.goto('/');
  await page.evaluate(
    ([t, l]) => {
      localStorage.setItem('ai-client.theme', t);
      localStorage.setItem('ai-client.look', l);
    },
    [theme, look],
  );
  await page.reload();
  if (theme === 'light') await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  else await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'light');
  await expect(rail(page)).toBeVisible();
}

/**
 * The focused control shows a ring (outline or box-shadow) that no ancestor with clipped overflow cuts.
 * A visually hidden input (e.g. the radio of a choice card) shows its ring on its label.
 */
function focusRing(page: Page): Promise<{ name: string; ring: boolean; clippedBy: string | null }> {
  return page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (!active || active === document.body) return { name: 'body', ring: false, clippedBy: null };
    const ringOf = (el: Element) => {
      const s = getComputedStyle(el);
      const outlineWidth = s.outlineStyle !== 'none' ? parseFloat(s.outlineWidth) : 0;
      const outlineVisible = outlineWidth > 0 && !/rgba\(.*,\s*0\)$/.test(s.outlineColor) && s.outlineColor !== 'transparent';
      const shadowVisible = s.boxShadow !== 'none' && /(rgb|rgba)\(/.test(s.boxShadow);
      // A ring drawn with box-shadow is a crisp spread around the box: no offset and no blur.
      const spreads = [...s.boxShadow.matchAll(/(-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px/g)]
        .filter((m) => m[1] === '0' && m[2] === '0' && m[3] === '0')
        .map((m) => parseFloat(m[4] as string));
      const extent = outlineVisible ? Math.max(outlineWidth + parseFloat(s.outlineOffset), 0) : Math.max(...spreads, 0);
      return { visible: outlineVisible || shadowVisible, extent };
    };
    const own = getComputedStyle(active);
    const box0 = active.getBoundingClientRect();
    const hidden = own.opacity === '0' || box0.width <= 1 || box0.height <= 1 || own.clipPath !== 'none' || own.clip !== 'auto';
    let holder: Element = active;
    let ring = ringOf(holder);
    if (!ring.visible || hidden) {
      const label = active.closest('label');
      if (label) {
        holder = label;
        ring = ringOf(label);
      }
    }
    const name = `${holder.tagName.toLowerCase()}.${[...holder.classList].join('.')} "${(active.getAttribute('aria-label') ?? active.textContent ?? '').trim().slice(0, 40)}"`;
    const r = holder.getBoundingClientRect();
    const outer = { left: r.left - ring.extent, top: r.top - ring.extent, right: r.right + ring.extent, bottom: r.bottom + ring.extent };
    for (let node = holder.parentElement; node; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const b = node.getBoundingClientRect();
      const box = { left: b.left + node.clientLeft, top: b.top + node.clientTop, right: b.left + node.clientLeft + node.clientWidth, bottom: b.top + node.clientTop + node.clientHeight };
      const cut =
        (s.overflowX !== 'visible' && (outer.left < box.left - 0.5 || outer.right > box.right + 0.5)) ||
        (s.overflowY !== 'visible' && (outer.top < box.top - 0.5 || outer.bottom > box.bottom + 0.5));
      const at = (x: { left: number; top: number; right: number; bottom: number }) => [x.left, x.top, x.right, x.bottom].map((n) => Math.round(n * 10) / 10).join(',');
      if (cut) return { name, ring: ring.visible, clippedBy: `${node.tagName.toLowerCase()}.${[...node.classList].join('.')} [ring ${at(outer)} / box ${at(box)}]` };
    }
    return { name, ring: ring.visible, clippedBy: null };
  });
}

/** Presses Tab until the focus comes back to a control already seen (or `max` times) and checks every stop. */
async function tabThrough(page: Page, where: string, max = 40): Promise<number> {
  const seen = new Set<string>();
  let stops = 0;
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const key = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return 'body';
      const path: number[] = [];
      for (let n: Element | null = el; n && n.parentElement; n = n.parentElement) path.push([...n.parentElement.children].indexOf(n));
      return path.join('/');
    });
    if (key === 'body') continue;
    if (seen.has(key)) break;
    seen.add(key);
    stops += 1;
    const result = await focusRing(page);
    expect.soft(result.ring, `${where}: ${result.name} shows a focus ring`).toBe(true);
    expect.soft(result.clippedBy, `${where}: ${result.name} ring is not cut`).toBeNull();
  }
  return stops;
}

// plan-dark_blue_theme/REQ-4 — scenario "the keyboard focus stays visible"
for (const theme of THEMES) {
  test(`${theme}: every control of the page reached with Tab shows a focus ring that nothing cuts`, async ({ page }) => {
    await pastConversation('charlie');
    await openIn(page, theme);
    await rail(page).getByRole('button', { name: 'Projects', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Session List' }).locator('.project-row')).toHaveCount(1);
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    // The rows rise in a cascade when the list opens: the rings are measured at rest.
    await pageSettled(page);
    expect(await tabThrough(page, `${theme} page`), 'Tab reaches some controls').toBeGreaterThan(3);
  });

  test(`${theme}: every control of the Settings popup reached with Tab shows a focus ring that nothing cuts`, async ({ page }) => {
    await openIn(page, theme);
    await settingsButton(page).click();
    const popup = settingsPopup(page);
    await expect(popup).toBeVisible();
    for (const section of ['Appearance', 'Shortcuts', 'Updates']) {
      await popup.getByRole('tab', { name: section, exact: true }).click();
      // The shown panel rises 4 px as it fades in: the rings are measured at rest.
      await pageSettled(page);
      expect(await tabThrough(page, `${theme} Settings ${section}`), `${section}: Tab reaches some controls`).toBeGreaterThan(1);
    }
  });
}
