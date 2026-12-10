import { chmod, mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir, userInfo } from 'node:os';
import path from 'node:path';
import { inspect } from 'node:util';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readAccessToken, readClaudeKeychainItem, type KeychainReader } from './claude-credentials-token.js';
import { exitOf, resetFakeExecFile, snapshotTree, tempDir, waitFor, type FakeExecFile } from './test-support.js';

// Linux and macOS only: a file made unreadable by its mode, and HOME as the home folder.
const onWindows = process.platform === 'win32';

// The values below are fake: no test holds a real token, and `/usr/bin/security` never runs (fake execFile).
const security = vi.hoisted((): FakeExecFile => ({ calls: [], children: [], script: 'process.exit(1)' }));
vi.mock('node:child_process', async (importOriginal) => {
  const { withFakeExecFile } = await import('./test-support.js');
  return withFakeExecFile(await importOriginal(), security);
});

const dirs: string[] = [];
async function folderWith(content?: string): Promise<string> {
  const dir = await tempDir('ai-client-credentials-');
  dirs.push(dir);
  if (content !== undefined) await writeFile(path.join(dir, '.credentials.json'), content);
  return dir;
}

const savedEnv = { HOME: process.env.HOME, CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR };
function setEnv(name: keyof typeof savedEnv, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

/** Makes `<temp home>/.claude` the default Claude Code folder, so no test reads the real `~/.claude`. */
async function defaultFolderInTempHome(): Promise<string> {
  const home = await folderWith();
  setEnv('HOME', home);
  setEnv('CLAUDE_CONFIG_DIR', undefined);
  expect(homedir()).toBe(home);
  return path.join(home, '.claude');
}

const keychainText = (accessToken: unknown) => JSON.stringify({ claudeAiOauth: { accessToken, refreshToken: 'fake-keychain-refresh' } });
const printScript = (text: string) => `process.stdout.write(${JSON.stringify(text)})`;
const HANGING_SCRIPT = 'setInterval(() => {}, 1000)';

/** A fake Keychain read: records its calls and gives `answer`. */
function fakeKeychain(answer: () => Promise<string | undefined>) {
  const calls: Array<{ claudeDir: string; signal: AbortSignal }> = [];
  const read: KeychainReader = (claudeDir, signal) => {
    calls.push({ claudeDir, signal });
    return answer();
  };
  return { read, calls };
}

afterEach(async () => {
  vi.restoreAllMocks();
  await resetFakeExecFile(security);
  setEnv('HOME', savedEnv.HOME);
  setEnv('CLAUDE_CONFIG_DIR', savedEnv.CLAUDE_CONFIG_DIR);
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe('readAccessToken', () => {
  // plan-usage_limits/REQ-13, REQ-18: gives claudeAiOauth.accessToken
  it('gives claudeAiOauth.accessToken', async () => {
    const dir = await folderWith(JSON.stringify({ claudeAiOauth: { accessToken: 'fake-access', refreshToken: 'fake-refresh' } }));
    expect(await readAccessToken(dir)).toBe('fake-access');
  });

  // spec: only the access token, never the refresh token or mcpOAuth
  it('does not take the refresh token or the mcpOAuth tokens when there is no access token', async () => {
    const dir = await folderWith(
      JSON.stringify({ claudeAiOauth: { refreshToken: 'fake-refresh' }, mcpOAuth: { server: { accessToken: 'fake-mcp' } }, accessToken: 'fake-top' }),
    );
    expect(await readAccessToken(dir)).toBeUndefined();
  });

  // spec: missing file, bad JSON, no claudeAiOauth, a token that is not a non-empty text -> undefined, never throws
  it('gives undefined when the file is missing', async () => {
    expect(await readAccessToken(await folderWith())).toBeUndefined();
  });

  it('gives undefined when the folder does not exist', async () => {
    expect(await readAccessToken(path.join(await folderWith(), 'absent'))).toBeUndefined();
  });

  it('gives undefined when the path is a directory', async () => {
    const dir = await folderWith();
    await mkdir(path.join(dir, '.credentials.json'));
    expect(await readAccessToken(dir)).toBeUndefined();
  });

  it.each([
    ['bad JSON', '{not json'],
    ['empty file', ''],
    ['null', 'null'],
    ['an array', '[]'],
    ['no claudeAiOauth', '{}'],
    ['claudeAiOauth null', '{"claudeAiOauth":null}'],
    ['no accessToken', '{"claudeAiOauth":{}}'],
    ['an empty token', '{"claudeAiOauth":{"accessToken":""}}'],
    ['a numeric token', '{"claudeAiOauth":{"accessToken":12}}'],
    ['a null token', '{"claudeAiOauth":{"accessToken":null}}'],
  ])('gives undefined for %s', async (_name, content) => {
    expect(await readAccessToken(await folderWith(content))).toBeUndefined();
  });

  it.skipIf(onWindows)('gives undefined when the file is unreadable', async (context) => {
    if (process.getuid?.() === 0) context.skip();
    const dir = await folderWith('{"claudeAiOauth":{"accessToken":"fake-access"}}');
    await chmod(path.join(dir, '.credentials.json'), 0o000);
    expect(await readAccessToken(dir)).toBeUndefined();
  });

  // spec: read-only; it opens no other file
  it('changes nothing in the folder', async () => {
    const dir = await folderWith(JSON.stringify({ claudeAiOauth: { accessToken: 'fake-access' } }));
    await writeFile(path.join(dir, '123.abc.key'), 'fake-key');
    const before = await snapshotTree(dir);
    await readAccessToken(dir);
    expect(await snapshotTree(dir)).toEqual(before);
  });
});

describe('readAccessToken with the Keychain', () => {
  // plan-macos_support/REQ-13: on macOS with no credentials file, the token of the Keychain item
  it('on macOS with no credentials file gives claudeAiOauth.accessToken of the Keychain item', async () => {
    const dir = await folderWith();
    const keychain = fakeKeychain(async () => keychainText('fake-keychain-access'));
    expect(await readAccessToken(dir, { platform: 'darwin', readKeychain: keychain.read })).toBe('fake-keychain-access');
    expect(keychain.calls).toHaveLength(1);
    expect(keychain.calls[0]?.claudeDir).toBe(dir);
    expect(keychain.calls[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('on macOS reads the Keychain item when the folder does not exist', async () => {
    const keychain = fakeKeychain(async () => keychainText('fake-keychain-access'));
    const dir = path.join(await folderWith(), 'absent');
    expect(await readAccessToken(dir, { platform: 'darwin', readKeychain: keychain.read })).toBe('fake-keychain-access');
  });

  // spec: the file wins, the Keychain is not read
  it('on macOS gives the token of the credentials file and does not read the Keychain', async () => {
    const dir = await folderWith(JSON.stringify({ claudeAiOauth: { accessToken: 'fake-file-access' } }));
    const keychain = fakeKeychain(async () => keychainText('fake-keychain-access'));
    expect(await readAccessToken(dir, { platform: 'darwin', readKeychain: keychain.read })).toBe('fake-file-access');
    expect(keychain.calls).toHaveLength(0);
  });

  it.each([
    ['bad JSON', '{not json'],
    ['no claudeAiOauth', '{}'],
    ['an empty token', '{"claudeAiOauth":{"accessToken":""}}'],
  ])('on macOS a credentials file with %s gives undefined, even when the Keychain holds a token', async (_name, content) => {
    const keychain = fakeKeychain(async () => keychainText('fake-keychain-access'));
    expect(await readAccessToken(await folderWith(content), { platform: 'darwin', readKeychain: keychain.read })).toBeUndefined();
    expect(keychain.calls).toHaveLength(0);
  });

  it('on macOS a credentials path that is a directory gives undefined and does not read the Keychain', async () => {
    const dir = await folderWith();
    await mkdir(path.join(dir, '.credentials.json'));
    const keychain = fakeKeychain(async () => keychainText('fake-keychain-access'));
    expect(await readAccessToken(dir, { platform: 'darwin', readKeychain: keychain.read })).toBeUndefined();
    expect(keychain.calls).toHaveLength(0);
  });

  it.skipIf(onWindows)('on macOS an unreadable credentials file gives undefined and does not read the Keychain', async (context) => {
    if (process.getuid?.() === 0) context.skip();
    const dir = await folderWith('{"claudeAiOauth":{"accessToken":"fake-file-access"}}');
    await chmod(path.join(dir, '.credentials.json'), 0o000);
    const keychain = fakeKeychain(async () => keychainText('fake-keychain-access'));
    expect(await readAccessToken(dir, { platform: 'darwin', readKeychain: keychain.read })).toBeUndefined();
    expect(keychain.calls).toHaveLength(0);
  });

  // spec: Linux reads the file only
  it.each(['linux', 'win32'] as const)('on %s with no credentials file gives undefined and does not read the Keychain', async (platform) => {
    const keychain = fakeKeychain(async () => keychainText('fake-keychain-access'));
    expect(await readAccessToken(await folderWith(), { platform, readKeychain: keychain.read })).toBeUndefined();
    expect(keychain.calls).toHaveLength(0);
  });

  it('on linux still gives the token of the credentials file', async () => {
    const dir = await folderWith(JSON.stringify({ claudeAiOauth: { accessToken: 'fake-file-access' } }));
    expect(await readAccessToken(dir, { platform: 'linux', readKeychain: fakeKeychain(async () => undefined).read })).toBe('fake-file-access');
  });

  // plan-macos_support/REQ-15: no item, refused access, bad answer -> no token, never throws
  it('gives undefined when the folder has no Keychain item', async () => {
    const keychain = fakeKeychain(async () => undefined);
    expect(await readAccessToken(await folderWith(), { platform: 'darwin', readKeychain: keychain.read })).toBeUndefined();
  });

  it('gives undefined, without throwing, when the Keychain read is refused', async () => {
    const keychain = fakeKeychain(() => Promise.reject(new Error('access refused')));
    await expect(readAccessToken(await folderWith(), { platform: 'darwin', readKeychain: keychain.read })).resolves.toBeUndefined();
  });

  it('gives undefined, without throwing, when the Keychain reader throws at once', async () => {
    const read: KeychainReader = () => {
      throw new Error('tool failed');
    };
    await expect(readAccessToken(await folderWith(), { platform: 'darwin', readKeychain: read })).resolves.toBeUndefined();
  });

  it.each([
    ['text that is not JSON', 'not json'],
    ['an empty text', ''],
    ['no claudeAiOauth', '{}'],
    ['no accessToken', '{"claudeAiOauth":{"refreshToken":"fake-keychain-refresh"}}'],
    ['an empty token', keychainText('')],
    ['a numeric token', keychainText(12)],
  ])('gives undefined for a Keychain item with %s', async (_name, text) => {
    const keychain = fakeKeychain(async () => text);
    expect(await readAccessToken(await folderWith(), { platform: 'darwin', readKeychain: keychain.read })).toBeUndefined();
  });

  // spec: no answer within keychainTimeoutMs -> undefined, and the signal is aborted
  it('gives undefined and aborts the signal when the Keychain does not answer within keychainTimeoutMs', async () => {
    const keychain = fakeKeychain(() => new Promise<string | undefined>(() => {}));
    expect(await readAccessToken(await folderWith(), { platform: 'darwin', readKeychain: keychain.read, keychainTimeoutMs: 50 })).toBeUndefined();
    expect(keychain.calls[0]?.signal.aborted).toBe(true);
  });

  it('gives the token of an answer that comes before keychainTimeoutMs', async () => {
    const keychain = fakeKeychain(() => new Promise((resolve) => setTimeout(() => resolve(keychainText('fake-keychain-access')), 20)));
    expect(await readAccessToken(await folderWith(), { platform: 'darwin', readKeychain: keychain.read, keychainTimeoutMs: 5000 })).toBe(
      'fake-keychain-access',
    );
  });

  it('waits 60 s by default for the Keychain answer', async () => {
    const dir = await folderWith();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      let asked!: () => void;
      const askedPromise = new Promise<void>((resolve) => (asked = resolve));
      const keychain = fakeKeychain(() => {
        asked();
        return new Promise<string | undefined>(() => {});
      });
      let settled = false;
      const token = readAccessToken(dir, { platform: 'darwin', readKeychain: keychain.read }).finally(() => (settled = true));
      await askedPromise;
      await vi.advanceTimersByTimeAsync(59_000);
      expect(settled).toBe(false);
      expect(keychain.calls[0]?.signal.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(await token).toBeUndefined();
      expect(keychain.calls[0]?.signal.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  // plan-macos_support/REQ-14: the Keychain login is never written to a file, nor logged
  it('writes nothing to the folder and logs nothing of the Keychain item', async () => {
    const dir = await folderWith();
    await writeFile(path.join(dir, 'settings.json'), '{}');
    const before = await snapshotTree(dir);
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) => vi.spyOn(console, name).mockImplementation(() => {}));
    for (const text of [keychainText('fake-keychain-access'), 'not json fake-keychain-access']) {
      await readAccessToken(dir, { platform: 'darwin', readKeychain: async () => text });
    }
    expect(await snapshotTree(dir)).toEqual(before);
    for (const log of logs) expect(inspect(log.mock.calls)).not.toContain('fake-keychain');
  });

  // The default Keychain read, end to end with a fake `security` in a temporary home.
  it.skipIf(onWindows)('on macOS with the default reader gives the token that security prints for the default folder', async () => {
    const claudeDir = await defaultFolderInTempHome();
    security.script = printScript(keychainText('fake-keychain-access'));
    expect(await readAccessToken(claudeDir, { platform: 'darwin' })).toBe('fake-keychain-access');
    expect(security.calls).toHaveLength(1);
  });

  it.skipIf(onWindows)('on macOS with the default reader gives undefined when security fails, e.g. on a refused access', async () => {
    const claudeDir = await defaultFolderInTempHome();
    security.script = `${printScript('partial')}; process.exit(51)`;
    await expect(readAccessToken(claudeDir, { platform: 'darwin' })).resolves.toBeUndefined();
    expect(security.calls).toHaveLength(1);
  });

  it.skipIf(onWindows)('on macOS with the default reader stops security and gives undefined at the time limit', async () => {
    const claudeDir = await defaultFolderInTempHome();
    security.script = HANGING_SCRIPT;
    expect(await readAccessToken(claudeDir, { platform: 'darwin', keychainTimeoutMs: 300 })).toBeUndefined();
    const child = security.children[0];
    expect(child).toBeDefined();
    await exitOf(child!);
  });

  // Linux: no Keychain read, so no command runs even for the default folder
  it.skipIf(onWindows)('on linux runs no command for the default folder with no credentials file', async () => {
    const claudeDir = await defaultFolderInTempHome();
    security.script = printScript(keychainText('fake-keychain-access'));
    expect(await readAccessToken(claudeDir, { platform: 'linux' })).toBeUndefined();
    expect(security.calls).toHaveLength(0);
  });
});

describe('readClaudeKeychainItem', () => {
  const read = (claudeDir: string, signal = new AbortController().signal) => readClaudeKeychainItem(claudeDir, signal);

  // spec: only the item of the default folder; any other folder runs no command
  it('gives undefined and runs no command for a folder that is not the default one', async () => {
    setEnv('CLAUDE_CONFIG_DIR', undefined);
    expect(await read(await folderWith())).toBeUndefined();
    expect(security.calls).toHaveLength(0);
  });

  it('gives undefined and runs no command for the folder named by CLAUDE_CONFIG_DIR, as the e2e fixture folder', async () => {
    const dir = await folderWith();
    setEnv('CLAUDE_CONFIG_DIR', dir);
    expect(await read(dir)).toBeUndefined();
    expect(security.calls).toHaveLength(0);
  });

  it('gives undefined and runs no command for <home>/.claude when CLAUDE_CONFIG_DIR is set', async () => {
    setEnv('CLAUDE_CONFIG_DIR', await folderWith());
    expect(await read(path.join(homedir(), '.claude'))).toBeUndefined();
    expect(security.calls).toHaveLength(0);
  });

  it.skipIf(onWindows)('for the default folder runs security find-generic-password for the user and the Claude Code item, with no shell, and gives its output', async () => {
    const claudeDir = await defaultFolderInTempHome();
    security.script = printScript(keychainText('fake-keychain-access'));
    expect(await read(claudeDir)).toBe(keychainText('fake-keychain-access'));
    expect(security.calls).toHaveLength(1);
    expect(security.calls[0]?.file).toBe('/usr/bin/security');
    expect(security.calls[0]?.args).toEqual(['find-generic-password', '-a', userInfo().username, '-s', 'Claude Code-credentials', '-w']);
    expect(security.calls[0]?.options?.shell ?? false).toBe(false);
  });

  // spec: non-zero exit, failed start, abort -> rejects; the text never goes into the error
  it.skipIf(onWindows)('rejects on a non-zero exit, with no output in the error', async () => {
    const claudeDir = await defaultFolderInTempHome();
    security.script = `${printScript('fake-keychain-output')}; process.stderr.write('fake-keychain-stderr'); process.exit(44)`;
    const error: unknown = await read(claudeDir).then(
      () => 'resolved',
      (reason: unknown) => reason,
    );
    expect(error).not.toBe('resolved');
    expect(inspect(error)).not.toContain('fake-keychain-output');
  });

  it.skipIf(onWindows)('rejects when the tool cannot start', async () => {
    const claudeDir = await defaultFolderInTempHome();
    security.program = path.join(claudeDir, 'missing-security');
    await expect(read(claudeDir)).rejects.toBeDefined();
  });

  it.skipIf(onWindows)('rejects and stops the security process when the signal is aborted', async () => {
    const claudeDir = await defaultFolderInTempHome();
    security.script = HANGING_SCRIPT;
    const controller = new AbortController();
    const result = read(claudeDir, controller.signal);
    await waitFor(() => security.children.length === 1, 'security started');
    const child = security.children[0]!;
    const exited = exitOf(child);
    controller.abort();
    await expect(result).rejects.toBeDefined();
    await exited;
  });
});
