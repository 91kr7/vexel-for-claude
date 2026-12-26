// REQ tests of plan-remote_access, batch remote-use, against the real server process. The server has its own data folder and ports,
// and its remote port is on 127.0.0.1 only.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdir, realpath, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { LOGIN_COOKIE, PASSWORD, VALID, askRemote, freePort, httpsRequest, logIn, tokenOf, trusting } from './remote/remote-test-support.js';
import { FAKE_CLI, type WsClient, connectWs, delay, hex, tempDir, userEntry, waitFor, writeHistorySession } from './test-support.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const TIMEOUT_MS = 20_000;

let home: string;
let project: string;
let localPort: number;
let port: number;
let child: ChildProcess;
let output = '';
let token: string;
let certificate: Buffer;
const sockets: WebSocket[] = [];

interface Summary {
  id: string;
  folder: string;
  state: string;
  openRequest?: { kind: string; list: number; options: string[] };
}

const local = (route: string, init?: RequestInit) => fetch(`http://127.0.0.1:${localPort}${route}`, init);
const json = (body: unknown, method = 'POST'): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** A live stream of a client that trusts only the saved certificate file. */
async function openStream(route: string): Promise<WsClient> {
  const socket = new WebSocket(`wss://127.0.0.1:${port}${route}`, {
    ...(trusting(certificate, '127.0.0.1') as object),
    headers: { origin: `https://127.0.0.1:${port}`, cookie: `${LOGIN_COOKIE}=${token}` },
  });
  sockets.push(socket);
  const frames: string[] = [];
  const client: WsClient = {
    socket,
    frames,
    text: () => frames.join(''),
    closeCode: undefined,
    closed: new Promise((resolve) => socket.once('close', resolve)),
    send: (message) => socket.send(JSON.stringify(message)),
  };
  socket.on('message', (data) => frames.push(data.toString()));
  await new Promise((resolve, reject) => socket.once('open', resolve).once('error', reject));
  return client;
}

async function remote<T>(method: string, route: string, status: number, body?: unknown): Promise<T> {
  const answer = await askRemote(port, method, route, { token, ...(body === undefined ? {} : { body }) });
  expect(answer.status, `${method} ${route}: ${answer.body}`).toBe(status);
  return (answer.body === '' ? undefined : JSON.parse(answer.body)) as T;
}

/** A session as the last live event of a client gives it. */
const liveSession = (events: WsClient, id: string) =>
  events.frames
    .map((frame) => JSON.parse(frame) as { type: string; session?: Summary })
    .filter((event) => event.type === 'session' && event.session?.id === id)
    .at(-1)?.session;
const liveState = (events: WsClient, id: string) => liveSession(events, id)?.state;

beforeAll(async () => {
  home = await realpath(await tempDir('ai-client-main-remote-use-'));
  project = path.join(home, 'project');
  await mkdir(project);
  await writeHistorySession(path.join(home, 'claude'), 'project', 'past-one', [userEntry('An old message', project, { sessionId: 'past-one' })]);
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
  await local('/api/remote-access/settings', json({ ...VALID, port: String(port), publicAddress: '127.0.0.1' }, 'PUT'));
  const on = (await (await local('/api/remote-access/settings', json({ enabled: true }, 'PUT'))).json()) as { status: string };
  expect(on.status).toBe('active');
  certificate = Buffer.from(await (await local('/api/remote-access/certificate')).arrayBuffer());
  token = tokenOf(await logIn(port, VALID.username, PASSWORD));
}, 90_000);

afterAll(async () => {
  for (const socket of sockets) socket.terminate();
  if (child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
    await exited;
    clearTimeout(timer);
  }
  await rm(home, { recursive: true, force: true });
}, 30_000);

describe('remote use of the sessions', { timeout: 120_000 }, () => {
  // plan-remote_access/REQ-23
  it('a client that trusts only the saved certificate opens the page and gets live updates, and one that does not is stopped', async () => {
    const page = await httpsRequest(port, { ...trusting(certificate, '127.0.0.1'), path: '/api/access-kind', headers: { cookie: `${LOGIN_COOKIE}=${token}` } });
    expect(page).toEqual({ status: 200, body: '{"kind":"remote"}' });
    const events = await openStream('/api/sessions/events');
    const { id } = (await (await local('/api/sessions', json({ path: project }))).json()) as { id: string };
    await waitFor(() => liveState(events, id) !== undefined, 'the new session of the PC in the live list', TIMEOUT_MS);
    await expect(httpsRequest(port, { rejectUnauthorized: true, path: '/login' })).rejects.toThrow(/certificate/);
  });

  // plan-remote_access/REQ-34, REQ-35
  it('starts, lists, opens, writes to, answers, interrupts, stops and resumes a session, live on both clients', async () => {
    const events = await openStream('/api/sessions/events');
    const { id } = await remote<{ id: string }>('POST', '/api/sessions', 201, { path: project });
    const pcList = (await (await local('/api/sessions')).json()) as Summary[];
    expect(pcList.find((session) => session.id === id)?.folder).toBe(project);
    expect((await remote<Summary[]>('GET', '/api/sessions', 200)).find((session) => session.id === id)?.folder).toBe(project);

    const phone = await openStream(`/api/sessions/${id}/attach`);
    const pc = connectWs(`ws://127.0.0.1:${localPort}/api/sessions/${id}/attach`);
    sockets.push(pc.socket);
    const both = (text: string) => waitFor(() => phone.text().includes(text) && pc.text().includes(text), `${text} on both clients`, TIMEOUT_MS);
    const state = (expected: string) => waitFor(() => liveState(events, id) === expected, `the live state ${expected}`, TIMEOUT_MS);
    const type = (data: string) => phone.send({ type: 'input', data });
    await both('READY');

    type('hello\r');
    await both('LINE:hello');

    type('PERM\r');
    await both('PERMISSION?(y/n)');
    await state('needs_input');
    type('y');
    await both('ANSWER:y');
    await state('idle');

    type('WORK\r');
    await both('TICK1');
    await state('working');
    type('\x1b');
    await state('idle');

    await remote('POST', `/api/sessions/${id}/stop`, 202);
    await state('ended');
    expect(await phone.closed).toBe(1000);

    const resumed = await remote<{ id: string }>('POST', '/api/past-sessions/past-one/resume', 201);
    const again = await openStream(`/api/sessions/${resumed.id}/attach`);
    await waitFor(() => again.text().includes('"--resume","past-one"'), 'the resumed session', TIMEOUT_MS);
    await waitFor(() => liveState(events, resumed.id) !== undefined, 'the resumed session in the live list', TIMEOUT_MS);
    await remote('POST', `/api/sessions/${resumed.id}/stop`, 202);
  });

  // plan-unified_ui/REQ-67, REQ-68, REQ-69, REQ-71, REQ-72, with the real hook events
  it('refuses a permission and sends a message, only with a login and from the page of the client', async () => {
    const events = await openStream('/api/sessions/events');
    const { id } = await remote<{ id: string }>('POST', '/api/sessions', 201, { path: project });
    const phone = await openStream(`/api/sessions/${id}/attach`);
    const sees = (text: string) => waitFor(() => phone.text().includes(text), text, TIMEOUT_MS);
    const request = () => liveSession(events, id)?.openRequest;
    await sees('READY');

    const foreign = { origin: 'https://evil.example' };
    const refusals = async (route: string, body: object) =>
      (await Promise.all([askRemote(port, 'POST', route, { body }), askRemote(port, 'POST', route, { body, token, headers: foreign })])).map(({ status }) => status);
    expect(await refusals(`/api/sessions/${id}/message`, { text: 'not from the user' })).toEqual([401, 403]);

    await remote('POST', `/api/sessions/${id}/message`, 204, { text: 'ALLOW 3' });
    await waitFor(() => request()?.options.length === 3, 'the options of the permission', TIMEOUT_MS);
    const { list } = request()!;
    expect(await refusals(`/api/sessions/${id}/answer`, { list, option: 1 })).toEqual([401, 403]);
    await remote('POST', `/api/sessions/${id}/message`, 409, { text: '1 file is missing' });
    expect(phone.text()).not.toContain('ANSWERED:');

    await remote('POST', `/api/sessions/${id}/answer`, 204, { list, option: 3 });
    await sees('ANSWERED:3');
    await waitFor(() => request() === undefined, 'the end of the request', TIMEOUT_MS);
    expect(liveState(events, id)).toBe('needs_input');
    await remote('POST', `/api/sessions/${id}/message`, 204, { text: 'do this instead' });
    await sees('LINE:do this instead');
    expect(phone.text()).not.toContain(hex('not from the user'));
    await remote('POST', `/api/sessions/${id}/stop`, 202);
  });

  // plan-remote_access/REQ-34: decision "Terminal size", on the two real listeners
  it('gives the size of the phone while it is in use, and the size of the PC back when the phone leaves', async () => {
    const { id } = (await (await local('/api/sessions', json({ path: project }))).json()) as { id: string };
    const pc = connectWs(`ws://127.0.0.1:${localPort}/api/sessions/${id}/attach`);
    sockets.push(pc.socket);
    const winches = () => [...pc.text().matchAll(/WINCH:(\d+x\d+)/g)].map((match) => match[1]);
    const sizes = (...expected: string[]) => waitFor(() => winches().join() === expected.join(), `the sizes ${expected.join()}`, TIMEOUT_MS);
    await waitFor(() => pc.text().includes('READY'), 'fake CLI banner', TIMEOUT_MS);
    pc.send({ type: 'resize', cols: 200, rows: 50 });
    await sizes('200x50');
    const phone = await openStream(`/api/sessions/${id}/attach`);
    phone.send({ type: 'resize', cols: 45, rows: 40 });
    await sizes('200x50', '45x40');
    phone.socket.close();
    await sizes('200x50', '45x40', '200x50');
  });
});
