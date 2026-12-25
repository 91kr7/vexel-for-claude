// REQ tests of plan-remote_access, batch disconnection, against the real server process. The server has its own data folder and
// ports, and its remote port is on 127.0.0.1 only.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type WebSocket from 'ws';
import { LOGIN_COOKIE, PASSWORD, VALID, askRemote, connectState, freePort, logIn, openRemoteSocket, tokenOf } from './remote/remote-test-support.js';
import { FAKE_CLI, type WsClient, connectWs, delay, tempDir, waitFor } from './test-support.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const LIMIT_MS = 2000;
// The median of the rounds decides, so one stall of a loaded machine fails nothing (knowledge base `e2e-load-proof-time-limits`).
const ROUNDS = 5;

let home: string;
let localPort: number;
let port: number;
let child: ChildProcess;
let output = '';
let id: string;
let pc: WsClient;
const sockets: WebSocket[] = [];

const local = (route: string, init?: RequestInit) => fetch(`http://127.0.0.1:${localPort}${route}`, init);
const json = (body: unknown, method = 'POST'): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const stateOf = async () => ((await (await local('/api/sessions')).json()) as { id: string; state: string }[]).find((session) => session.id === id)?.state;
const median = (durations: number[]) => [...durations].sort((a, b) => a - b)[Math.floor(durations.length / 2)]!;

async function put(change: unknown): Promise<string> {
  const answer = await local('/api/remote-access/settings', json(change, 'PUT'));
  expect(answer.status).toBe(200);
  return ((await answer.json()) as { status: string }).status;
}

const values = (change: Partial<typeof VALID> = {}) => ({ ...VALID, port: String(port), publicAddress: '127.0.0.1', password: '', ...change });

interface RemoteClient {
  token: string;
  streams: WebSocket[];
  closed: Promise<unknown>;
}

/** A logged-in client with the two live streams of the page: the session list and the open session. */
async function connectClient(username: string, password: string): Promise<RemoteClient> {
  const token = tokenOf(await logIn(port, username, password));
  const streams: WebSocket[] = [];
  for (const route of ['/api/sessions/events', `/api/sessions/${id}/attach`]) {
    const socket = await openRemoteSocket(port, route, { cookie: `${LOGIN_COOKIE}=${token}` });
    if (typeof socket === 'number') throw new Error(`refused with ${socket}`);
    sockets.push(socket);
    streams.push(socket);
  }
  return { token, streams, closed: Promise.all(streams.map((socket) => new Promise((resolve) => socket.once('close', resolve)))) };
}

/** Milliseconds from the request of `change` to the close of every stream of `clients`. */
async function timeToDisconnect(clients: RemoteClient[], change: unknown): Promise<number> {
  const start = performance.now();
  const saving = put(change);
  await Promise.all(clients.map((client) => client.closed));
  const duration = performance.now() - start;
  await saving;
  return duration;
}

const ticks = () => pc.text().split('TICK').length;

/** Makes the session work, so that it is busy during the disconnection. */
async function work(): Promise<void> {
  pc.send({ type: 'input', data: 'WORK\r' });
  const before = ticks();
  await waitFor(() => ticks() > before, 'the session at work', 20_000);
}

async function expectStillWorking(): Promise<void> {
  const before = ticks();
  await waitFor(() => ticks() > before + 1, 'more output of the session on the PC', 20_000);
  expect(await stateOf()).toBe('working');
  expect(pc.closeCode, 'the local client stays attached').toBeUndefined();
}

beforeAll(async () => {
  home = await tempDir('ai-client-main-disconnection-');
  const project = path.join(home, 'project');
  await mkdir(project);
  localPort = await freePort();
  port = await freePort();
  child = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
    cwd: repoRoot,
    env: {
      ...process.env,
      AI_CLIENT_VITE_DEV_PORT: '',
      PORT: String(localPort),
      AI_CLIENT_REMOTE_HOST: '127.0.0.1',
      AI_CLIENT_DATA_DIR: path.join(home, 'data'),
      CLAUDE_CONFIG_DIR: path.join(home, 'claude'),
      AI_CLIENT_CLAUDE_CLI: FAKE_CLI,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout?.on('data', (chunk) => (output += chunk));
  child.stderr?.on('data', (chunk) => (output += chunk));
  const deadline = Date.now() + 30_000;
  while (!(await local('/api/health').then((answer) => answer.ok, () => false))) {
    if (Date.now() > deadline || child.exitCode !== null) throw new Error(`the server did not start: ${output}`);
    await delay(50);
  }
  await put(values({ password: PASSWORD }));
  expect(await put({ enabled: true })).toBe('active');
  const started = await local('/api/sessions', json({ path: project }));
  expect(started.status).toBe(201);
  id = ((await started.json()) as { id: string }).id;
  pc = connectWs(`ws://127.0.0.1:${localPort}/api/sessions/${id}/attach`);
  await waitFor(() => pc.text().includes('READY'), 'fake CLI banner', 20_000);
}, 90_000);

afterAll(async () => {
  for (const socket of [...sockets, pc?.socket]) socket?.terminate();
  if (child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
    await exited;
    clearTimeout(timer);
  }
  await rm(home, { recursive: true, force: true });
}, 30_000);

describe('disconnection of the remote clients', { timeout: 120_000 }, () => {
  // plan-remote_access/REQ-38, REQ-40
  it('a new password or username disconnects every remote client within 2 seconds, and the session on the PC keeps working', async () => {
    await work();
    let [username, password] = [VALID.username, PASSWORD];
    const durations: number[] = [];
    for (let round = 0; round < ROUNDS; round += 1) {
      const clients = [await connectClient(username, password), await connectClient(username, password)];
      const old = { username, password };
      if (round % 2 === 0) password = `a new password ${round}`;
      else username = `user-${round}`;
      durations.push(await timeToDisconnect(clients, values({ username, password: password === old.password ? '' : password })));
      for (const { token } of clients) expect((await askRemote(port, 'GET', '/api/sessions', { token })).status, `round ${round}`).toBe(401);
      expect((await logIn(port, old.username, old.password)).status, `the old values, round ${round}`).toBe(401);
      expect((await logIn(port, username, password)).status, `the new values, round ${round}`).toBe(204);
    }
    expect(median(durations), `durations: ${durations.map(Math.round).join(', ')}`).toBeLessThan(LIMIT_MS);
    await work();
    await expectStillWorking();
    await put(values({ password: PASSWORD }));
  });

  // plan-remote_access/REQ-39, REQ-40
  it('the switch off disconnects every remote client within 2 seconds and closes the port, and the switch on asks for a new login', async () => {
    await work();
    const durations: number[] = [];
    for (let round = 0; round < ROUNDS; round += 1) {
      const clients = [await connectClient(VALID.username, PASSWORD), await connectClient(VALID.username, PASSWORD)];
      durations.push(await timeToDisconnect(clients, { enabled: false }));
      expect(await connectState(port), `round ${round}`).toBe('ECONNREFUSED');
      expect(await put({ enabled: true })).toBe('active');
      for (const { token } of clients) expect((await askRemote(port, 'GET', '/api/sessions', { token })).status, `round ${round}`).toBe(401);
    }
    expect(median(durations), `durations: ${durations.map(Math.round).join(', ')}`).toBeLessThan(LIMIT_MS);
    await work();
    await expectStillWorking();
  });

  // spec RemoteAccessControl: a restart of the listener ends no login
  it('a new port keeps the login', async () => {
    const { token } = await connectClient(VALID.username, PASSWORD);
    port = await freePort();
    expect(await put(values())).toBe('active');
    expect((await askRemote(port, 'GET', '/api/sessions', { token })).status).toBe(200);
  });
});
