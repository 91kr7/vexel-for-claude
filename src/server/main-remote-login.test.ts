// REQ tests of plan-remote_access, batch login, against the real server process. Each server has its own data folder and ports, and
// its remote port is on 127.0.0.1 only.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { LOGIN_COOKIE, PASSWORD, VALID, askRemote, freePort, logIn, openRemoteSocket, tokenOf } from './remote/remote-test-support.js';
import { FAKE_CLI, connectWs, delay, hex, tempDir, waitFor } from './test-support.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const FORBIDDEN = { status: 403, body: '{"error":"forbidden"}' };

let home: string;
let dataDir: string;
let project: string;
let localPort: number;
let port: number;
let child: ChildProcess;
let output = '';
const sockets: WebSocket[] = [];

const local = (route: string, init?: RequestInit) => fetch(`http://127.0.0.1:${localPort}${route}`, init);
const json = (body: unknown, method = 'POST'): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const settings = async () => (await (await local('/api/remote-access/settings')).json()) as Record<string, unknown>;
const cookie = (token: string) => ({ cookie: `${LOGIN_COOKIE}=${token}` });

async function start(): Promise<void> {
  child = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
    cwd: repoRoot,
    env: {
      ...process.env,
      AI_CLIENT_VITE_DEV_PORT: '',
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
  const deadline = Date.now() + 30_000;
  while (!(await local('/api/health').then((answer) => answer.ok, () => false))) {
    if (Date.now() > deadline || child.exitCode !== null) throw new Error(`the server did not start: ${output}`);
    await delay(50);
  }
}

async function stop(signal: NodeJS.Signals): Promise<number | null> {
  if (child.exitCode !== null || child.signalCode !== null) return child.exitCode;
  const exited = new Promise<number | null>((resolve) => child.once('exit', resolve));
  child.kill(signal);
  return exited;
}

beforeAll(async () => {
  home = await tempDir('ai-client-main-login-');
  dataDir = path.join(home, 'data');
  project = path.join(home, 'secret-project');
  await mkdir(project);
  localPort = await freePort();
  port = await freePort();
  await start();
  expect((await local('/api/remote-access/settings', json({ ...VALID, port: String(port), publicAddress: '127.0.0.1' }, 'PUT'))).status).toBe(200);
  const on = (await (await local('/api/remote-access/settings', json({ enabled: true }, 'PUT'))).json()) as { status: string };
  expect(on.status).toBe('active');
}, 60_000);

afterAll(async () => {
  for (const socket of sockets) socket.terminate();
  await stop('SIGKILL');
  await rm(home, { recursive: true, force: true });
});

async function startSession(): Promise<string> {
  const answer = await local('/api/sessions', json({ path: project }));
  expect(answer.status).toBe(201);
  return ((await answer.json()) as { id: string }).id;
}

const stateOf = async (id: string) => ((await (await local('/api/sessions')).json()) as { id: string; state: string }[]).find((session) => session.id === id)?.state;

/** One local request with full control of its Host and Origin. */
function localRequest(route: string, headers: Record<string, string>, method = 'GET'): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port: localPort, path: route, method, headers }, (response) => {
      let body = '';
      response.on('data', (chunk) => (body += chunk));
      response.on('end', () => resolve({ status: response.statusCode ?? 0, body }));
    });
    request.on('error', reject);
    request.end();
  });
}

function localSocket(headers: Record<string, string>): Promise<number> {
  return new Promise((resolve) => {
    const socket = new WebSocket(`ws://127.0.0.1:${localPort}/api/sessions/events`, { headers });
    sockets.push(socket);
    socket.on('error', () => undefined);
    socket.once('open', () => {
      socket.terminate();
      resolve(101);
    });
    socket.once('unexpected-response', (request, response) => {
      resolve(response.statusCode ?? 0);
      request.destroy();
    });
  });
}

describe('remote login of the server', { timeout: 60_000 }, () => {
  // plan-remote_access/REQ-26, REQ-27
  it('gives the sessions of the PC and their terminals only after the login', async () => {
    const id = await startSession();
    const terminal = `/api/sessions/${id}/attach`;
    const before = await askRemote(port, 'GET', '/api/sessions');
    expect([before.status, before.body]).toEqual([401, '{"error":"login_required"}']);
    expect(await openRemoteSocket(port, terminal)).toBe(401);
    expect(await openRemoteSocket(port, '/api/sessions/events')).toBe(401);
    expect((await askRemote(port, 'POST', '/api/sessions', { body: { path: project } })).status).toBe(401);
    expect(await (await local('/api/sessions')).json(), 'no session started from outside').toHaveLength(1);

    const token = tokenOf(await logIn(port, VALID.username, PASSWORD));
    const list = await askRemote(port, 'GET', '/api/sessions', { token });
    expect(list.status).toBe(200);
    expect((JSON.parse(list.body) as { id: string }[]).map((session) => session.id)).toEqual([id]);

    const socket = await openRemoteSocket(port, terminal, cookie(token));
    if (typeof socket === 'number') throw new Error(`refused with ${socket}`);
    sockets.push(socket);
    let text = '';
    socket.on('message', (data) => (text += String(data)));
    socket.send(JSON.stringify({ type: 'input', data: 'far' }));
    await waitFor(() => text.includes(`IN:${hex('far')}`), 'the remote input echoed by the CLI');

    const ended = new Promise((resolve) => socket.once('close', resolve));
    expect((await askRemote(port, 'POST', '/api/logout', { token })).status).toBe(204);
    await ended;
    expect((await askRemote(port, 'GET', '/api/sessions', { token })).status).toBe(401);
    expect(await stateOf(id), 'the session goes on').toBe('idle');
  });

  // plan-remote_access/REQ-12
  it('gives no settings, certificate or hook to a logged-in remote client that says it is local, and changes nothing', async () => {
    const id = await startSession();
    const token = tokenOf(await logIn(port, VALID.username, PASSWORD));
    const saved = await settings();
    const headers = { 'x-forwarded-for': '127.0.0.1', forwarded: 'for=127.0.0.1' };
    const localHost = { ...headers, host: `localhost:${localPort}` };
    for (const [method, route, body] of [
      ['GET', '/api/remote-access/settings', undefined],
      ['PUT', '/api/remote-access/settings', { enabled: false }],
      ['PUT', '/api/remote-access/settings', { ...VALID, username: 'mallory' }],
      ['GET', '/api/remote-access/certificate', undefined],
      ['POST', '/api/remote-access/certificate', undefined],
      ['POST', `/api/sessions/${id}/hook-events`, { hook_event_name: 'PermissionRequest' }],
      ['GET', '/api/health', undefined],
    ] as const) {
      const answer = await askRemote(port, method, route, { token, headers, body });
      expect(answer.status, `${method} ${route}`).toBe(404);
      expect(answer.body).not.toContain(VALID.username);
      const claimed = await askRemote(port, method, route, { token, headers: localHost, body });
      expect(claimed.status, `${method} ${route} with a local Host`).toBe(method === 'GET' ? 404 : 403);
      expect(claimed.body).not.toContain(VALID.username);
    }
    expect(await settings()).toEqual(saved);
    await delay(300);
    expect(await stateOf(id)).toBe('idle');
  });

  // plan-remote_access/REQ-33, REQ-37: every rule of LocalAccessGuard
  it('keeps every local access rule on the local listener, with no login', async () => {
    const host = `127.0.0.1:${localPort}`;
    const passes: Record<string, string>[] = [
      { host },
      { host: `localhost:${localPort}` },
      { host, origin: `http://127.0.0.1:${localPort}` },
      { host, origin: `http://localhost:${localPort}` },
    ];
    const refused: Record<string, string>[] = [
      { host: `vexel.example.com:${localPort}` },
      { host: `192.168.1.10:${localPort}` },
      { host, origin: `https://127.0.0.1:${port}` },
      { host, origin: `http://127.0.0.1:${port}` },
      { host, origin: `https://127.0.0.1:${localPort}` },
      { host, origin: 'http://localhost:8080' },
      { host, origin: 'http://localhost:5173' },
      { host, origin: `http://example.com:${localPort}` },
      { host, origin: 'null' },
      { host, origin: `http://localhost:${localPort}/` },
    ];
    for (const headers of passes) {
      expect((await localRequest('/api/sessions', headers)).status, JSON.stringify(headers)).toBe(200);
      expect(await localSocket(headers), JSON.stringify(headers)).toBe(101);
    }
    for (const headers of refused) {
      for (const [method, route] of [['GET', '/api/sessions'], ['POST', '/api/sessions'], ['GET', '/api/remote-access/settings'], ['GET', '/unknown']] as const)
        expect(await localRequest(route, headers, method), `${method} ${route} ${JSON.stringify(headers)}`).toEqual(FORBIDDEN);
      expect(await localSocket(headers), JSON.stringify(headers)).toBe(403);
    }
    expect(await (await local('/api/access-kind')).json()).toEqual({ kind: 'local' });
    for (const [method, route] of [['GET', '/login'], ['POST', '/api/login'], ['POST', '/api/logout']] as const)
      expect((await localRequest(route, { host }, method)).status, `${method} ${route}`).toBe(404);
  });

  // plan-remote_access/REQ-29, REQ-30
  it('a flood of failed logins is blocked while the local client lists and drives a session', async () => {
    const id = await startSession();
    const client = connectWs(`ws://127.0.0.1:${localPort}/api/sessions/${id}/attach`);
    sockets.push(client.socket);
    await waitFor(() => client.text().includes('READY'), 'fake CLI banner');

    let flooding = true;
    const statuses: number[] = [];
    const flood = Promise.all(
      Array.from({ length: 20 }, async () => {
        while (flooding) statuses.push((await logIn(port, VALID.username, 'wrong password')).status);
      }),
    );
    for (let round = 0; round < 10; round += 1) {
      const start = performance.now();
      expect((await local('/api/sessions')).status).toBe(200);
      client.send({ type: 'input', data: `r${round}` });
      await waitFor(() => client.text().includes(`IN:${hex(`r${round}`)}`), `input ${round}`);
      expect(performance.now() - start).toBeLessThan(8000);
      await delay(100);
    }
    flooding = false;
    await flood;
    expect(statuses.length).toBeGreaterThan(50);
    expect(statuses.filter((status) => status === 401)).toHaveLength(5);
    expect(new Set(statuses)).toEqual(new Set([401, 429]));
    expect((await logIn(port, VALID.username, PASSWORD)).status).toBe(429);
    expect((await local('/api/sessions', json({ path: project }))).status, 'the local client is not blocked').toBe(201);
  });

  // plan-remote_access/REQ-31, REQ-17: decision "End of a login" and "Restart"
  it('ends every login at a restart, exits with a remote stream open, and leaves no secret in the output or on disk', async () => {
    expect(await stop('SIGTERM')).toBe(0);
    await start();
    const deadline = Date.now() + 15_000;
    let answer = await logIn(port, VALID.username, PASSWORD).catch(() => undefined);
    while (answer === undefined && Date.now() < deadline) {
      await delay(100);
      answer = await logIn(port, VALID.username, PASSWORD).catch(() => undefined);
    }
    const token = tokenOf(answer!);
    await logIn(port, VALID.username, 'my mistyped password');
    await askRemote(port, 'POST', '/api/login', { body: `{"password":"${PASSWORD}"` });
    const socket = await openRemoteSocket(port, '/api/sessions/events', cookie(token));
    if (typeof socket === 'number') throw new Error(`refused with ${socket}`);
    const ended = new Promise((resolve) => socket.once('close', resolve));
    expect(await stop('SIGTERM')).toBe(0);
    await ended;

    for (const name of await readdir(dataDir, { recursive: true })) {
      const file = path.join(dataDir, name);
      if (!(await stat(file)).isFile()) continue;
      const content = await readFile(file, 'latin1');
      for (const secret of [PASSWORD, 'my mistyped password', token]) expect(content, name).not.toContain(secret);
    }

    await start();
    await expect.poll(() => askRemote(port, 'GET', '/api/sessions', { token }).then(({ status }) => status, () => 0), { timeout: 15_000 }).toBe(401);
    for (const secret of [PASSWORD, 'my mistyped password', 'wrong password', token, LOGIN_COOKIE]) expect(output).not.toContain(secret);
  });
});
