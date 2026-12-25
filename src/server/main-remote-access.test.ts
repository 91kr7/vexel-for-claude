// REQ tests of plan-remote_access, batch remote-access-settings, against the real server process. Each server has its own data
// folder and ports, and its remote port is on 127.0.0.1 only.
import { type ChildProcess, spawn } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PASSWORD, VALID, closeServer, connectState, freePort, httpsRequest, occupy } from './remote/remote-test-support.js';
import { FAKE_CLI, delay, tempDir } from './test-support.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

interface Running {
  child: ChildProcess;
  base: string;
  output: () => string;
}

let home: string;
let dataDir: string;
let port: number;
const running: Running[] = [];

beforeEach(async () => {
  home = await tempDir('ai-client-main-remote-');
  dataDir = path.join(home, 'data');
  port = await freePort();
});

afterEach(async () => {
  for (const server of running.splice(0)) await stop(server);
  await rm(home, { recursive: true, force: true });
});

async function stop({ child }: Running): Promise<number | null> {
  if (child.exitCode !== null || child.signalCode !== null) return child.exitCode;
  const exited = new Promise<number | null>((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  // SIGTERM lets the server end its sessions: a killed server can leave a CLI that is still starting.
  const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
  return exited.finally(() => clearTimeout(timer));
}

async function start(): Promise<Running> {
  const localPort = await freePort();
  let output = '';
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
    cwd: repoRoot,
    env: {
      ...process.env,
      PORT: String(localPort),
      AI_CLIENT_REMOTE_HOST: '127.0.0.1',
      AI_CLIENT_DATA_DIR: dataDir,
      CLAUDE_CONFIG_DIR: path.join(home, 'claude'),
      AI_CLIENT_CLAUDE_CLI: FAKE_CLI,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout?.on('data', (chunk) => (output += chunk));
  child.stderr?.on('data', (chunk) => (output += chunk));
  const server = { child, base: `http://127.0.0.1:${localPort}`, output: () => output };
  running.push(server);
  const deadline = Date.now() + 30_000;
  while (!(await healthy(server))) {
    if (Date.now() > deadline || child.exitCode !== null) throw new Error(`the server did not start: ${output}`);
    await delay(50);
  }
  return server;
}

const healthy = ({ base }: Running) => fetch(`${base}/api/health`).then((answer) => answer.ok, () => false);

async function settings({ base }: Running, change?: unknown): Promise<Record<string, unknown>> {
  const init = change === undefined ? {} : { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(change) };
  const answer = await fetch(`${base}/api/remote-access/settings`, init);
  expect(answer.status).toBe(200);
  return (await answer.json()) as Record<string, unknown>;
}

const values = () => ({ ...VALID, port: String(port), publicAddress: '127.0.0.1' });

describe('remote access of the server', { timeout: 60_000 }, () => {
  // plan-remote_access/REQ-2, REQ-15, REQ-18, REQ-19
  it('is off at first, then opens an encrypted port that gives nothing without a login, and closes it with the switch', async () => {
    const server = await start();
    expect(await settings(server)).toMatchObject({ enabled: false, status: 'off' });
    await settings(server, values());
    expect(await connectState(port)).toBe('ECONNREFUSED');

    expect(await settings(server, { enabled: true })).toMatchObject({ status: 'active', address: `https://127.0.0.1:${port}` });
    const ca = new X509Certificate(await readFile(path.join(dataDir, 'remote-access', 'authority.pem'))).toString();
    for (const url of ['/', '/api/health', '/api/remote-access/settings', '/unknown'])
      expect(await httpsRequest(port, { path: url, ca, rejectUnauthorized: true })).toEqual({ status: 401, body: '{"error":"login_required"}' });
    await expect(fetch(`http://127.0.0.1:${port}/`)).rejects.toThrow();

    expect(await settings(server, { enabled: false })).toMatchObject({ status: 'off' });
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });

  // plan-remote_access/REQ-11
  it('keeps the values and the switch across a restart, and starts remote access again by itself', async () => {
    const first = await start();
    await settings(first, values());
    const before = await settings(first, { enabled: true });
    const authority = await readFile(path.join(dataDir, 'remote-access', 'authority.pem'), 'utf8');
    expect(await stop(first)).toBe(0);
    expect(await connectState(port)).toBe('ECONNREFUSED');

    const second = await start();
    const deadline = Date.now() + 15_000;
    while ((await connectState(port)) !== 'open' && Date.now() < deadline) await delay(50);
    expect((await httpsRequest(port)).status).toBe(401);
    expect(await settings(second)).toEqual(before);
    expect(await readFile(path.join(dataDir, 'remote-access', 'authority.pem'), 'utf8')).toBe(authority);
  });

  // plan-remote_access/REQ-9, REQ-10
  it('gives the reason and keeps the local client working when the port is in use, at the switch and at a restart', async () => {
    const reason = `Port ${port} is already in use.`;
    const project = path.join(home, 'project');
    await mkdir(project);
    const other = await occupy(port);
    try {
      const first = await start();
      await settings(first, values());
      expect(await settings(first, { enabled: true })).toMatchObject({ enabled: true, status: 'not_active', reason });
      expect(await healthy(first)).toBe(true);
      await stop(first);

      const second = await start();
      expect(await settings(second)).toMatchObject({ enabled: true, status: 'not_active', reason });
      expect(second.output()).toContain(reason);
      const session = await fetch(`${second.base}/api/sessions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: project }),
      });
      expect(session.ok).toBe(true);
    } finally {
      await closeServer(other);
    }
  });

  // plan-remote_access/REQ-10: decision "Broken settings file"
  it('starts with remote access off when the settings file is broken', async () => {
    const files = path.join(dataDir, 'remote-access');
    await mkdir(files, { recursive: true });
    await writeFile(path.join(files, 'settings.json'), '{"enabled":true,');
    expect(await settings(await start())).toMatchObject({ enabled: false, status: 'off', port: null });
  });

  // plan-remote_access/REQ-16, REQ-17
  it('leaves the password in no file of the data folder and not in the output', async () => {
    const server = await start();
    await settings(server, values());
    await settings(server, { enabled: true });
    await fetch(`${server.base}/api/remote-access/settings`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: `{"password":"${PASSWORD}"` });
    await httpsRequest(port, { path: `/?password=${encodeURIComponent(PASSWORD)}` });
    await stop(server);
    const names = (await readdir(dataDir, { recursive: true })).map((name) => path.join(dataDir, name));
    expect(names.some((name) => name.endsWith('settings.json'))).toBe(true);
    for (const name of names) {
      if (!existsSync(name) || !(await stat(name)).isFile()) continue;
      const content = await readFile(name, 'latin1');
      for (const form of [PASSWORD, Buffer.from(PASSWORD).toString('base64'), Buffer.from(PASSWORD).toString('hex')]) expect(content).not.toContain(form);
    }
    expect(server.output()).not.toContain(PASSWORD);
    expect(server.output()).not.toContain('PRIVATE KEY');
  });

  // plan-remote_access/REQ-15: spec Server, stop on SIGTERM
  it('exits with code 0 on SIGTERM while a remote connection is open', async () => {
    const server = await start();
    await settings(server, values());
    await settings(server, { enabled: true });
    const socket: net.Socket = tls.connect({ host: '127.0.0.1', port, rejectUnauthorized: false });
    socket.on('error', () => undefined);
    await new Promise<void>((resolve) => socket.once('secureConnect', () => resolve()));
    const closed = new Promise<void>((resolve) => socket.once('close', () => resolve()));
    socket.resume();
    expect(await stop(server)).toBe(0);
    await closed;
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });
});
