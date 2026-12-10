// REQ tests of plan-windows_native, batch wsl-hosted-sessions, against the real server process on Windows and the real
// running default distribution. Claude Code inside the distribution is a sh fake (AI_CLIENT_WSL_CLAUDE_CLI) in a fixture
// folder under /tmp; ~/.claude of the distribution is never touched and no stopped distribution is started.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FAKE_CLI, delay, tempDir, waitFor } from './test-support.js';
import { buildWslHookSettings, wslHookCommand } from './wsl/wsl-session-launch.js';
import { type WslFixture, createWslFixture, runningDistributions } from './wsl/wsl-test-support.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const runningAtStart = runningDistributions();
const distribution = runningAtStart[0];

interface ListedSession {
  id: string;
  folder: string;
  label: string;
  state: string;
  environment?: string;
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

describe.runIf(distribution !== undefined)('plan-windows_native, hosted WSL sessions, real server', () => {
  const d = distribution!;
  let server: ChildProcess;
  let base: string;
  let fixture: WslFixture;
  let dataDir: string;
  const relayDirs = new Set<string>();
  const startedIds: string[] = [];

  const json = async <T>(url: string, init?: RequestInit) => {
    const response = await fetch(`${base}${url}`, init);
    return { status: response.status, body: (await response.json()) as T };
  };
  const post = <T>(url: string, body: unknown) => json<T>(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const listed = async (id: string) => (await json<ListedSession[]>('/api/sessions')).body.find((session) => session.id === id);

  async function waitForState(id: string, state: string): Promise<ListedSession> {
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      const session = await listed(id);
      if (session?.state === state) return session;
      await delay(200);
    }
    throw new Error(`session ${id} never reached ${state}: ${JSON.stringify(await listed(id))}`);
  }

  /** Starts a session and gives its id and the relay folder its fake read from `--settings`. */
  async function start(body: object): Promise<{ id: string; relayDir: string; report: Record<string, string> }> {
    const response = await post<{ id: string }>('/api/sessions', body);
    expect(response.status).toBe(201);
    const { id } = response.body;
    startedIds.push(id);
    const report = await fixture.report(id);
    const relayDir = /^--settings (\/tmp\/ai-client-hosted-[0-9a-f-]+)\/hook-settings\.json /.exec(report.args ?? '')?.[1];
    expect(relayDir, report.args).toBeDefined();
    relayDirs.add(relayDir!);
    return { id, relayDir: relayDir!, report };
  }

  beforeAll(async () => {
    fixture = await createWslFixture(d);
    const root = await tempDir('ai-client-wsl-hosted-server-');
    dataDir = path.join(root, 'data');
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
        AI_CLIENT_DATA_DIR: dataDir,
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
  }, 90_000);

  afterAll(async () => {
    for (const id of startedIds.splice(0)) await fetch(`${base}/api/sessions/${id}/stop`, { method: 'POST' }).catch(() => undefined);
    if (server?.pid !== undefined) {
      await fetch(`${base}/api/server/shutdown`, { method: 'POST' }).catch(() => undefined);
      await waitFor(() => !alive(server.pid ?? 0), 'server end', 15_000).catch(() => server.kill());
    }
    await fixture?.remove([...relayDirs]);
    expect(runningDistributions()).toEqual(runningAtStart);
  }, 60_000);

  // plan-windows_native/REQ-67
  it('GET /api/environments gives Windows first, then the running distribution, and starts no distribution', async () => {
    const { status, body } = await json<{ name: string; distribution: boolean; running?: boolean }[]>('/api/environments');
    expect(status).toBe(200);
    expect(body[0]).toEqual({ name: 'Windows', distribution: false });
    expect(body.find((entry) => entry.name === d)).toMatchObject({ distribution: true, running: true });
    expect(runningDistributions()).toEqual(runningAtStart);
  }, 30_000);

  // plan-windows_native/REQ-68, REQ-75
  it('GET /api/folders lists folders of the distribution by Linux path, the Windows drives included', async () => {
    const own = await json<{ path: string; parent: string | null; folders: string[]; environment?: string }>(
      `/api/folders?environment=${d}&path=${encodeURIComponent(fixture.root)}`,
    );
    expect(own.status).toBe(200);
    expect(own.body).toMatchObject({ path: fixture.root, parent: '/tmp', environment: d });
    expect(own.body.folders).toContain('demo project');
    expect(own.body.folders).not.toContain('fake-claude');

    const drive = await json<{ path: string; folders: string[] }>(`/api/folders?environment=${d}&path=/mnt/c`);
    expect(drive.status).toBe(200);
    expect(drive.body.folders).toContain('Users');

    const home = await json<{ path: string; environment?: string }>(`/api/folders?environment=${d}`);
    expect(home.status).toBe(200);
    expect(home.body.environment).toBe(d);
    expect(home.body.path.startsWith('/')).toBe(true);

    const typed = await json<{ path: string; environment?: string }>(`/api/folders?path=${encodeURIComponent(fixture.windowsPath(fixture.root))}`);
    expect(typed.status).toBe(200);
    expect(typed.body).toMatchObject({ path: fixture.root, environment: d });

    const relative = await json<{ error: string }>(`/api/folders?environment=${d}&path=relative`);
    expect(relative).toEqual({ status: 400, body: { error: 'invalid_path' } });
    const badName = await json<{ error: string }>(`/api/folders?environment=${encodeURIComponent('bad name')}&path=/tmp`);
    expect(badName).toEqual({ status: 400, body: { error: 'invalid_environment' } });
  }, 60_000);

  // plan-windows_native/REQ-69, REQ-70, REQ-72, REQ-76, REQ-86
  it('a session started in the distribution runs there, its state follows its hooks, a drop gives Linux paths, and stop ends it', async () => {
    const { id, relayDir, report } = await start({ path: fixture.project, environment: d });
    const session = await listed(id);
    expect(session).toMatchObject({ folder: fixture.project, environment: d, state: 'idle' });
    expect(report.cwd).toBe(fixture.project);
    expect(report.session).toBe(id);
    expect(report.marker).toBe('unset');
    expect(report.args).toMatch(/ --session-id [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(JSON.parse((await fixture.access.run(d, ['cat', `${relayDir}/hook-settings.json`])).stdout)).toEqual(buildWslHookSettings(relayDir));

    await fixture.sendPrompt(id, wslHookCommand(relayDir));
    const working = await waitForState(id, 'working');
    expect(working.label).toBe('Fix the WSL bug');
    await fixture.sendStop(id);
    await waitForState(id, 'idle');

    const dropped = await post<{ paths: string[] }>(`/api/sessions/${id}/dropped-paths`, { paths: ['C:\\Users\\me\\My Docs\\plan.md'] });
    expect(dropped).toEqual({ status: 200, body: { paths: ['/mnt/c/Users/me/My Docs/plan.md'] } });

    const stop = await fetch(`${base}/api/sessions/${id}/stop`, { method: 'POST' });
    expect(stop.status).toBeLessThan(300);
    await waitForState(id, 'ended');
    expect(await fixture.termCount(id)).toBe(1);
    expect(await fixture.isAlive(report.pid!)).toBe(false);
  }, 120_000);

  // plan-windows_native/REQ-75
  it('a \\\\wsl.localhost folder typed with the environment Windows starts inside its distribution, in its Linux path', async () => {
    const { id, report } = await start({ path: fixture.windowsPath(fixture.project), environment: 'Windows' });
    expect(await listed(id)).toMatchObject({ folder: fixture.project, environment: d });
    expect(report.cwd).toBe(fixture.project);
    await fetch(`${base}/api/sessions/${id}/stop`, { method: 'POST' });
    await waitForState(id, 'ended');
  }, 120_000);

  // plan-windows_native/REQ-76
  it('the dropped path route answers 409 for a Windows session and 404 for an unknown one', async () => {
    const root = await tempDir('ai-client-wsl-hosted-win-');
    const { status, body } = await post<{ id: string }>('/api/sessions', { path: root });
    expect(status).toBe(201);
    startedIds.push(body.id);
    expect(await post(`/api/sessions/${body.id}/dropped-paths`, { paths: ['C:\\a.txt'] })).toEqual({ status: 409, body: { error: 'not_wsl_session' } });
    expect(await post('/api/sessions/no-such-session/dropped-paths', { paths: ['C:\\a.txt'] })).toEqual({ status: 404, body: { error: 'session_not_found' } });
  }, 60_000);

  // plan-windows_native/REQ-78: a hosted WSL session clears the removal of its project under `<distribution>:<folder>` only
  it('starting a session in a removed distribution project clears that removal, and keeps the same path removed in another distribution', async () => {
    // The store may be rewriting the file: a read that does not parse is tried again.
    const savedRemovals = async (): Promise<string[]> => {
      for (let attempt = 0; ; attempt += 1) {
        try {
          const saved = JSON.parse(await readFile(path.join(dataDir, 'project-marks.json'), 'utf8')) as { removed?: Record<string, string> };
          return Object.keys(saved.removed ?? {});
        } catch (error) {
          if (attempt >= 50) throw error;
          await delay(100);
        }
      }
    };
    const own = `${d}:${fixture.project}`;
    const other = `OtherDistro:${fixture.project}`;
    for (const environment of [d, 'OtherDistro']) {
      const removed = await fetch(`${base}/api/projects/remove`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ folder: fixture.project, environment }),
      });
      expect(removed.status).toBe(204);
    }
    expect((await savedRemovals()).sort()).toEqual([own, other].sort());

    const { id } = await start({ path: fixture.project, environment: d });
    const deadline = Date.now() + 15_000;
    while ((await savedRemovals()).includes(own) && Date.now() < deadline) await delay(200);
    expect(await savedRemovals()).toEqual([other]);

    await fetch(`${base}/api/sessions/${id}/stop`, { method: 'POST' });
    await waitForState(id, 'ended');
  }, 120_000);
});
