import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { homedir, userInfo } from 'node:os';
import path from 'node:path';
import type { WslDistributionAccess } from './wsl/wsl-distribution-access.js';

export type KeychainReader = (claudeDir: string, signal: AbortSignal) => Promise<string | undefined>;

export interface AccessTokenOptions {
  platform?: NodeJS.Platform;
  readKeychain?: KeychainReader;
  keychainTimeoutMs?: number;
  /** Windows only: with no Windows login, the login of a running distribution. */
  wsl?: Pick<WslDistributionAccess, 'distributions' | 'claudeDir'>;
}

const SECURITY = '/usr/bin/security';
const KEYCHAIN_SERVICE = 'Claude Code-credentials';
const DEFAULT_KEYCHAIN_TIMEOUT_MS = 60_000;
const MAX_KEYCHAIN_OUTPUT_BYTES = 1024 * 1024;

function tokenOf(json: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(json);
    const token = (parsed as { claudeAiOauth?: { accessToken?: unknown } } | null)?.claudeAiOauth?.accessToken;
    return typeof token === 'string' && token !== '' ? token : undefined;
  } catch {
    return undefined;
  }
}

// Claude Code names the item of a folder set by CLAUDE_CONFIG_DIR differently, so only the default folder has this item.
function isDefaultClaudeDir(claudeDir: string): boolean {
  return !process.env.CLAUDE_CONFIG_DIR && path.resolve(claudeDir) === path.join(homedir(), '.claude');
}

export function readClaudeKeychainItem(claudeDir: string, signal: AbortSignal): Promise<string | undefined> {
  if (!isDefaultClaudeDir(claudeDir)) return Promise.resolve(undefined);
  return new Promise((resolve, reject) => {
    execFile(
      SECURITY,
      ['find-generic-password', '-a', userInfo().username, '-s', KEYCHAIN_SERVICE, '-w'],
      { encoding: 'utf8', maxBuffer: MAX_KEYCHAIN_OUTPUT_BYTES, signal },
      (error, stdout) => (error ? reject(new Error('Keychain read failed')) : resolve(stdout)),
    );
  });
}

async function keychainToken(claudeDir: string, readKeychain: KeychainReader, timeoutMs: number): Promise<string | undefined> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(undefined);
    }, timeoutMs);
  });
  try {
    const text = await Promise.race([readKeychain(claudeDir, controller.signal), timedOut]);
    return text === undefined ? undefined : tokenOf(text);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

// The one reader of `.credentials.json` and of the Claude Code Keychain item; it takes `claudeAiOauth.accessToken` and nothing else.
export async function readAccessToken(claudeDir: string, options: AccessTokenOptions = {}): Promise<string | undefined> {
  const { platform = process.platform, readKeychain = readClaudeKeychainItem, keychainTimeoutMs = DEFAULT_KEYCHAIN_TIMEOUT_MS } = options;
  let fileText: string;
  try {
    fileText = await readFile(path.join(claudeDir, '.credentials.json'), 'utf8');
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';
    if (missing && platform === 'darwin') return keychainToken(claudeDir, readKeychain, keychainTimeoutMs);
    return platform === 'win32' && options.wsl ? distributionToken(options.wsl) : undefined;
  }
  const token = tokenOf(fileText);
  return token === undefined && platform === 'win32' && options.wsl ? distributionToken(options.wsl) : token;
}

async function fileToken(file: string): Promise<string | undefined> {
  try {
    return tokenOf(await readFile(file, 'utf8'));
  } catch {
    return undefined;
  }
}

// The default distribution first, then the others by name; a stopped distribution is never read, so never started.
async function distributionToken(wsl: NonNullable<AccessTokenOptions['wsl']>): Promise<string | undefined> {
  const running = (await wsl.distributions().catch(() => [])).filter((distribution) => distribution.running);
  running.sort((a, b) => Number(b.default) - Number(a.default) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const { name } of running) {
    const claudeDir = await wsl.claudeDir(name).catch(() => undefined);
    const token = claudeDir === undefined ? undefined : await fileToken(path.win32.join(claudeDir, '.credentials.json'));
    if (token !== undefined) return token;
  }
  return undefined;
}
