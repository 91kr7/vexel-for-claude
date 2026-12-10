// REQ tests of plan-windows_native, batch processes-on-windows, against real server processes on Windows.
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { windowsFolderForm } from './folders/windows-folder-form.js';
import { WindowsProcessReader } from './processes/windows-process-reader.js';
import { FAKE_CLI, delay, tempDir, waitFor } from './test-support.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const onWindows = process.platform === 'win32';

interface Row {
  kind: string;
  pid: number;
  startedAt: number;
  port?: number;
  folder?: string;
  thisInstance: boolean;
  hosted: boolean;
  hanging: boolean;
}

interface Started {
  child: ChildProcess;
  port: number;
  base: string;
  exit: Promise<number | null>;
}

const started: ChildProcess[] = [];
let root: string;
let dataDir: string;
let claudeDir: string;
let cli: string;
let folders: { one: string; two: string; three: string };
let a: Started;
let b: Started;
let c: Started;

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

/** A POST with a chosen Host header: fetch does not let a test set it. */
function postWithHost(url: string, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const request = http.request(url, { method: 'POST', headers: { host } }, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    request.on('error', reject);
    request.end();
  });
}

async function startServer(env: Record<string, string>): Promise<Started> {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  // The real node process, not a wrapper, so the cleanup reaches it (knowledge base tests-stop-their-processes).
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
    cwd: repoRoot,
    env: { ...process.env, PORT: String(port), CLAUDE_CONFIG_DIR: claudeDir, AI_CLIENT_DATA_DIR: dataDir, AI_CLIENT_CLAUDE_CLI: cli, ...env },
    stdio: 'ignore',
  });
  started.push(child);
  const exit = new Promise<number | null>((resolve) => child.once('exit', (code) => resolve(code)));
  const deadline = Date.now() + 30_000;
  while (!(await fetch(`${base}/api/health`).then((r) => r.ok, () => false))) {
    if (Date.now() > deadline) throw new Error('server did not start');
    await delay(200);
  }
  return { child, port, base, exit };
}

async function startSession(server: Started, folder: string): Promise<void> {
  const response = await fetch(`${server.base}/api/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: folder }),
  });
  expect(response.status).toBe(201);
}

async function rows(server: Started): Promise<Row[]> {
  const response = await fetch(`${server.base}/api/processes`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { processes: Row[] }).processes;
}

const rowOf = (list: Row[], pid: number | undefined) => list.find((row) => row.pid === pid);
const sessionRow = (list: Row[], folder: string) => list.find((row) => row.kind === 'claude-session' && row.folder === folder);

async function terminate(server: Started, row: Pick<Row, 'pid' | 'startedAt'>): Promise<string> {
  const response = await fetch(`${server.base}/api/processes/terminate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pid: row.pid, startedAt: row.startedAt }),
  });
  expect(response.status).toBe(200);
  return ((await response.json()) as { outcome: string }).outcome;
}

/** The launcher marker of a process on Windows: `<pid>:<creation time in epoch ms>`. */
async function launcherOf(pid: number): Promise<string> {
  const fact = (await new WindowsProcessReader({ markerDir: path.join(root, 'no-markers') }).readProcesses()).find((entry) => entry.pid === pid);
  if (!fact) throw new Error(`process ${pid} not found`);
  return `${pid}:${fact.startTicks}`;
}

describe.runIf(onWindows)('plan-windows_native, processes on Windows, real servers', () => {
  beforeAll(async () => {
    root = await tempDir('ai-client-win-processes-');
    const make = async (name: string) => {
      const folder = path.join(root, 'Work', name);
      await mkdir(folder, { recursive: true });
      return windowsFolderForm(folder);
    };
    folders = { one: await make('One'), two: await make('Two'), three: await make('Three') };
    claudeDir = path.join(root, 'claude');
    await mkdir(claudeDir);
    dataDir = path.join(root, 'data');
    // The fake CLI is a .mjs file, which a ConPTY does not run: a .cmd shim runs it, as npm installs Claude Code.
    cli = path.join(root, 'fakeclaude.cmd');
    await writeFile(cli, `@node "${FAKE_CLI}" %*\r\n`);

    const ownLauncher = await launcherOf(process.pid);
    const helper = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true });
    started.push(helper);
    const goneLauncher = await launcherOf(helper.pid!);

    a = await startServer({ AI_CLIENT_LAUNCHER: ownLauncher });
    b = await startServer({ AI_CLIENT_LAUNCHER: goneLauncher });
    c = await startServer({ AI_CLIENT_LAUNCHER: ownLauncher, AI_CLIENT_TEST_SERVER: '1' });
    helper.kill();
    await waitFor(() => !alive(helper.pid!), 'launcher end', 10_000);

    await startSession(a, folders.one);
    await startSession(a, folders.two);
    await startSession(b, folders.three);
    const deadline = Date.now() + 30_000;
    let list = await rows(a);
    while (![folders.one, folders.two, folders.three].every((folder) => sessionRow(list, folder))) {
      if (Date.now() > deadline) throw new Error(`sessions not listed: ${JSON.stringify(list)}`);
      await delay(500);
      list = await rows(a);
    }
  }, 120_000);

  afterAll(async () => {
    for (const child of started) {
      if (child.pid !== undefined && alive(child.pid)) child.kill();
    }
    await waitFor(() => started.every((child) => child.pid === undefined || !alive(child.pid)), 'test processes end', 15_000).catch(() => undefined);
  }, 30_000);

  describe('plan-windows_native/REQ-13 the Processes section lists the app processes with their kinds', () => {
    it('gives this instance first, as an app server with its port', async () => {
      const list = await rows(a);
      expect(list[0]).toMatchObject({ kind: 'app-server', pid: a.child.pid, port: a.port, thisInstance: true });
      expect(list.filter((row) => row.thisInstance)).toHaveLength(1);
    }, 30_000);

    it('lists the other app server and the test server with their ports', async () => {
      const list = await rows(a);
      expect(rowOf(list, b.child.pid)).toMatchObject({ kind: 'app-server', port: b.port, thisInstance: false });
      expect(rowOf(list, c.child.pid)).toMatchObject({ kind: 'test-server', port: c.port, thisInstance: false });
    }, 30_000);

    it('lists the Claude sessions of every server with their folders', async () => {
      const list = await rows(a);
      for (const folder of [folders.one, folders.two, folders.three]) expect(sessionRow(list, folder)?.folder).toBe(folder);
    }, 30_000);
  });

  describe('plan-windows_native/REQ-14 the rows carry the same marks as on Linux', () => {
    it('the sessions of this instance are hosted and not hanging; the session of another server is neither', async () => {
      const list = await rows(a);
      expect(sessionRow(list, folders.one)).toMatchObject({ hosted: true, hanging: false });
      expect(sessionRow(list, folders.two)).toMatchObject({ hosted: true, hanging: false });
      expect(sessionRow(list, folders.three)).toMatchObject({ hosted: false, hanging: false });
    }, 30_000);

    it('a server whose launcher is gone is hanging; this instance and a server whose launcher runs are not', async () => {
      const list = await rows(a);
      expect(rowOf(list, b.child.pid)?.hanging).toBe(true);
      expect(rowOf(list, c.child.pid)?.hanging).toBe(false);
      expect(rowOf(list, a.child.pid)?.hanging).toBe(false);
    }, 30_000);

    it('another server gives the same rows, with its own instance marked', async () => {
      const list = await rows(c);
      expect(list[0]).toMatchObject({ pid: c.child.pid, kind: 'test-server', thisInstance: true });
      expect(rowOf(list, a.child.pid)).toMatchObject({ kind: 'app-server', port: a.port, thisInstance: false });
      expect(sessionRow(list, folders.one)).toMatchObject({ hosted: false, hanging: false });
    }, 30_000);
  });

  describe('plan-windows_native/REQ-15 Terminate follows the Linux rules', () => {
    it('the shutdown request from another origin or host is refused and stops nothing', async () => {
      const foreign = await fetch(`${c.base}/api/server/shutdown`, { method: 'POST', headers: { origin: 'http://192.168.1.20' } });
      expect(foreign.status).toBe(403);
      expect(await postWithHost(`${c.base}/api/server/shutdown`, `192.168.1.20:${c.port}`)).toBe(403);
      await delay(1000);
      expect(await fetch(`${c.base}/api/health`).then((r) => r.ok, () => false)).toBe(true);
    }, 30_000);

    it('a local shutdown request answers 202 and the server exits with code 0', async () => {
      const response = await fetch(`${c.base}/api/server/shutdown`, { method: 'POST' });
      expect(response.status).toBe(202);
      expect(await response.json()).toEqual({ status: 'stopping' });
      expect(await c.exit).toBe(0);
    }, 30_000);

    it('a row whose start time changed is "gone" and nothing stops', async () => {
      const row = rowOf(await rows(a), b.child.pid)!;
      expect(await terminate(a, { pid: row.pid, startedAt: row.startedAt + 1 })).toBe('gone');
      expect(alive(row.pid)).toBe(true);
    }, 30_000);

    it('Terminate of another app server stops it as on SIGTERM: its session ends, it exits with code 0, its records go', async () => {
      const before = await rows(a);
      const server = rowOf(before, b.child.pid)!;
      const session = sessionRow(before, folders.three)!;
      expect(await terminate(a, server)).toBe('ended');
      expect(await b.exit).toBe(0);
      await waitFor(() => !alive(session.pid), 'end of the session of the other server', 10_000);
      const after = await rows(a);
      expect(rowOf(after, server.pid)).toBeUndefined();
      expect(sessionRow(after, folders.three)).toBeUndefined();
      expect(existsSync(path.join(dataDir, 'processes', `${server.pid}.json`))).toBe(false);
      expect(existsSync(path.join(dataDir, 'processes', `${session.pid}.json`))).toBe(false);
    }, 60_000);

    it('Terminate of the current instance answers "ended", then it stops its sessions and exits with code 0', async () => {
      const list = await rows(a);
      const sessions = [sessionRow(list, folders.one)!, sessionRow(list, folders.two)!];
      expect(await terminate(a, list[0]!)).toBe('ended');
      expect(await a.exit).toBe(0);
      for (const session of sessions) await waitFor(() => !alive(session.pid), 'end of a hosted session', 10_000);
    }, 60_000);
  });
});
