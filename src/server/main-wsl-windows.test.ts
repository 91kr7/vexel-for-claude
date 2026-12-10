// REQ tests of plan-windows_native, batch wsl-external-sessions, against the real server process on Windows.
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { windowsFolderForm } from './folders/windows-folder-form.js';
import { FAKE_CLI, delay, tempDir, waitFor } from './test-support.js';
import { decodeWslOutput } from './wsl/wsl-distribution-list.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const onWindows = process.platform === 'win32';

interface ListedSession {
  id: string;
  folder: string;
  external?: true;
  environment?: string;
}

let server: ChildProcess;
let terminal: ChildProcess;
let base: string;
let project: string;
let claudeDir: string;
const startedIds: string[] = [];

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address() as net.AddressInfo;
      probe.close(() => resolve(address.port));
    });
  });
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** The running distributions, by `wsl.exe --list`, which starts none. Empty with no WSL. */
function runningDistributions(): string[] {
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

const sessions = async () => (await (await fetch(`${base}/api/sessions`)).json()) as ListedSession[];

async function waitForSession(match: (session: ListedSession) => boolean, label: string): Promise<ListedSession> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const found = (await sessions()).find(match);
    if (found) return found;
    await delay(200);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

describe.runIf(onWindows)('plan-windows_native, external WSL sessions, real server', () => {
  let runningBefore: string[];

  beforeAll(async () => {
    runningBefore = runningDistributions();
    const root = await tempDir('ai-client-wsl-server-');
    await mkdir(path.join(root, 'Work', 'Demo'), { recursive: true });
    project = await windowsFolderForm(path.join(root, 'Work', 'Demo'));
    claudeDir = path.join(root, 'claude');
    await mkdir(path.join(claudeDir, 'sessions'), { recursive: true });
    // The fake CLI is a .mjs file, which a ConPTY does not run: a .cmd shim runs it, as npm installs Claude Code.
    const cli = path.join(root, 'fakeclaude.cmd');
    await writeFile(cli, `@node "${FAKE_CLI}" %*\r\n`);
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    // The real node process, not a wrapper, so the cleanup reaches it (knowledge base tests-stop-their-processes).
    server = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
      cwd: repoRoot,
      env: { ...process.env, PORT: String(port), CLAUDE_CONFIG_DIR: claudeDir, AI_CLIENT_DATA_DIR: path.join(root, 'data'), AI_CLIENT_CLAUDE_CLI: cli },
      stdio: 'ignore',
    });
    let healthy = false;
    const deadline = Date.now() + 30_000;
    while (!healthy && Date.now() < deadline) {
      healthy = await fetch(`${base}/api/health`).then((r) => r.ok, () => false);
      if (!healthy) await delay(200);
    }
    if (!healthy) throw new Error('server did not start');
  }, 45_000);

  afterAll(async () => {
    for (const id of startedIds.splice(0)) await fetch(`${base}/api/sessions/${id}/stop`, { method: 'POST' }).catch(() => undefined);
    if (terminal?.pid !== undefined) terminal.kill();
    if (server?.pid !== undefined) {
      server.kill();
      await waitFor(() => !alive(server.pid ?? 0), 'server end', 10_000).catch(() => undefined);
    }
  }, 30_000);

  // plan-windows_native/REQ-63
  it('gives a hosted session the environment "Windows"', async () => {
    const response = await fetch(`${base}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: project }),
    });
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };
    startedIds.push(id);
    const hosted = (await sessions()).find((session) => session.id === id);
    expect(hosted?.environment).toBe('Windows');
  }, 30_000);

  // plan-windows_native/REQ-63, REQ-66: an external session of the Windows folder says "Windows"
  it('gives an external Windows session the environment "Windows"', async () => {
    terminal = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 300000)'], { stdio: 'ignore' });
    const pid = terminal.pid!;
    await writeFile(
      path.join(claudeDir, 'sessions', `${pid}.json`),
      JSON.stringify({ pid, sessionId: 'win-external-1', cwd: project, kind: 'interactive', status: 'idle', updatedAt: Date.now() }),
    );
    const external = await waitForSession((session) => session.id === 'win-external-1', 'the external Windows entry');
    expect(external).toMatchObject({ external: true, environment: 'Windows' });
  }, 30_000);

  // plan-windows_native/REQ-59: the scans start no distribution, and only running distributions give entries
  it('starts no distribution while it scans, and lists entries only of running distributions', async () => {
    // At least three scans of 2 s each.
    await delay(7000);
    expect(runningDistributions()).toEqual(runningBefore);
    const environments = new Set((await sessions()).map((session) => session.environment));
    environments.delete('Windows');
    for (const environment of environments) expect(runningBefore).toContain(environment);
  }, 30_000);
});
