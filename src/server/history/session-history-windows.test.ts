// plan-windows_native/REQ-4, REQ-6, REQ-9, REQ-11, REQ-12: the Claude Code folder and the past session folders on Windows.
import { mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { windowsFolderForm } from '../folders/windows-folder-form.js';
import { tempDir, userEntry, writeHistorySession } from '../test-support.js';
import { SessionHistory, defaultClaudeDir } from './session-history.js';

const onWindows = process.platform === 'win32';
const savedEnv = { CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR, HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };

let claudeDir: string;
let history: SessionHistory;

beforeEach(async () => {
  claudeDir = await tempDir('ai-client-claude-');
  history = new SessionHistory({ claudeDir });
});

afterEach(() => {
  for (const [name, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe('SessionHistory folders through the Windows folder form', () => {
  it('a Windows cwd gives its form: drive letter in upper case, backslashes, no trailing backslash', async () => {
    await writeHistorySession(claudeDir, 'q--x', 'win', [userEntry('Hi', 'q:/ai-client-missing/Demo/')]);
    expect((await history.get('win'))?.folder).toBe('Q:\\ai-client-missing\\Demo');
    expect((await history.list()).map((session) => session.folder)).toEqual(['Q:\\ai-client-missing\\Demo']);
  });

  it('a Linux cwd stays unchanged', async () => {
    await writeHistorySession(claudeDir, '-home-dev-x', 'linux', [userEntry('Hi', '/home/dev/x/')]);
    expect((await history.get('linux'))?.folder).toBe('/home/dev/x/');
  });

  it.runIf(onWindows)('two cwd values of one Windows folder that differ in case and slashes give the same folder', async () => {
    const root = await tempDir('ai-client-project-');
    await mkdir(path.join(root, 'Work', 'Demo'), { recursive: true });
    const loose = root.replaceAll('\\', '/').toLowerCase();
    await writeHistorySession(claudeDir, 'a', 'upper', [userEntry('Hi', `${root.toUpperCase()}\\WORK\\DEMO`)]);
    await writeHistorySession(claudeDir, 'b', 'lower', [userEntry('Hi', `${loose}/work/demo/`)]);
    const form = await windowsFolderForm(path.join(root, 'Work', 'Demo'));
    expect((await history.get('upper'))?.folder).toBe(form);
    expect((await history.get('lower'))?.folder).toBe(form);
  });
});

describe.runIf(onWindows)('defaultClaudeDir on Windows', () => {
  it('is <USERPROFILE>\\.claude, and HOME is ignored', () => {
    delete process.env.CLAUDE_CONFIG_DIR;
    process.env.USERPROFILE = 'C:\\Users\\profile-user';
    process.env.HOME = 'C:\\some\\other\\home';
    expect(defaultClaudeDir()).toBe('C:\\Users\\profile-user\\.claude');
  });

  it('CLAUDE_CONFIG_DIR wins when set and not empty', () => {
    process.env.CLAUDE_CONFIG_DIR = 'D:\\claude-config';
    expect(defaultClaudeDir()).toBe('D:\\claude-config');
    process.env.CLAUDE_CONFIG_DIR = '';
    expect(defaultClaudeDir()).toBe(path.join(os.homedir(), '.claude'));
  });
});
