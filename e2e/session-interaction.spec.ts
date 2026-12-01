// e2e of plan-claude_sessions_client, batch session-interaction. The server runs the fake CLI (playwright.config.ts).
import { chmod, mkdir, mkdtemp, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { currentView } from './motion';

let projectsRoot: string;
let projectA: string;
let projectB: string;
let locked: string;

test.beforeAll(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-')));
  projectA = path.join(projectsRoot, 'project-a');
  projectB = path.join(projectsRoot, 'project-b');
  locked = path.join(projectsRoot, 'locked');
  for (const dir of [projectA, projectB, locked]) await mkdir(dir);
  await chmod(locked, 0o000);
});

test.afterAll(async () => {
  await chmod(locked, 0o755);
});

const chooser = (page: Page) => page.getByRole('form', { name: 'Choose the Project Folder' });
const pathField = (page: Page) => page.getByRole('textbox', { name: 'Working Directory Path', exact: true });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');
const focusTerminal = (page: Page) => page.locator('.xterm-screen').click();

/** Opens the chooser and waits for its initial listing of the home folder. */
async function openChooser(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: 'New Claude Code Session' }).click();
  await expect(pathField(page)).toHaveValue(os.homedir());
}

async function startSession(page: Page, folder: string): Promise<void> {
  await openChooser(page);
  await pathField(page).fill(folder);
  await page.getByRole('button', { name: 'Start Session' }).click();
  await expect(chooser(page)).toBeHidden();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
  await expect(terminal(page)).toContainText('READY');
}

async function typeLine(page: Page, text: string): Promise<void> {
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

// WebEntry: English page titled "Vexel for Claude" (plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-10, REQ-11)
test('the page is in English and shows no open session', async ({ page }) => {
  await expect(page).toHaveTitle('Vexel for Claude');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1, name: 'Sessions', exact: true })).toBeVisible();
  await expect(page.getByText('No open session.')).toBeVisible();
});

test('the folder chooser opens on the home folder', async ({ page }) => {
  await openChooser(page);
  await expect(chooser(page)).toBeVisible();
  await expect(chooser(page).getByRole('button', { name: '..', exact: true })).toBeVisible();
});

test('the user browses to a project folder and starts a session in it', async ({ page }) => {
  await openChooser(page);
  await pathField(page).fill(projectsRoot);
  await pathField(page).press('Enter');
  await chooser(page).getByRole('button', { name: 'project-a', exact: true }).click();
  await expect(pathField(page)).toHaveValue(projectA);
  await chooser(page).getByRole('button', { name: '..', exact: true }).click();
  await expect(pathField(page)).toHaveValue(projectsRoot);
  await expect(chooser(page).getByRole('button', { name: 'project-b', exact: true })).toBeVisible();
  await chooser(page).getByRole('button', { name: 'project-a', exact: true }).click();
  await page.getByRole('button', { name: 'Start Session' }).click();

  await expect(chooser(page)).toBeHidden();
  await expect(page.getByText('No open session.')).toBeHidden();
  await expect(terminal(page)).toContainText(`CWD:${projectA}`);
  await expect(terminal(page)).toContainText(/ARGS:\["--settings","[^"]*\/ai-client-hooks-[^"]*\/hook-settings\.json"\]/);
});

test('the user sends a message, a slash command and Esc from the keyboard', async ({ page }) => {
  await startSession(page, projectA);
  await focusTerminal(page);
  await typeLine(page, 'ciao');
  await expect(terminal(page)).toContainText('LINE:ciao');
  await typeLine(page, '/help');
  await expect(terminal(page)).toContainText('LINE:/help');
  await page.keyboard.press('Escape');
  await expect(terminal(page)).toContainText('IN:1b');
});

test('"Interrupt" sends Esc and gives focus back to the terminal', async ({ page }) => {
  await startSession(page, projectA);
  await page.getByRole('button', { name: 'Interrupt' }).click();
  await expect(terminal(page)).toContainText('IN:1b');
  await page.keyboard.type('z');
  await expect(terminal(page)).toContainText('IN:7a');
});

test('the response appears while the CLI produces it', async ({ page }) => {
  await startSession(page, projectA);
  await focusTerminal(page);
  await typeLine(page, 'STREAM');
  // The chunks come 1 s apart, so CHUNK5 comes 4 s after CHUNK1: a busy machine still sees CHUNK1 alone first.
  await expect(terminal(page)).toContainText('CHUNK1');
  await expect(terminal(page)).not.toContainText('CHUNK5');
  await expect(terminal(page)).toContainText('CHUNK5', { timeout: 15_000 });
});

test('a permission request waits until the user answers it', async ({ page }) => {
  await startSession(page, projectA);
  await focusTerminal(page);
  await typeLine(page, 'ASK');
  await expect(terminal(page)).toContainText('PERMISSION?(y/n)');
  await page.waitForTimeout(1500);
  await expect(terminal(page)).not.toContainText('ANSWER:');
  await page.keyboard.type('y');
  await expect(terminal(page)).toContainText('ANSWER:y');
});

test('the terminal follows the size of its container', async ({ page }) => {
  await startSession(page, projectA);
  const lastSize = async () => {
    const text = (await terminal(page).textContent()) ?? '';
    const last = [...text.matchAll(/(?:SIZE|WINCH):(\d+)x(\d+)/g)].at(-1);
    return { cols: Number(last?.[1]), rows: Number(last?.[2]) };
  };
  const before = await lastSize();
  await page.setViewportSize({ width: 700, height: 400 });
  // Both at once: a late first fit of the larger window can arrive after the resize.
  await expect
    .poll(async () => {
      const now = await lastSize();
      return now.cols < before.cols && now.rows < before.rows;
    })
    .toBe(true);
});

test('the terminal shows the disconnection when the session ends', async ({ page }) => {
  await startSession(page, projectA);
  await focusTerminal(page);
  await typeLine(page, '/exit');
  await expect(terminal(page)).toContainText('[Session disconnected]');
});

test('a new session becomes the open one; "Cancel" keeps the open session', async ({ page }) => {
  await startSession(page, projectA);
  await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: 'New Claude Code Session' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(chooser(page)).toBeHidden();
  await expect(terminal(page)).toContainText(`CWD:${projectA}`);

  await startSession(page, projectB);
  await expect(terminal(page)).not.toContainText(`CWD:${projectA}`);
});

test('a path typed right after the chooser opens is the folder of the session', async ({ page }) => {
  await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: 'New Claude Code Session' }).click();
  // A home listing landing inside fill(), between its select-all and its insert, appends the typed path to it.
  await expect(pathField(page)).toHaveValue(os.homedir());
  await pathField(page).fill(projectB);
  await page.getByRole('button', { name: 'Start Session' }).click();
  await expect(chooser(page)).toBeHidden();
  await expect(terminal(page)).toContainText(`CWD:${projectB}`);
});

test('a home listing that ends after the user typed does not replace the typed path', async ({ page }) => {
  let releaseHome: () => void = () => {};
  const homeHeld = new Promise<void>((resolve) => (releaseHome = resolve));
  let homeRequested = false;
  await page.route(
    (url) => url.pathname === '/api/folders' && !url.searchParams.has('path'),
    async (route) => {
      homeRequested = true;
      await homeHeld;
      await route.continue();
    },
  );
  await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: 'New Claude Code Session' }).click();
  await expect.poll(() => homeRequested).toBe(true);
  await pathField(page).fill(projectB);
  const homeListed = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/folders' && !new URL(response.url()).searchParams.has('path'),
  );
  releaseHome();
  await homeListed;
  await expect(pathField(page)).toHaveValue(projectB);
  await page.getByRole('button', { name: 'Start Session' }).click();
  await expect(chooser(page)).toBeHidden();
  await expect(terminal(page)).toContainText(`CWD:${projectB}`);
});

test.describe('folder chooser errors', () => {
  test.beforeEach(async ({ page }) => {
    await openChooser(page);
  });

  async function expectErrorAndNoSession(page: Page, message: string): Promise<void> {
    await expect(chooser(page).getByRole('alert')).toHaveText(message);
    await expect(chooser(page)).toBeVisible();
    await expect(page.getByText('No open session.')).toBeAttached();
    await expect(terminal(page)).toHaveCount(0);
  }

  test('starting in a folder that does not exist', async ({ page }) => {
    await pathField(page).fill(path.join(projectsRoot, 'missing'));
    await page.getByRole('button', { name: 'Start Session' }).click();
    await expectErrorAndNoSession(page, 'The folder does not exist.');
  });

  test('starting with a relative path', async ({ page }) => {
    await pathField(page).fill('relative/dir');
    await page.getByRole('button', { name: 'Start Session' }).click();
    await expectErrorAndNoSession(page, 'Enter an absolute path.');
  });

  test('browsing a folder that does not exist', async ({ page }) => {
    await pathField(page).fill(path.join(projectsRoot, 'missing'));
    await pathField(page).press('Enter');
    await expectErrorAndNoSession(page, 'The folder does not exist.');
  });

  test('browsing a folder that cannot be read', async ({ page }) => {
    test.skip(process.getuid?.() === 0, 'root reads every folder');
    await pathField(page).fill(locked);
    await pathField(page).press('Enter');
    await expectErrorAndNoSession(page, 'The folder is not readable.');
  });

  test('any other failure', async ({ page }) => {
    await page.route('**/api/sessions', (route) => route.abort());
    await pathField(page).fill(projectA);
    await page.getByRole('button', { name: 'Start Session' }).click();
    await expectErrorAndNoSession(page, 'Could not start the session.');
  });
});
