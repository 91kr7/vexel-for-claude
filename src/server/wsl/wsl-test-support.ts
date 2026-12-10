// Test support for the tests that run hosted sessions in a real distribution: a fake Claude Code written in sh,
// so the distribution needs no Node. It never touches ~/.claude: everything lives in a fixture folder under /tmp.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { WslDistributionAccess, wslWindowsPath } from './wsl-distribution-access.js';
import { decodeWslOutput } from './wsl-distribution-list.js';

export const FIXTURE_PREFIX = '/tmp/ai-client-wsl-hosted-';

/** The running distributions, by `wsl.exe --list`, which starts none. Empty off Windows or with no WSL. */
export function runningDistributions(): string[] {
  if (process.platform !== 'win32') return [];
  try {
    return decodeWslOutput(execFileSync('wsl.exe', ['--list', '--running', '--quiet'], { windowsHide: true }))
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .sort();
  } catch {
    return [];
  }
}

/**
 * The fake reports what it got to `report-<client session id>`, then waits for `hook-<id>.sh` (the hook command the test
 * writes) to send UserPromptSubmit, and for `stop-<id>` to send Stop. `onTerm: "exit"` appends to `report-<id>.term` and
 * exits on SIGTERM; `"ignore"` ignores it.
 */
function fakeClaudeScript(onTerm: 'exit' | 'ignore'): string {
  return [
    '#!/bin/sh',
    'dir=$(dirname "$0")',
    's=${AI_CLIENT_WINDOWS_SESSION_ID:-none}',
    'r="$dir/report-$s"',
    'claude=""; prev=""; for a in "$@"; do case "$prev" in --session-id|--resume) claude=$a;; esac; prev=$a; done',
    '{ echo "pid=$$"; echo "cwd=$(pwd)"; echo "session=${AI_CLIENT_WINDOWS_SESSION_ID-unset}"; echo "marker=${AI_CLIENT_SESSION_ID-unset}";',
    '  echo "settingsvar=${AI_CLIENT_WSL_HOOK_SETTINGS-unset}"; echo "path=$PATH"; echo "args=$*"; } > "$r.tmp" && mv "$r.tmp" "$r"',
    onTerm === 'exit' ? `trap 'echo term >> "$r.term"; exit 0' TERM` : `trap '' TERM`,
    'echo "fake claude ready"',
    'while [ ! -f "$dir/hook-$s.sh" ]; do sleep 0.2; done',
    `printf '{"hook_event_name":"UserPromptSubmit","session_id":"%s","prompt":"Fix the WSL bug"}' "$claude" | sh "$dir/hook-$s.sh"`,
    'while [ ! -f "$dir/stop-$s" ]; do sleep 0.2; done',
    `printf '{"hook_event_name":"Stop","session_id":"%s"}' "$claude" | sh "$dir/hook-$s.sh"`,
    'while :; do sleep 0.2; done',
    '',
  ].join('\n');
}

export interface WslFixture {
  distribution: string;
  /** Linux path of the fixture folder. */
  root: string;
  /** Linux path of a project folder inside it. */
  project: string;
  fakeClaude: string;
  stubbornClaude: string;
  access: WslDistributionAccess;
  /** `\\wsl.localhost` path of a Linux path of the distribution. */
  windowsPath(linuxPath: string): string;
  report(sessionId: string, timeoutMs?: number): Promise<Record<string, string>>;
  termCount(sessionId: string): Promise<number>;
  sendPrompt(sessionId: string, hookCommand: string): Promise<void>;
  sendStop(sessionId: string): Promise<void>;
  isAlive(pid: string): Promise<boolean>;
  /** Removes the fixture folder and the given extra folders under /tmp/ai-client-. */
  remove(extra?: string[]): Promise<void>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function createWslFixture(distribution: string): Promise<WslFixture> {
  const access = new WslDistributionAccess();
  const root = (await access.run(distribution, ['mktemp', '-d', `${FIXTURE_PREFIX}XXXXXX`])).stdout.trim();
  if (!root.startsWith(FIXTURE_PREFIX)) throw new Error(`unexpected fixture folder: ${root}`);
  const project = `${root}/demo project`;
  const windowsPath = (linuxPath: string) => wslWindowsPath(distribution, linuxPath);
  await access.run(distribution, ['mkdir', '-p', project]);
  await writeFile(windowsPath(`${root}/fake-claude`), fakeClaudeScript('exit'));
  await writeFile(windowsPath(`${root}/stubborn-claude`), fakeClaudeScript('ignore'));
  await access.run(distribution, ['chmod', '755', `${root}/fake-claude`, `${root}/stubborn-claude`]);

  const readReport = async (sessionId: string) => {
    const text = await readFile(windowsPath(`${root}/report-${sessionId}`), 'utf8');
    return Object.fromEntries(text.trim().split('\n').map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
  };

  return {
    distribution,
    root,
    project,
    fakeClaude: `${root}/fake-claude`,
    stubbornClaude: `${root}/stubborn-claude`,
    access,
    windowsPath,
    async report(sessionId, timeoutMs = 30_000) {
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        try {
          return await readReport(sessionId);
        } catch (error) {
          if (Date.now() > deadline) throw error;
          await sleep(200);
        }
      }
    },
    async termCount(sessionId) {
      const text = await readFile(windowsPath(`${root}/report-${sessionId}.term`), 'utf8').catch(() => '');
      return text.split('\n').filter((line) => line === 'term').length;
    },
    async sendPrompt(sessionId, hookCommand) {
      await writeFile(windowsPath(`${root}/hook-${sessionId}.sh`), `${hookCommand}\n`);
    },
    async sendStop(sessionId) {
      await writeFile(windowsPath(`${root}/stop-${sessionId}`), '');
    },
    async isAlive(pid) {
      return (await access.run(distribution, ['kill', '-0', pid])).exitCode === 0;
    },
    async remove(extra = []) {
      const folders = [root, ...extra].filter((folder) => /^\/tmp\/ai-client-[A-Za-z0-9-]+$/.test(folder));
      if (folders.length > 0) await access.run(distribution, ['rm', '-rf', ...folders]);
    },
  };
}
