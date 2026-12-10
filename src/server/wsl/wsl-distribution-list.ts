import { execFile } from 'node:child_process';

export interface WslDistribution {
  name: string;
  running: boolean;
  default: boolean;
}

export interface WslRunResult {
  stdout: Buffer;
  exitCode: number;
}

/** Runs `wsl.exe` with these arguments. Rejects only when it cannot start or exceeds its time limit. */
export type WslRunner = (args: string[], options?: { timeoutMs?: number }) => Promise<WslRunResult>;

const DEFAULT_TIMEOUT_MS = 10_000;
const INTERNAL_DISTRIBUTIONS = new Set(['docker-desktop', 'docker-desktop-data']);

export const runWslExe: WslRunner = (args, options = {}) =>
  new Promise((resolve, reject) => {
    execFile(
      'wsl.exe',
      args,
      {
        encoding: 'buffer',
        windowsHide: true,
        timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, WSL_UTF8: '1' },
      },
      (error, stdout) => {
        if (error === null) return resolve({ stdout, exitCode: 0 });
        if (typeof error.code === 'number') return resolve({ stdout, exitCode: error.code });
        reject(error);
      },
    );
  });

/** Text of a `wsl.exe` output: UTF-16LE (its default) or UTF-8 (`WSL_UTF8=1`). */
export function decodeWslOutput(buffer: Buffer): string {
  const text = buffer.includes(0) ? buffer.toString('utf16le') : buffer.toString('utf8');
  return text.replace(/﻿/g, '').replace(/\0/g, '');
}

function linesOf(buffer: Buffer): string[] {
  return decodeWslOutput(buffer)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

async function runOrEmpty(run: WslRunner, args: string[]): Promise<string[]> {
  let result: WslRunResult;
  try {
    result = await run(args);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  return result.exitCode === 0 ? linesOf(result.stdout) : [];
}

/** The WSL 2 distributions of the current Windows user. Starts none of them. */
export async function listWslDistributions(run: WslRunner = runWslExe): Promise<WslDistribution[]> {
  // The state column is translated, so the running ones come from their own list.
  const [verbose, running] = await Promise.all([
    runOrEmpty(run, ['--list', '--verbose']),
    runOrEmpty(run, ['--list', '--running', '--quiet']),
  ]);
  const runningNames = new Set(running);
  const distributions: WslDistribution[] = [];
  for (const line of verbose) {
    const isDefault = line.startsWith('*');
    const tokens = (isDefault ? line.slice(1) : line).trim().split(/\s+/);
    const name = tokens[0];
    if (name === undefined || tokens.length < 3 || tokens[tokens.length - 1] !== '2') continue;
    if (INTERNAL_DISTRIBUTIONS.has(name.toLowerCase())) continue;
    distributions.push({ name, running: runningNames.has(name), default: isDefault });
  }
  return distributions;
}
