// REQ tests of plan-windows_native, batch wsl-project-features, against the real server process on Windows and the real
// running default distribution. Claude Code inside the distribution is a sh fake (AI_CLIENT_WSL_CLAUDE_CLI) in a fixture
// folder under /tmp; ~/.claude of the distribution is never touched and no stopped distribution is started.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FAKE_CLI, delay, tempDir, waitFor } from './test-support.js';
import { type WslFixture, createWslFixture, runningDistributions } from './wsl/wsl-test-support.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const runningAtStart = runningDistributions();
const distribution = runningAtStart[0];

interface ListedSession {
  id: string;
  folder: string;
  state: string;
  environment?: string;
}

interface ProcessRow {
  kind: string;
  pid: number;
  startedAt: number;
  folder?: string;
  environment?: string;
  hosted: boolean;
}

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

describe.runIf(distribution !== undefined)('plan-windows_native, features on WSL projects, real server', () => {
  const d = distribution!;
  let server: ChildProcess;
  let base: string;
  let fixture: WslFixture;
  let windowsRoot: string;
  const relayDirs = new Set<string>();
  const startedIds: string[] = [];

  const json = async <T>(url: string, init?: RequestInit) => {
    const response = await fetch(`${base}${url}`, init);
    return { status: response.status, body: (await response.json()) as T };
  };
  const post = <T>(url: string, body: unknown) => json<T>(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const listed = async (id: string) => (await json<ListedSession[]>('/api/sessions')).body.find((session) => session.id === id);
  const processes = async () => (await json<{ processes: ProcessRow[] }>('/api/processes')).body.processes;

  async function waitForState(id: string, state: string): Promise<ListedSession> {
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const session = await listed(id);
      if (session?.state === state) return session;
      await delay(200);
    }
    throw new Error(`session ${id} never reached ${state}: ${JSON.stringify(await listed(id))}`);
  }

  async function startWsl(folder: string): Promise<{ id: string; report: Record<string, string> }> {
    const response = await post<{ id: string }>('/api/sessions', { path: folder, environment: d });
    expect(response.status).toBe(201);
    const { id } = response.body;
    startedIds.push(id);
    const report = await fixture.report(id);
    const relayDir = /^--settings (\/tmp\/ai-client-hosted-[0-9a-f-]+)\/hook-settings\.json /.exec(report.args ?? '')?.[1];
    if (relayDir !== undefined) relayDirs.add(relayDir);
    return { id, report };
  }

  async function startWindows(folder: string): Promise<string> {
    const response = await post<{ id: string }>('/api/sessions', { path: folder });
    expect(response.status).toBe(201);
    startedIds.push(response.body.id);
    return response.body.id;
  }

  async function rowWhen(check: (rows: ProcessRow[]) => ProcessRow | undefined, label: string): Promise<ProcessRow> {
    const deadline = Date.now() + 30_000;
    for (;;) {
      const row = check(await processes());
      if (row !== undefined) return row;
      if (Date.now() > deadline) throw new Error(`no process row: ${label}`);
      await delay(300);
    }
  }

  beforeAll(async () => {
    fixture = await createWslFixture(d);
    const root = await tempDir('ai-client-wsl-features-server-');
    windowsRoot = path.join(root, 'windows-project');
    await mkdir(windowsRoot);
    const claudeDir = path.join(root, 'claude');
    await mkdir(path.join(claudeDir, 'sessions'), { recursive: true });
    // A .cmd shim runs the Node fake for Windows sessions, as npm installs Claude Code.
    const cli = path.join(root, 'fakeclaude.cmd');
    await writeFile(cli, `@node "${FAKE_CLI}" %*\r\n`);
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
      cwd: repoRoot,
      env: {
        ...process.env,
        PORT: String(port),
        CLAUDE_CONFIG_DIR: claudeDir,
        AI_CLIENT_DATA_DIR: path.join(root, 'data'),
        AI_CLIENT_CLAUDE_CLI: cli,
        AI_CLIENT_WSL_CLAUDE_CLI: fixture.fakeClaude,
        AI_CLIENT_TEST_SERVER: '1',
      },
      stdio: 'ignore',
    });
    const deadline = Date.now() + 45_000;
    let healthy = false;
    while (!healthy && Date.now() < deadline) {
      healthy = await fetch(`${base}/api/health`).then((r) => r.ok, () => false);
      if (!healthy) await delay(200);
    }
    if (!healthy) throw new Error('server did not start');
    // A repository with an uncommitted change inside the distribution.
    const script = [
      `cd '${fixture.project}'`,
      'git init -q -b main',
      "printf 'one\\n' > notes.txt",
      'git add notes.txt',
      'git -c user.name=Test -c user.email=test@example.com -c commit.gpgsign=false commit -q -m "first commit"',
      "printf 'two\\n' >> notes.txt",
    ].join(' && ');
    const result = await fixture.access.run(d, ['sh', '-c', script]);
    if (result.exitCode !== 0) throw new Error(`git fixture failed: ${result.stdout}`);
  }, 120_000);

  afterAll(async () => {
    for (const id of startedIds.splice(0)) await fetch(`${base}/api/sessions/${id}/stop`, { method: 'POST' }).catch(() => undefined);
    if (server?.pid !== undefined) {
      await fetch(`${base}/api/server/shutdown`, { method: 'POST' }).catch(() => undefined);
      await waitFor(() => !alive(server.pid ?? 0), 'server end', 15_000).catch(() => server.kill());
    }
    await fixture?.remove([...relayDirs]);
    expect(runningDistributions()).toEqual(runningAtStart);
  }, 90_000);

  // plan-windows_native/REQ-79
  it('the git routes with the environment of the session give the repository, the changes and the history of the distribution', async () => {
    const at = (route: string) => `${route}?path=${encodeURIComponent(fixture.project)}&environment=${encodeURIComponent(d)}`;
    const repository = await json<{ status: string; repositories: { root: string; name: string }[] }>(at('/api/git/repository'));
    expect(repository.status).toBe(200);
    expect(repository.body).toMatchObject({ status: 'repositories', repositories: [{ root: fixture.project, name: 'demo project' }] });
    const changes = await json<{ changes: { group: string; kind: string; path: string }[] }>(at('/api/git/changes'));
    expect(changes).toEqual({ status: 200, body: { changes: [{ group: 'unstaged', kind: 'modified', path: 'notes.txt' }] } });
    const history = await json<{ commits: { message: string }[] }>(at('/api/git/history'));
    expect(history.status).toBe(200);
    expect(history.body.commits.map((commit) => commit.message)).toEqual(['first commit']);
  }, 60_000);

  // plan-windows_native/REQ-80, REQ-81
  it('Processes lists the Windows and the WSL session with their environment; Terminate on the WSL row ends it as a stop from the list', async () => {
    const windowsId = await startWindows(windowsRoot);
    const { id: wslId, report } = await startWsl(fixture.project);
    await waitForState(windowsId, 'idle').catch(async () => waitForState(windowsId, 'working'));

    const wslRow = await rowWhen((rows) => rows.find((row) => row.environment === d && row.folder === fixture.project), 'WSL session');
    expect(wslRow).toMatchObject({ kind: 'claude-session', hosted: true, environment: d, folder: fixture.project });
    const windowsRow = await rowWhen(
      (rows) => rows.find((row) => (row.kind === 'claude-session' || row.kind === 'fake-claude') && row.environment === 'Windows' && row.folder !== undefined && path.resolve(row.folder) === path.resolve(windowsRoot)),
      'Windows session',
    );
    expect(windowsRow.environment).toBe('Windows');
    for (const row of await processes()) {
      if (row.kind === 'app-server' || row.kind === 'test-server') expect(row).not.toHaveProperty('environment');
    }

    const terminated = await post<{ outcome: string }>('/api/processes/terminate', { pid: wslRow.pid, startedAt: wslRow.startedAt });
    expect(terminated.status).toBe(200);
    expect(['ended', 'gone']).toContain(terminated.body.outcome);
    await waitForState(wslId, 'ended');
    expect(await fixture.termCount(wslId)).toBe(1);
    expect(await fixture.isAlive(report.pid!)).toBe(false);
    expect((await processes()).some((row) => row.pid === wslRow.pid)).toBe(false);
    expect((await listed(windowsId))?.state).not.toBe('ended');
  }, 180_000);

  // plan-windows_native/REQ-87, with the one running distribution of this machine
  it('ten active sessions across Windows and the distribution are all listed, each with its state, and the list answers fast', async () => {
    const ids: string[] = [];
    for (let index = 0; index < 5; index += 1) {
      const folder = path.join(windowsRoot, `w${index}`);
      await mkdir(folder);
      ids.push(await startWindows(folder));
    }
    for (let index = 0; index < 5; index += 1) {
      const folder = `${fixture.root}/wsl-${index}`;
      expect((await fixture.access.run(d, ['mkdir', '-p', folder])).exitCode).toBe(0);
      ids.push((await startWsl(folder)).id);
    }
    const sessions = (await json<ListedSession[]>('/api/sessions')).body;
    const ours = sessions.filter((session) => ids.includes(session.id));
    expect(ours).toHaveLength(10);
    expect(ours.filter((session) => session.environment === d)).toHaveLength(5);
    for (const session of ours) expect(['idle', 'working', 'needs_input']).toContain(session.state);
    // The median of several reads: one machine stall cannot fail it (knowledge base `e2e-load-proof-time-limits`).
    const durations: number[] = [];
    for (let round = 0; round < 5; round += 1) {
      const started = performance.now();
      await json<ListedSession[]>('/api/sessions');
      durations.push(performance.now() - started);
    }
    durations.sort((a, b) => a - b);
    expect(durations[2]).toBeLessThan(1000);
    for (const id of ids) await fetch(`${base}/api/sessions/${id}/stop`, { method: 'POST' });
    for (const id of ids) await waitForState(id, 'ended');
  }, 300_000);
});
