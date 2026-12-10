// The full cycle of "restore open sessions at startup" against the real server process, with the fake CLI (SessionRestore, Server).
// Sessions of the machine of the server only: no WSL distribution is started or used.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { windowsFolderForm } from './folders/windows-folder-form.js';
import { FAKE_CLI, delay, snapshotTree, tempDir, userEntry, waitFor, writeHistorySession } from './test-support.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const onWindows = process.platform === 'win32';
const KEPT = '5b1c0f6e-7a44-4b0e-9d3c-0d9a4f1e2a01';
const TERMINATED = '5b1c0f6e-7a44-4b0e-9d3c-0d9a4f1e2a02';

interface ListedSession {
  id: string;
  folder: string;
  label: string;
  state: string;
}

interface Running {
  process: ChildProcess;
  base: string;
  exited: Promise<number | null>;
}

let root: string;
let project: string;
let claudeDir: string;
let dataDir: string;
let cli: string;
const servers: Running[] = [];

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

const ended = ({ process: server }: Running) => server.exitCode !== null || server.signalCode !== null;

async function startServer(): Promise<Running> {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
    cwd: repoRoot,
    env: { ...process.env, PORT: String(port), CLAUDE_CONFIG_DIR: claudeDir, AI_CLIENT_DATA_DIR: dataDir, AI_CLIENT_CLAUDE_CLI: cli, AI_CLIENT_TEST_SERVER: '1' },
    stdio: 'ignore',
  });
  const running = { process: server, base, exited: new Promise<number | null>((resolve) => server.once('exit', resolve)) };
  servers.push(running);
  const deadline = Date.now() + 45_000;
  while (!(await fetch(`${base}/api/health`).then((r) => r.ok, () => false))) {
    if (Date.now() > deadline || ended(running)) throw new Error('server did not start');
    await delay(100);
  }
  return running;
}

/** The clean stop: a local request on Windows, SIGTERM elsewhere. */
async function stopServer(running: Running): Promise<void> {
  if (onWindows) expect((await fetch(`${running.base}/api/server/shutdown`, { method: 'POST' })).status).toBe(202);
  else running.process.kill('SIGTERM');
  expect(await running.exited).toBe(0);
}

const sendJson = (method: string, url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url, { method, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

const sessionsOf = async ({ base }: Running) => (await (await fetch(`${base}/api/sessions`)).json()) as ListedSession[];
const optionOf = async ({ base }: Running) => (await (await fetch(`${base}/api/session-restore`)).json()) as unknown;
const savedFile = async () => JSON.parse(await readFile(path.join(dataDir, 'session-restore.json'), 'utf8')) as unknown;
/** The body of the route: startDistributions only on Windows. */
const choices = (enabled: boolean) => (onWindows ? { enabled, startDistributions: false } : { enabled });

async function choose({ base }: Running, enabled: boolean): Promise<void> {
  const response = await sendJson('PUT', `${base}/api/session-restore`, { enabled });
  expect([response.status, await response.json()]).toEqual([200, choices(enabled)]);
}

/** Starts a hosted session that its hooks report as the Claude Code session `claudeSessionId`. */
async function host({ base }: Running, claudeSessionId: string): Promise<string> {
  const started = await sendJson('POST', `${base}/api/sessions`, { path: project });
  expect(started.status).toBe(201);
  const { id } = (await started.json()) as { id: string };
  const hook = await sendJson('POST', `${base}/api/sessions/${id}/hook-events`, { hook_event_name: 'SessionStart', session_id: claudeSessionId });
  expect(hook.ok).toBe(true);
  return id;
}

/** The only session of the list, restored from the Claude Code session KEPT. */
async function expectRestored(running: Running): Promise<ListedSession> {
  await expect.poll(async () => (await sessionsOf(running)).length, { timeout: 20_000 }).toBe(1);
  const [session] = await sessionsOf(running);
  expect(session).toMatchObject({ folder: project, label: 'Keep this session' });
  expect(session?.state).not.toBe('ended');
  return session as ListedSession;
}

beforeAll(async () => {
  root = await realpath(await tempDir('ai-client-session-restore-server-'));
  project = path.join(root, 'demo');
  await mkdir(project);
  if (onWindows) project = await windowsFolderForm(project);
  claudeDir = path.join(root, 'claude');
  dataDir = path.join(root, 'data');
  cli = FAKE_CLI;
  if (onWindows) {
    // A ConPTY does not run a .mjs file: a .cmd shim runs it, as npm installs Claude Code.
    cli = path.join(root, 'fakeclaude.cmd');
    await writeFile(cli, `@node "${FAKE_CLI}" %*\r\n`);
  }
  await writeHistorySession(claudeDir, 'demo', KEPT, [userEntry('Keep this session', project)]);
  await writeHistorySession(claudeDir, 'demo', TERMINATED, [userEntry('Terminated by the user', project)]);
});

afterEach(async () => {
  for (const running of servers.splice(0)) {
    if (ended(running)) continue;
    if (onWindows) await fetch(`${running.base}/api/server/shutdown`, { method: 'POST' }).catch(() => undefined);
    else running.process.kill('SIGTERM');
    await waitFor(() => ended(running), 'server end', 15_000).catch(() => running.process.kill('SIGKILL'));
  }
}, 30_000);

afterAll(async () => {
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => undefined);
});

describe('restore the open sessions at startup, real server', () => {
  it('with the option on, a clean stop and a new start bring back the open session, not the terminated one; with it off, none', async () => {
    const claudeFiles = await snapshotTree(claudeDir);

    const first = await startServer();
    expect(await optionOf(first), 'off until the user turns it on').toEqual(choices(false));
    const foreign = await sendJson('PUT', `${first.base}/api/session-restore`, { enabled: true }, { origin: 'http://192.168.1.20' });
    expect(foreign.status).toBe(403);
    await choose(first, true);
    const kept = await host(first, KEPT);
    const terminated = await host(first, TERMINATED);
    expect((await fetch(`${first.base}/api/sessions/${terminated}/stop`, { method: 'POST' })).ok).toBe(true);
    await expect.poll(async () => (await sessionsOf(first)).find((session) => session.id === terminated)?.state, { timeout: 20_000 }).toBe('ended');
    await stopServer(first);
    const onlyKept = { enabled: true, startDistributions: false, sessions: [{ id: KEPT }] };
    expect(await savedFile(), 'the stop of the sessions does not empty the list').toEqual(onlyKept);

    const second = await startServer();
    expect((await expectRestored(second)).id, 'a new hosted session').not.toBe(kept);
    expect(await optionOf(second)).toEqual(choices(true));
    await stopServer(second);
    expect(await savedFile()).toEqual(onlyKept);

    const third = await startServer();
    await expectRestored(third);
    await choose(third, false);
    expect((await sessionsOf(third)).map((session) => session.state), 'turning it off ends no session').not.toContain('ended');
    await stopServer(third);
    expect(await savedFile()).toEqual({ enabled: false, startDistributions: false, sessions: [] });

    const fourth = await startServer();
    expect(await optionOf(fourth)).toEqual(choices(false));
    await delay(3000);
    expect(await sessionsOf(fourth)).toEqual([]);
    await stopServer(fourth);

    expect(await snapshotTree(claudeDir), 'nothing is written under the Claude Code folder').toEqual(claudeFiles);
  }, 240_000);
});
