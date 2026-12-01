import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import os from 'node:os';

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
