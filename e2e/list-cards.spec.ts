// e2e of plan-dark_blue_theme, batch list-cards: the keyboard focus on the project cards.
// The tests write past conversations in the fixture Claude Code folder, so this spec runs in the claude-dir group.
/// <reference lib="dom" />
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { E2E_CLAUDE_DIR } from './claude-dir';

type Theme = 'light' | 'dark';

let projectsRoot: string;
const createdIds: string[] = [];

test.beforeEach(async () => {
  await rm(E2E_CLAUDE_DIR, { recursive: true, force: true });
  await mkdir(path.join(E2E_CLAUDE_DIR, 'projects'), { recursive: true });
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-list-cards-')));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  await rm(projectsRoot, { recursive: true, force: true });
});

test.afterAll(async () => {
  await rm(E2E_CLAUDE_DIR, { recursive: true, force: true });
});

const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const sessionList = (page: Page) => page.getByRole('region', { name: 'Session List' });
const explorer = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Git Explorer', exact: true });

async function openIn(page: Page, theme: Theme = 'dark', look: 'macos' | 'windows11' = 'macos'): Promise<void> {
  await page.addInitScript(
    ([t, l]) => {
      localStorage.setItem('ai-client.theme', t);
      localStorage.setItem('ai-client.look', l);
    },
    [theme, look] as const,
  );
  await page.goto('/');
  await expect(rail(page)).toBeVisible();
}

/** A project folder with one past conversation whose first prompt is `prompt`. */
async function pastConversation(name: string, prompt = `Work in ${name}`): Promise<{ folder: string; prompt: string }> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder, { recursive: true });
  const id = randomUUID();
  const dir = path.join(E2E_CLAUDE_DIR, 'projects', folder.replace(/[^A-Za-z0-9]/g, '-'));
  await mkdir(dir, { recursive: true });
  const common = { cwd: folder, sessionId: id, isSidechain: false };
  const lines = [
    { ...common, type: 'user', message: { role: 'user', content: prompt } },
    { ...common, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] } },
  ];
  await writeFile(path.join(dir, `${id}.jsonl`), lines.map((line) => JSON.stringify(line)).join('\n') + '\n');
  return { folder, prompt };
}

/** The focused element shows a ring drawn inside its edge: an outline with an inward offset, or an inset box-shadow. */
function ringInside(target: Locator) {
  return target.evaluate((el) => {
    const s = getComputedStyle(el);
    const outlineWidth = s.outlineStyle !== 'none' ? parseFloat(s.outlineWidth) : 0;
    const outline = outlineWidth > 0 && s.outlineColor !== 'rgba(0, 0, 0, 0)';
    if (outline) return { ring: true, inside: parseFloat(s.outlineOffset) + outlineWidth <= 0.01, detail: `outline ${s.outlineWidth} offset ${s.outlineOffset}` };
    const shadows = s.boxShadow === 'none' ? [] : s.boxShadow.split(/,(?![^(]*\))/).map((part) => part.trim());
    const outer = shadows.filter((part) => !part.endsWith('inset') && /0px 0px 0px [\d.]+px$/.test(part));
    return { ring: shadows.some((part) => part.endsWith('inset')) || outer.length > 0, inside: outer.length === 0, detail: s.boxShadow };
  });
}

async function expectFocusInside(target: Locator, what: string): Promise<void> {
  await expect(target, `${what} has the focus`).toBeFocused();
  const result = await ringInside(target);
  expect(result.ring, `${what}: focus ring shown (${result.detail})`).toBe(true);
  expect(result.inside, `${what}: focus ring inside the edge (${result.detail})`).toBe(true);
}

const git = (folder: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: folder, encoding: 'utf8' }).trim();

async function repositoryAt(parent: string, relative: string): Promise<string> {
  const root = path.join(parent, relative);
  await mkdir(root, { recursive: true });
  git(root, 'init', '-q', '-b', 'main');
  await writeFile(path.join(root, 'README.md'), 'hello\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'first');
  return root;
}

async function openExplorer(page: Page, request: APIRequestContext, folder: string): Promise<void> {
  const started = await request.post('/api/sessions', { data: { path: folder } });
  expect(started.status()).toBe(201);
  createdIds.push(((await started.json()) as { id: string }).id);
  await openIn(page);
  await sessionList(page).getByTitle(folder, { exact: true }).click();
  await expect(page.locator('.xterm-rows')).toContainText(`CWD:${folder}`);
  await page.getByRole('main').locator('.session-header').getByRole('button', { name: 'Git Explorer', exact: true }).click();
  await expect(explorer(page)).toBeVisible();
}

// ListStyles, plan-dark_blue_theme/REQ-4: the keyboard focus ring of a card or dense row is drawn inside its edge
test('keyboard focus on a project card, a file row and a commit row draws the ring inside the edge', async ({ page, request }) => {
  const past = await pastConversation('golf');
  await openIn(page);
  await rail(page).getByRole('button', { name: 'Projects', exact: true }).click();
  const projectRow = sessionList(page).locator('.project-row').filter({ has: page.getByText(past.folder, { exact: true }) });
  await expect(projectRow).toHaveCount(1);
  await projectRow.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expectFocusInside(projectRow, 'project card');

  const repo = await repositoryAt(projectsRoot, 'focus-repo');
  await writeFile(path.join(repo, 'a.txt'), 'alpha\n');
  await writeFile(path.join(repo, 'b.txt'), 'beta\n');
  await openExplorer(page, request, repo);
  const options = explorer(page).getByRole('listbox', { name: 'Changed files', exact: true }).getByRole('option');
  await expect(options).toHaveCount(2);
  await options.first().focus();
  await page.keyboard.press('ArrowDown');
  await expectFocusInside(options.nth(1), 'file row');

  await explorer(page).getByRole('tab', { name: 'History', exact: true }).click();
  const commit = explorer(page).locator('[aria-label="Commits"]').getByRole('button').first();
  await expect(commit).toBeVisible();
  await commit.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expectFocusInside(commit, 'commit row');
});
