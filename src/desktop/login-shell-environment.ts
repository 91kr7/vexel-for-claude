import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_TIMEOUT_MS = 3_000;
// They describe the probe shell itself, not the user's environment.
const PROBE_VARIABLES = new Set(['PWD', 'OLDPWD', 'SHLVL', '_']);

export interface LoginShellOptions {
  env?: NodeJS.ProcessEnv;
  shell?: string;
  timeoutMs?: number;
}

function accountShell(): string | undefined {
  try {
    return os.userInfo().shell ?? undefined;
  } catch {
    return undefined;
  }
}

function parseShellEnvironment(output: string, mark: string): Record<string, string> | undefined {
  const start = output.indexOf(mark);
  const end = start === -1 ? -1 : output.indexOf(mark, start + mark.length);
  if (end === -1) return undefined;
  const variables: Record<string, string> = {};
  for (const entry of output.slice(start + mark.length, end).split('\0')) {
    const equals = entry.indexOf('=');
    if (equals <= 0) continue;
    const name = entry.slice(0, equals);
    if (!PROBE_VARIABLES.has(name)) variables[name] = entry.slice(equals + 1);
  }
  return variables;
}

export function readLoginShellEnvironment(options: LoginShellOptions = {}): Promise<NodeJS.ProcessEnv> {
  const env = options.env ?? process.env;
  const shell = options.shell ?? (env.SHELL || accountShell());
  if (!shell) return Promise.resolve(env);
  const mark = `__vexel_env_${randomUUID()}__`;
  const script = `printf '%s' '${mark}'; /usr/bin/env -0; printf '%s' '${mark}'`;

  return new Promise((resolve) => {
    let settled = false;
    const chunks: Buffer[] = [];
    const finish = (variables: Record<string, string> | undefined) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(variables ? { ...env, ...variables } : env);
    };
    const child = spawn(shell, ['-l', '-i', '-c', script], { env, detached: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const timer = setTimeout(() => {
      try {
        if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
      finish(undefined);
    }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.once('error', () => finish(undefined));
    child.once('close', () => finish(parseShellEnvironment(Buffer.concat(chunks).toString('utf8'), mark)));
  });
}

export type WindowsPathRunner = (file: string, args: string[], timeoutMs: number) => Promise<string>;

export interface WindowsPathOptions {
  env?: NodeJS.ProcessEnv;
  run?: WindowsPathRunner;
  timeoutMs?: number;
}

// .NET expands the %VARIABLES% of the registry values, as Windows does for a new process.
const WINDOWS_PATH_SCRIPT = String.raw`
[Console]::OutputEncoding = [Text.Encoding]::UTF8
ConvertTo-Json -Compress -InputObject @{ machine = [string][Environment]::GetEnvironmentVariable('Path', 'Machine'); user = [string][Environment]::GetEnvironmentVariable('Path', 'User') }
`;

function runPowerShell(file: string, args: string[], timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { encoding: 'utf8', windowsHide: true, timeout: timeoutMs }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

function registryPath(output: string): string | undefined {
  const parsed: unknown = JSON.parse(output);
  if (typeof parsed !== 'object' || parsed === null) return undefined;
  const { machine, user } = parsed as { machine?: unknown; user?: unknown };
  const parts = [machine, user].filter((part): part is string => typeof part === 'string' && part !== '');
  return parts.length > 0 ? parts.join(';') : undefined;
}

/** The app environment with the `PATH` a new Windows terminal gets: the system `Path`, then the user `Path`. */
export async function readWindowsPathEnvironment(options: WindowsPathOptions = {}): Promise<NodeJS.ProcessEnv> {
  const env = options.env ?? process.env;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const powershell = path.win32.join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const args = ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(WINDOWS_PATH_SCRIPT, 'utf16le').toString('base64')];
  let timer: NodeJS.Timeout | undefined;
  try {
    const output = await Promise.race([
      (options.run ?? runPowerShell)(powershell, args, timeoutMs),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
      }),
    ]);
    const value = registryPath(output);
    if (value === undefined) return env;
    // Windows names are case-insensitive: one key only, the one the app already uses.
    const names = Object.keys(env).filter((name) => name.toUpperCase() === 'PATH');
    const result: NodeJS.ProcessEnv = { ...env };
    for (const name of names) delete result[name];
    result[names[0] ?? 'Path'] = value;
    return result;
  } catch {
    return env;
  } finally {
    clearTimeout(timer);
  }
}
