// e2e of plan-claude_sessions_client-ui_redesign, batch visual-language, brought to the one dark theme of plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark.
/// <reference lib="dom" />
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';

type Rgba = [number, number, number, number];

const repoRoot = path.resolve(import.meta.dirname, '..');
let projectsRoot: string;
const createdIds: string[] = [];

test.use({ colorScheme: 'light' });

test.beforeAll(async () => {
  projectsRoot = await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-visual-'));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const terminal = (page: Page) => page.locator('.xterm-rows');

async function openSession(page: Page, request: APIRequestContext, name: string): Promise<void> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder);
  const response = await request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  createdIds.push(((await response.json()) as { id: string }).id);
  await page.goto('/');
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText('READY');
}

/** Resolves any CSS colour, composited bottom-up over the earlier layers, to opaque sRGB through a canvas. */
function composite(page: Page, layers: string[]): Promise<Rgba> {
  return page.evaluate((cssColours) => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    ctx.canvas.width = ctx.canvas.height = 1;
    for (const colour of cssColours) {
      ctx.fillStyle = colour;
      ctx.fillRect(0, 0, 1, 1);
    }
    return [...ctx.getImageData(0, 0, 1, 1).data] as [number, number, number, number];
  }, layers);
}

function tokens(page: Page, names: string[]): Promise<Record<string, string>> {
  return page.evaluate((list) => {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(list.map((n) => [n, style.getPropertyValue(n).trim()]));
  }, names);
}

function luminance([r, g, b]: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Colour of the first non-transparent background from the element up to the root. */
function effectiveBackground(locator: Locator): Promise<string> {
  return locator.evaluate((el) => {
    for (let node: Element | null = el; node; node = node.parentElement) {
      const bg = getComputedStyle(node).backgroundColor;
      if (bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') return bg;
    }
    return 'rgb(255, 255, 255)';
  });
}

async function resolved(page: Page, css: string): Promise<Rgba> {
  return composite(page, ['#fff', css]);
}
const surfaces = ['--bg-canvas', '--bg-surface-1', '--bg-surface-2', '--bg-surface-3', '--role-card-active'];

// plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-1: the client is dark on a light system and stays the same when the system turns dark
test('the client is dark on a light system and does not change when the system turns dark', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: 'New Claude Code Session' })).toBeVisible();

  const lightBg = await resolved(page, await effectiveBackground(page.locator('body')));
  const lightText = await resolved(page, await page.locator('body').evaluate((b) => getComputedStyle(b).color));
  expect(luminance(lightBg), 'dark page background').toBeLessThan(0.05);
  expect(luminance(lightText), 'light page text').toBeGreaterThan(0.5);

  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await resolved(page, await effectiveBackground(page.locator('body')))).toEqual(lightBg);
  expect(await resolved(page, await page.locator('body').evaluate((b) => getComputedStyle(b).color))).toEqual(lightText);
});

// plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-2, WebEntry: the page declares color-scheme dark only
test('the page declares only the dark colour scheme for native controls', async ({ page }) => {
  await page.goto('/');
  const content = await page.locator('meta[name="color-scheme"]').getAttribute('content');
  expect(content?.trim()).toBe('dark');
  expect(await page.locator('html').evaluate((el) => getComputedStyle(el).colorScheme)).toBe('dark');
});

// ThemeTokens, plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-1: one set only, the system theme changes no token
test('the system theme changes no surface or text token', async ({ page }) => {
  await page.goto('/');
  const names = [...surfaces, '--text-primary', '--text-muted', '--accent-primary'];
  const light = await tokens(page, names);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await tokens(page, names)).toEqual(light);
});

// plan-claude_sessions_client-ui_redesign/REQ-6
test('with no internet connection the page and a session load their font and icons from the client only', async ({ page, request, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const external: string[] = [];
  const fontResponses: { url: string; status: number }[] = [];
  await page.context().route(
    (url) => url.origin !== origin && !['data:', 'blob:'].includes(url.protocol),
    async (route) => {
      external.push(route.request().url());
      await route.abort('internetdisconnected');
    },
  );
  page.on('response', (r) => {
    if (r.request().resourceType() === 'font') fontResponses.push({ url: r.url(), status: r.status() });
  });

  await openSession(page, request, 'offline');
  await page.evaluate(() => document.fonts.ready);

  expect(external, 'requests to servers outside the client').toEqual([]);
  expect(fontResponses.length, 'the UI font is downloaded').toBeGreaterThan(0);
  for (const f of fontResponses) {
    expect(new URL(f.url).origin).toBe(origin);
    expect(f.status).toBe(200);
  }
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')),
  );
  expect(new Set(loaded), 'Roboto Flex and Roboto Mono are loaded').toEqual(new Set(['Roboto Flex', 'Roboto Mono']));
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Resume', exact: true }).locator('svg.icon')).toBeVisible();
});

// plan-claude_sessions_client-ui_redesign/REQ-6: no style shipped with the client points to another server
test('the built page and stylesheets reference no external resource', async () => {
  const distDir = path.join(repoRoot, 'dist/web');
  const html = await readFile(path.join(distDir, 'index.html'), 'utf8');
  expect(html).not.toMatch(/(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i);
  const cssFiles = (await readdir(path.join(distDir, 'assets'))).filter((f) => f.endsWith('.css'));
  expect(cssFiles.length).toBeGreaterThan(0);
  for (const file of cssFiles) {
    const css = await readFile(path.join(distDir, 'assets', file), 'utf8');
    expect(css, file).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//i);
    expect(css, file).not.toMatch(/@import\s+(?:url\()?\s*["']?(?:https?:)?\/\//i);
  }
});

// plan-claude_sessions_client-ui_redesign/REQ-7
test('each bundled font and icon set is recorded with its source, version and an existing licence file', async () => {
  const notices = await readFile(path.join(repoRoot, 'THIRD-PARTY-NOTICES.md'), 'utf8');
  // Only the entries of files shipped in the repository; npm dependencies and Electron are not copied into it.
  const entries = notices.split(/^## /m).slice(1).filter((entry) => entry.includes('Files →'));
  expect(entries.length).toBeGreaterThanOrEqual(2);

  for (const entry of entries) {
    const title = entry.split('\n', 1)[0]!;
    expect(entry, `${title}: source`).toMatch(/https?:\/\//);
    const paths = [...entry.matchAll(/`([^`]+)`/g)].map((m) => m[1]!).filter((p) => p.includes('/') && !p.startsWith('@'));
    // ThirdPartyNotices: the version, or where the files were taken when no version is recorded.
    const takenFrom = paths.some((p) => !p.startsWith('src/'));
    expect(/\b\d+\.\d+\.\d+\b/.test(entry) || takenFrom, `${title}: package version or where it was taken`).toBe(true);
    expect(entry, `${title}: licence`).toMatch(/licen[cs]e/i);
    const licenceFiles = paths.filter((p) => /(LICENSE|OFL|COPYING)[^/]*$/i.test(p));
    expect(licenceFiles.length, `${title}: licence file named`).toBeGreaterThan(0);
    for (const p of paths) expect(existsSync(path.join(repoRoot, p)), `${title}: ${p} exists`).toBe(true);
  }

  expect(notices).toContain('src/web/fonts/roboto-flex-latin.woff2');
  expect(notices).toContain('src/web/fonts/roboto-mono-latin.woff2');
  expect(notices).toContain('src/web/fonts/OFL.txt');
  expect(notices).toContain('src/web/icons/Icons.tsx');
  expect(notices).toContain('src/web/icons/LICENSE');
  expect(await readFile(path.join(repoRoot, 'src/web/fonts/OFL.txt'), 'utf8')).toMatch(/SIL OPEN FONT LICENSE\s+Version 1\.1/i);
  expect(await readFile(path.join(repoRoot, 'src/web/icons/LICENSE'), 'utf8')).toMatch(/ISC License/i);
});

// plan-claude_sessions_client-ui_redesign/REQ-7: every font or image file shipped from src/web has an entry
test('every font and image asset in the client sources is named in the third-party notices', async () => {
  const notices = await readFile(path.join(repoRoot, 'THIRD-PARTY-NOTICES.md'), 'utf8');
  const assets = (await readdir(path.join(repoRoot, 'src/web'), { recursive: true }))
    .filter((f) => /\.(woff2?|ttf|otf|eot|svg|png|jpe?g|gif|webp|ico|avif)$/i.test(f))
    .map((f) => path.posix.join('src/web', f.split(path.sep).join('/')));
  expect(assets.length).toBeGreaterThan(0);
  for (const asset of assets) expect(notices, asset).toContain(asset);
});
