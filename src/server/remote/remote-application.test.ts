// Tests of plan-remote_access and plan-android_install: RemoteGate, LoginRoute, InstallInformation, AccessKindRoute and RemoteApplication specs, from the outside on a
// real RemoteListener on 127.0.0.1, with the real list of the application routes and a clock that the test sets.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type WebSocket from 'ws';
import { type ApplicationServices, registerApplicationRoutes } from '../application-routes.js';
import { delay, tempDir } from '../test-support.js';
import { CertificateAuthority, type ServerCredentials } from './certificate-authority.js';
import { LoginBlock } from './login-block.js';
import { LOGIN_MS, LoginRegister } from './login-register.js';
import { CredentialCheck, type SavedCredentials, hashPassword } from './password-hash.js';
import { PrivateFiles } from './private-files.js';
import { RemoteAccessControl } from './remote-access-control.js';
import { RemoteAccessStore } from './remote-access-store.js';
import { registerRemoteApplication } from './remote-application.js';
import { type RemoteListener, openRemoteListener } from './remote-listener.js';
import { LOGIN_COOKIE, PASSWORD, askRemote, cheapHash, connectState, freePort, logIn, openRemoteSocket, tokenOf } from './remote-test-support.js';

const MINUTE = 60_000;
const HTML = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };
const LOCAL_CLAIMS = {
  host: 'localhost:4001',
  'x-forwarded-for': '127.0.0.1',
  'x-forwarded-host': 'localhost',
  'x-forwarded-proto': 'http',
  'x-real-ip': '127.0.0.1',
  forwarded: 'for=127.0.0.1;host=localhost;proto=http',
};
const { host: _localHost, ...LOCAL_CLAIMS_WITHOUT_HOST } = LOCAL_CLAIMS;
const SECRET = 'session data of the PC';
const PUBLIC_FILES = ['/manifest.webmanifest', '/app-icon-192.png', '/app-icon-512.png', '/app-icon-maskable-512.png'];

let dataDir: string;
let webRoot: string;
let tls127: ServerCredentials;
let port: number;
let publicAddress: string;
let time: number;
let logins: LoginRegister;
let block: LoginBlock;
let saved: SavedCredentials;
let credentials: CredentialCheck;
let routes: { method: string; url: string }[];
let serviceCalls: string[];
let handled: string[];
const listeners: RemoteListener[] = [];
const sockets: { destroy(): unknown }[] = [];

beforeAll(async () => {
  vi.stubEnv('AI_CLIENT_REMOTE_HOST', '127.0.0.1');
  dataDir = await tempDir('ai-client-remote-application-');
  webRoot = path.join(dataDir, 'web');
  await mkdir(path.join(webRoot, 'assets'), { recursive: true });
  await writeFile(path.join(webRoot, 'index.html'), `<title>${SECRET}</title>`);
  await writeFile(path.join(webRoot, 'assets', 'index.js'), `// ${SECRET}`);
  tls127 = await new CertificateAuthority({ files: new PrivateFiles(dataDir) }).serverCredentials('127.0.0.1');
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

beforeEach(async () => {
  time = Date.parse('2026-12-25T10:00:00Z');
  logins = new LoginRegister({ now: () => time });
  block = new LoginBlock({ now: () => time });
  saved = { username: 'anna', password: cheapHash(PASSWORD) };
  credentials = new CredentialCheck(() => saved);
  routes = [];
  serviceCalls = [];
  handled = [];
  port = await freePort();
  publicAddress = '127.0.0.1';
});

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.destroy();
  for (const listener of listeners.splice(0)) await listener.close();
});

/** Shared services that only record the calls they get. */
function recordingServices(): ApplicationServices {
  const service = (name: string) =>
    new Proxy({}, { get: (_target, member) => (typeof member === 'string' && member !== 'then' ? () => void serviceCalls.push(`${name}.${member}`) : undefined) });
  const names = [
    'registry', 'tracker', 'names', 'favorites', 'projectMarks', 'history', 'externalCheck', 'externalScanner', 'transcriptReader', 'attentionMonitor',
    'runningToolMonitor', 'usageMonitor', 'activityMonitor', 'gitRunner', 'planLimitsReader', 'processList', 'processTerminator',
  ];
  return {
    ...Object.fromEntries(names.map((name) => [name, service(name)])),
    releaseCheck: Promise.resolve({ status: 'none' }),
    releaseCheckOptions: { installedVersion: '1.0.0', sourceUrl: 'http://127.0.0.1:9/' },
    webRoot,
  } as unknown as ApplicationServices;
}

async function applicationRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('onRoute', ({ method, url }) => {
    for (const one of [method].flat()) routes.push({ method: one, url });
  });
  await registerApplicationRoutes(app, recordingServices());
  app.get('/api/probe', () => {
    handled.push('GET');
    return { data: SECRET };
  });
  app.post('/api/probe', () => {
    handled.push('POST');
    return { data: SECRET };
  });
  app.get('/api/probe/stream', (_request, reply) => {
    reply.hijack();
    reply.raw.writeHead(200);
    reply.raw.write('first');
  });
  app.get('/api/probe/socket', { websocket: true }, (socket) => {
    handled.push('socket');
    socket.send(SECRET);
    socket.on('message', (data) => socket.send(String(data)));
  });
}

const serve = (app: FastifyInstance) => registerRemoteApplication(app, { publicAddress, logins, block, credentials, registerRoutes: applicationRoutes });

async function open(): Promise<RemoteListener> {
  const listener = await openRemoteListener({ port, credentials: tls127, serve });
  listeners.push(listener);
  return listener;
}

const ask = (method: string, url: string, request?: Parameters<typeof askRemote>[3]) => askRemote(port, method, url, request);
const enter = (request?: Parameters<typeof logIn>[3]) => logIn(port, 'anna', PASSWORD, request);
const miss = (request?: Parameters<typeof logIn>[3]) => logIn(port, 'anna', 'wrong password', request);
const cookie = (token: string) => `${LOGIN_COOKIE}=${token}`;

async function openSocket(url: string, headers?: Record<string, string>): Promise<WebSocket> {
  const socket = await openRemoteSocket(port, url, headers);
  if (typeof socket === 'number') throw new Error(`the upgrade was refused with ${socket}`);
  sockets.push({ destroy: () => socket.terminate() });
  return socket;
}

const closed = (socket: WebSocket | net.Socket) => new Promise<void>((resolve) => (socket as net.Socket).once('close', () => resolve()));

/** Sends raw bytes over TLS and gives every byte of the answer, until the server closes or `quietMs` pass with no byte. */
async function raw(bytes: string, quietMs = 1500): Promise<{ text: string; closed: boolean }> {
  const socket = tls.connect({ host: '127.0.0.1', port, rejectUnauthorized: false });
  sockets.push(socket);
  socket.on('error', () => undefined);
  await new Promise<void>((resolve) => socket.once('secureConnect', () => resolve()));
  return new Promise((resolve) => {
    let text = '';
    let timer = setTimeout(() => resolve({ text, closed: false }), quietMs);
    socket.on('data', (chunk) => {
      text += chunk.toString('latin1');
      clearTimeout(timer);
      timer = setTimeout(() => resolve({ text, closed: false }), quietMs);
    });
    socket.once('close', () => {
      clearTimeout(timer);
      resolve({ text, closed: true });
    });
    socket.write(bytes);
  });
}

describe('every remote route needs a login', { timeout: 120_000 }, () => {
  // plan-remote_access/REQ-27, REQ-12, REQ-31, plan-android_install/REQ-6: fails for a new route that is open
  it('refuses each registered route with no login, with a wrong token and with an expired token', async () => {
    const expired = logins.create();
    time += LOGIN_MS;
    await open();
    const openRequests = new Set(['GET /login', 'GET /login.css', 'GET /login.js', 'POST /api/login', ...PUBLIC_FILES.map((url) => `GET ${url}`)]);
    const listed = routes.map(({ method, url }) => `${method} ${url}`);
    expect(listed).toEqual(expect.arrayContaining([...openRequests, 'GET /api/sessions', 'POST /api/sessions', 'GET /api/access-kind', 'POST /api/logout', 'GET /api/sessions/events']));
    expect(listed.length).toBeGreaterThan(35);

    const states: [string, Record<string, string>][] = [
      ['no login', {}],
      ['a wrong token', { cookie: cookie(Buffer.alloc(32, 1).toString('base64url')) }],
      ['an expired token', { cookie: cookie(expired) }],
    ];
    for (const { method, url } of routes) {
      if (openRequests.has(`${method} ${url}`)) continue;
      const target = url.replace(/:\w+/g, 'x').replace('*', 'index.html');
      for (const [state, headers] of states) {
        const label = `${method} ${target} with ${state}`;
        const reads = method === 'GET' || method === 'HEAD';
        const answer = await ask(method, target, { headers: { ...(reads ? LOCAL_CLAIMS : LOCAL_CLAIMS_WITHOUT_HOST), ...headers } });
        expect(answer.status, label).toBe(401);
        if (!reads) expect((await ask(method, target, { headers: { ...LOCAL_CLAIMS, ...headers } })).status, `${label} and a local Host`).toBe(403);
        if (method !== 'HEAD') expect(JSON.parse(answer.body), label).toEqual({ error: 'login_required' });
        if (method !== 'GET') continue;
        const page = await ask(method, target, { headers: { ...HTML, ...headers } });
        expect([page.status, page.headers.location], label).toEqual([302, '/login']);
        expect(page.body, label).not.toContain(SECRET);
        expect(await openRemoteSocket(port, target, headers), `WebSocket ${label}`).toBe(401);
      }
    }
    expect(handled).toEqual([]);
    expect(serviceCalls).toEqual([]);
  });

  // plan-remote_access/REQ-12: decision "Local only"
  it('has no route of the local listener only', async () => {
    await open();
    for (const { url } of routes) expect(url).not.toMatch(/remote-access|hook-events|health/);
  });

  // plan-remote_access/REQ-27
  it.each(['/', '/index.html', '/assets/index.js', '/unknown', '/api/unknown', '/login-page/login.html', '/.env'])('refuses GET %s as any other path', async (url) => {
    await open();
    expect((await ask('GET', url)).status).toBe(401);
    expect(await ask('GET', url, { headers: HTML })).toMatchObject({ status: 302, headers: { location: '/login' } });
  });

  // plan-remote_access/REQ-27: only the exact method and address are open
  it.each([
    '/login/', '//login', '/LOGIN', '/Login', '/login?', '/login?x=1', '/login#x', '/%6cogin', '/login%2f', '/login%00', '/./login', '/login/../index.html', '/login/../api/probe',
    '/login.css/../index.html', '/login.css?', '/login;x', '/login%2f..%2findex.html', '/..%2findex.html', '/login\\..\\index.html', '/login.js/', '/login.js.map', '/api/login', '/api/login/',
    '/api/probe?/login', '/api/probe#/login', '/assets/..%2findex.html', '/login*',
  ])('does not take GET %s for the login page', async (url) => {
    await open();
    const answer = await ask('GET', url);
    expect(answer.status).toBe(401);
    expect(answer.body).toBe('{"error":"login_required"}');
  });

  // spec RemoteGate: the full form of the address is not one of the open ones
  it('does not open a route through an absolute address or a second request on the same connection', async () => {
    await open();
    const absolute = await raw(`GET https://127.0.0.1:${port}/login HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n`);
    expect(absolute.text).toMatch(/^HTTP\/1\.1 40[13] /);
    const pipelined = await raw('GET /login HTTP/1.1\r\nHost: a\r\n\r\nGET /api/probe HTTP/1.1\r\nHost: a\r\nConnection: close\r\n\r\n');
    expect(pipelined.text).toMatch(/^HTTP\/1\.1 200 [\s\S]*HTTP\/1\.1 401 /);
    expect(pipelined.text).not.toContain(SECRET);
    expect(handled).toEqual([]);
  });

  // plan-remote_access/REQ-27
  it.each(['HEAD /login', 'HEAD /', 'POST /login', 'PUT /api/login', 'DELETE /api/login', 'OPTIONS /api/login', 'OPTIONS *', 'PATCH /login.css', 'PROPFIND /', 'PURGE /login'])(
    'refuses %s',
    async (line) => {
      const [method, url] = line.split(' ') as [string, string];
      await open();
      expect((await ask(method, url, { headers: HTML })).status).toBe(401);
    },
  );

  // plan-remote_access/REQ-27: no other header opens a route
  it('refuses a request that changes its method or address with a header, or names the login in other ways', async () => {
    await open();
    const token = tokenOf(await enter());
    for (const headers of [
      { 'x-http-method-override': 'GET', 'x-original-url': '/login', 'x-rewrite-url': '/login' },
      { authorization: `Bearer ${token}` },
      { authorization: `Basic ${Buffer.from(`anna:${PASSWORD}`).toString('base64')}` },
      { cookie: `vexel-login=${token}` },
      { cookie: `${LOGIN_COOKIE.toLowerCase()}=${token}` },
      { cookie: `${LOGIN_COOKIE}=` },
      { cookie: `${LOGIN_COOKIE}=${token}x` },
      { cookie: `${LOGIN_COOKIE}="${token}"` },
      { cookie: `${LOGIN_COOKIE}=%00` },
      { cookie: `${cookie(token)}; ${LOGIN_COOKIE}=other` },
      { cookie: `${LOGIN_COOKIE}=other; ${cookie(token)}` },
      { referer: `https://127.0.0.1:${port}/login` },
    ] as Record<string, string>[])
      expect((await ask('GET', '/api/probe', { headers })).status, JSON.stringify(headers).replaceAll(token, '<token>')).toBe(401);
    expect((await ask('GET', `/api/probe?${cookie(token)}&token=${token}`)).status).toBe(401);
    expect(handled).toEqual([]);
    expect((await ask('GET', '/api/probe', { headers: { cookie: `theme=dark; ${cookie(token)}` } })).status).toBe(200);
  });

  // decision "Remote gate": the check runs before the body is read
  it('refuses a request before its body arrives', async () => {
    await open();
    const { text } = await raw(
      `POST /api/probe HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: https://127.0.0.1:${port}\r\nContent-Type: application/json\r\nContent-Length: 1000000\r\n\r\n{`,
      5000,
    );
    expect(text).toMatch(/^HTTP\/1\.1 401 /);
    expect((await ask('POST', '/api/probe', { body: '{"broken' })).status).toBe(401);
  });
});

describe('after the login', { timeout: 60_000 }, () => {
  // plan-remote_access/REQ-26
  it('opens the page, its files, the routes and the live streams', async () => {
    await open();
    const answer = await enter();
    expect([answer.status, answer.body]).toEqual([204, '']);
    const token = tokenOf(answer);
    expect(await ask('GET', '/', { token, headers: HTML })).toMatchObject({ status: 200, body: `<title>${SECRET}</title>` });
    expect(await ask('GET', '/assets/index.js', { token })).toMatchObject({ status: 200, body: `// ${SECRET}` });
    expect(await ask('GET', '/api/probe', { token })).toMatchObject({ status: 200 });
    expect((await ask('POST', '/api/probe', { token })).status).toBe(200);
    expect((await ask('GET', '/unknown', { token })).status).toBe(404);
    const socket = await openSocket('/api/probe/socket', { cookie: cookie(token) });
    const echo = new Promise((resolve) => socket.on('message', (data) => String(data) === 'hello' && resolve('hello')));
    socket.send('hello');
    expect(await echo).toBe('hello');
  });

  // decision "Login token": the attributes of the cookie
  it('gives the token only in a protected cookie', async () => {
    await open();
    const answer = await enter();
    const token = tokenOf(answer);
    expect(token).toMatch(/^[\w-]{43}$/);
    const cookies = answer.headers['set-cookie']!;
    expect(cookies).toHaveLength(1);
    const [pair, ...attributes] = cookies[0]!.split(/;\s*/);
    expect(pair).toBe(cookie(token));
    expect(attributes.map((attribute) => attribute.toLowerCase()).sort()).toEqual(['httponly', 'max-age=86400', 'path=/', 'samesite=strict', 'secure']);
    expect(JSON.stringify({ ...answer.headers, 'set-cookie': '' })).not.toContain(token);
    expect(tokenOf(await enter({ token })), 'a new login never takes the token of the client').not.toBe(token);
    expect(tokenOf(await enter({ token: 'A'.repeat(43) }))).not.toBe('A'.repeat(43));
  });

  // plan-remote_access/REQ-12: also after login
  it.each([
    ['GET', '/api/remote-access/settings'],
    ['PUT', '/api/remote-access/settings'],
    ['GET', '/api/remote-access/certificate'],
    ['POST', '/api/remote-access/certificate'],
    ['POST', '/api/sessions/x/hook-events'],
    ['GET', '/api/health'],
  ])('has no %s %s', async (method, url) => {
    await open();
    const token = tokenOf(await enter());
    const body = method === 'GET' ? undefined : { enabled: false, hook_event_name: 'Stop' };
    expect((await ask(method, url, { token, headers: LOCAL_CLAIMS_WITHOUT_HOST, body })).status).toBe(404);
    expect((await ask(method, url, { token, headers: LOCAL_CLAIMS, body })).status, 'with a local Host').toBe(method === 'GET' ? 404 : 403);
  });

  // plan-remote_access/REQ-13, REQ-14
  it('tells the page that it is remote, whatever the request declares', async () => {
    await open();
    const token = tokenOf(await enter());
    for (const headers of [{}, LOCAL_CLAIMS, { ...LOCAL_CLAIMS, origin: 'http://localhost:4001' }]) {
      const answer = await ask('GET', '/api/access-kind?kind=local', { token, headers });
      expect([answer.status, JSON.parse(answer.body)]).toEqual([200, { kind: 'remote' }]);
    }
  });

  // plan-remote_access/REQ-26: decision "Application routes"
  it('several listeners share the services and take nothing from them when they register', async () => {
    const apps = [Fastify(), Fastify(), Fastify()];
    for (const app of apps) {
      await serve(app);
      await app.ready();
    }
    for (const app of apps) await app.close();
    expect(serviceCalls).toEqual([]);
  });
});

describe('the Origin check', { timeout: 60_000 }, () => {
  const wrong = () => [
    '',
    'null',
    `http://127.0.0.1:${port}`,
    'https://127.0.0.1',
    `https://127.0.0.1:${port + 1}`,
    `https://127.0.0.1:${port}/`,
    `https://127.0.0.1:${port}.evil.example`,
    `https://evil.example:${port}`,
    `https://localhost:${port}`,
    'http://localhost:4001',
    'http://127.0.0.1:4001',
    `https://127.0.0.1:${port}, https://evil.example`,
  ];

  // plan-remote_access/REQ-14: decision "Origin check", before the login check
  it('refuses a change and a WebSocket from another site with 403, with and without a login', async () => {
    await open();
    const token = tokenOf(await enter());
    for (const origin of wrong()) {
      for (const headers of [{ origin }, { origin, cookie: cookie(token) }] as Record<string, string>[]) {
        const answer = await ask('POST', '/api/probe', { headers });
        expect([answer.status, answer.body], `POST from "${origin}"`).toEqual([403, '{"error":"forbidden"}']);
        expect((await ask('OPTIONS', '/api/probe', { headers })).status, `OPTIONS from "${origin}"`).toBe(403);
        expect(await openRemoteSocket(port, '/api/probe/socket', headers), `WebSocket from "${origin}"`).toBe(403);
      }
    }
    expect((await ask('POST', '/api/logout', { headers: { origin: 'https://evil.example' }, token })).status).toBe(403);
    expect((await ask('GET', '/api/probe', { token })).status, 'the login stays').toBe(200);
    expect(handled).toEqual(['GET']);
  });

  // decision "Origin check": a WebSocket with no Origin header at all
  it('refuses a WebSocket with no Origin, and closes its connection', async () => {
    await open();
    const token = tokenOf(await enter());
    const upgrade = (extra: string) =>
      raw(`GET /api/probe/socket HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nCookie: ${cookie(token)}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n${extra}\r\n`);
    const refused = await upgrade('');
    expect(refused.text).toMatch(/^HTTP\/1\.1 403 /);
    expect(refused.text).not.toContain(SECRET);
    expect(refused.closed).toBe(true);
    expect(handled).toEqual([]);
    expect((await upgrade(`Origin: https://127.0.0.1:${port}\r\n`)).text).toMatch(/^HTTP\/1\.1 101 /);
  });

  // spec RemoteGate: a login from another site is refused before the attempt counts
  it('refuses a login with a wrong or missing Origin, and does not count it as an attempt', async () => {
    await open();
    for (const origin of wrong()) expect((await enter({ headers: { origin } })).status, origin).toBe(403);
    expect((await enter()).status).toBe(204);
  });

  // spec RemoteGate: an upgrade never matches an open address
  it.each(['/login', '/login.css', '/login.js', '/api/login'])('never opens a WebSocket on %s', async (url) => {
    await open();
    expect(await openRemoteSocket(port, url)).toBe(401);
  });
});

describe('any router port', { timeout: 120_000 }, () => {
  /** The status of a login, of a logged-in change and of a logged-in WebSocket upgrade, with exactly these raw header lines. */
  async function statuses(token: string, lines: string[], version = '1.1'): Promise<number[]> {
    const login = JSON.stringify({ username: 'anna', password: PASSWORD });
    const requests = [
      ['POST /api/login', ['Content-Type: application/json', `Content-Length: ${login.length}`], login],
      ['POST /api/probe', [`Cookie: ${cookie(token)}`, 'Content-Length: 0'], ''],
      ['GET /api/probe/socket', [`Cookie: ${cookie(token)}`, 'Upgrade: websocket', 'Connection: Upgrade', 'Sec-WebSocket-Version: 13', 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ=='], ''],
    ] as const;
    return Promise.all(requests.map(([line, extra, body]) => firstStatus([`${line} HTTP/${version}`, ...lines, ...extra, '', body].join('\r\n'))));
  }

  function firstStatus(bytes: string): Promise<number> {
    return new Promise((resolve, reject) => {
      const socket = tls.connect({ host: '127.0.0.1', port, rejectUnauthorized: false }, () => socket.write(bytes));
      sockets.push(socket);
      let text = '';
      socket.on('data', (chunk) => {
        text += chunk.toString('latin1');
        const status = /^HTTP\/1\.1 (\d{3}) /.exec(text)?.[1];
        if (status !== undefined) resolve(Number(status));
      });
      socket.on('error', reject);
      socket.once('close', () => reject(new Error(`closed after "${text}"`)));
    });
  }

  const from = (host: string, origin = `https://${host}`) => [`Host: ${host}`, `Origin: ${origin}`];
  const ACCEPTED = [204, 200, 101];
  const REFUSED = [403, 403, 403];

  // plan-remote_access/REQ-54
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    ['vexel.example.com', 'vexel.example.com'],
    ['2001:db8::1', '[2001:db8::1]'],
  ])('a login, a change and a WebSocket pass through every port of %s, and through the port 443 with no port', async (address, shown) => {
    publicAddress = address;
    await open();
    const token = logins.create();
    for (const suffix of ['', ':1', ':80', `:${port}`, ':50443', ':65535']) expect(await statuses(token, from(`${shown}${suffix}`)), `port "${suffix}"`).toEqual(ACCEPTED);
  });

  // plan-remote_access/REQ-54: the login cookie of a browser goes to every port of the address
  it('a login made through one router port works through another one', async () => {
    await open();
    const through = (host: string) => ({ host, origin: `https://${host}` });
    const token = tokenOf(await enter({ headers: through('127.0.0.1:50443') }));
    expect((await ask('POST', '/api/probe', { token, headers: through('127.0.0.1:50444') })).status).toBe(200);
    expect((await ask('POST', '/api/probe', { token, headers: through('127.0.0.1:50443') })).status).toBe(200);
  });

  // plan-remote_access/REQ-56
  it('refuses a page of another address or of another port of the same address', async () => {
    publicAddress = 'vexel.example.com';
    await open();
    const token = logins.create();
    const own = 'vexel.example.com:50443';
    for (const origin of [
      'https://vexel.example.com:50444',
      'https://vexel.example.com',
      'https://vexel.example.com:443',
      'https://evil.example:50443',
      'https://www.vexel.example.com:50443',
      'https://vexel.example.com.evil.example:50443',
      'http://vexel.example.com:50443',
      'wss://vexel.example.com:50443',
      'HTTPS://vexel.example.com:50443',
      'https://vexel.example.com:50443/',
      'https://user@vexel.example.com:50443',
      'https://vexel.example.com:50443, https://evil.example',
      'https://vexel.example.com:50443 https://evil.example',
      'vexel.example.com:50443',
      'https://',
      'null',
      '',
    ])
      expect(await statuses(token, from(own, origin)), `Origin "${origin}"`).toEqual(REFUSED);
    expect(await statuses(token, from('vexel.example.com', 'https://vexel.example.com:50443')), 'Host of the port 443').toEqual(REFUSED);
    expect(handled).toEqual([]);
  });

  // plan-remote_access/REQ-56: `Host` and `Origin` agree in every case, so only the rule on `Host` can refuse
  it.each([
    ['vexel.example.com', ['evil.example', 'evil.example:50443', 'localhost:4001', '127.0.0.1:50443', 'www.vexel.example.com', 'vexel.example.com.evil.example', 'evil-vexel.example.com', 'vexelxexample.com', 'vexel.example.com.', 'Vexel.Example.com']],
    ['vexel.example.com', ['', ':50443', 'vexel.example.com:', 'vexel.example.com:0', 'vexel.example.com:443', 'vexel.example.com:0443', 'vexel.example.com:050443', 'vexel.example.com:65536', 'vexel.example.com:99999', 'vexel.example.com:504430']],
    ['vexel.example.com', ['vexel.example.com:-1', 'vexel.example.com:+80', 'vexel.example.com:1e3', 'vexel.example.com:0x50', 'vexel.example.com:80a', 'vexel.example.com: 80', 'vexel.example.com:80:80', 'vexel.example.com:80/', 'vexel.example.com/x', 'user@vexel.example.com', 'vexel.example.com, evil.example']],
    ['2001:db8::1', ['2001:db8::1', '2001:db8::1:50443', '[2001:db8::1', '[2001:db8::1]50443', '[2001:db8::2]:50443', '[2001:db8:0:0:0:0:0:1]:50443', '[2001:db8::1]:443', '[2001:db8::1%25en0]:50443']],
    ['203.0.113.7', ['203.0.113.8:50443', '203.0.113.77:50443', '1203.0.113.7', '[203.0.113.7]:50443', '[::ffff:203.0.113.7]:50443', '203.0.113.7.evil.example:50443']],
  ])('refuses, for the public address %s, a Host that is another address or malformed: %j', async (address, hosts) => {
    publicAddress = address;
    await open();
    const token = logins.create();
    for (const host of hosts) expect(await statuses(token, from(host)), `Host "${host}"`).toEqual(REFUSED);
    expect(handled).toEqual([]);
  });

  // plan-remote_access/REQ-56: decision "Missing, repeated or malformed header"
  it('refuses a missing or repeated Host or Origin', async () => {
    await open();
    const token = logins.create();
    const [host, origin] = from('127.0.0.1:50443') as [string, string];
    const [otherHost, otherOrigin] = from('evil.example') as [string, string];
    for (const lines of [
      [host],
      [host, host, origin],
      [host, otherHost, origin],
      [otherHost, host, origin],
      [host, origin, 'hOST: evil.example'],
      [host, origin, origin],
      [host, origin, otherOrigin],
      [host, otherOrigin, origin],
    ])
      expect(await statuses(token, lines), JSON.stringify(lines)).toEqual(REFUSED);
    // Node may answer 400 before the gate runs.
    for (const lines of [[origin], []]) for (const status of await statuses(token, lines)) expect([400, 403]).toContain(status);
    expect((await statuses(token, [origin], '1.0')).slice(0, 2), 'HTTP/1.0 needs no Host for Node').toEqual([403, 403]);
    expect(handled).toEqual([]);
    expect(await statuses(token, [host, origin]), 'the same lines once').toEqual(ACCEPTED);
  });

  // spec RemoteGate: `Host` never makes a request logged in
  it('the right Host and Origin give nothing without a login', async () => {
    await open();
    const headers = { host: '127.0.0.1:50443', origin: 'https://127.0.0.1:50443' };
    expect((await ask('POST', '/api/probe', { headers })).status).toBe(401);
    expect((await ask('GET', '/api/probe', { headers })).status).toBe(401);
    expect(await openRemoteSocket(port, '/api/probe/socket', headers)).toBe(401);
    expect(handled).toEqual([]);
  });
});

describe('the login action', { timeout: 60_000 }, () => {
  // plan-remote_access/REQ-28
  it('gives the same answer for a wrong username, a wrong password and both', async () => {
    await open();
    const answers = [];
    for (const [username, password] of [['bruno', PASSWORD], ['anna', 'wrong password'], ['bruno', 'wrong password']]) {
      const { status, body, headers } = await logIn(port, username, password);
      answers.push({ status, body, headers: { ...headers, date: '' } });
    }
    expect(answers[0]).toMatchObject({ status: 401, body: '{"error":"wrong_credentials"}' });
    expect(answers[0]!.headers['set-cookie']).toBeUndefined();
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
  });

  // plan-remote_access/REQ-29
  it('blocks the address after 5 failed logins, also for the right values, and frees it after 15 minutes', async () => {
    await open();
    const check = vi.spyOn(credentials, 'check');
    for (let index = 0; index < 5; index += 1) expect((await miss()).status).toBe(401);
    for (const answer of [await enter(), await miss()]) {
      expect([answer.status, answer.body]).toEqual([429, '{"error":"too_many_attempts"}']);
      expect(answer.headers['set-cookie']).toBeUndefined();
    }
    expect(check, 'no password check for a blocked address').toHaveBeenCalledTimes(5);
    time += 14 * MINUTE;
    expect((await enter()).status).toBe(429);
    time += MINUTE + 1000;
    expect((await enter()).status, 'the tries during the block do not extend it').toBe(204);
  });

  // plan-remote_access/REQ-29: parallel attempts cannot pass the limit
  it('checks at most 5 of 30 parallel failed logins', async () => {
    await open();
    const check = vi.spyOn(credentials, 'check');
    const answers = await Promise.all(Array.from({ length: 30 }, () => miss()));
    expect(answers.filter(({ status }) => status === 401)).toHaveLength(5);
    expect(answers.filter(({ status }) => status === 429)).toHaveLength(25);
    expect(check).toHaveBeenCalledTimes(5);
  });

  // plan-remote_access/REQ-29, REQ-14: only the peer address counts
  it('cannot be passed with another address in a header', async () => {
    await open();
    for (let index = 0; index < 5; index += 1) await miss({ headers: { 'x-forwarded-for': `203.0.113.${index}`, forwarded: `for=203.0.113.${index}`, 'x-real-ip': `203.0.113.${index}` } });
    expect((await enter({ headers: { 'x-forwarded-for': '198.51.100.1' } })).status).toBe(429);
    expect(block.isBlocked('127.0.0.1')).toBe(true);
    expect(block.isBlocked('203.0.113.0')).toBe(false);
  });

  // plan-remote_access/REQ-29: a success clears the count
  it('clears the count after a successful login', async () => {
    await open();
    for (let round = 0; round < 3; round += 1) {
      for (let index = 0; index < 4; index += 1) expect((await miss()).status).toBe(401);
      expect((await enter()).status).toBe(204);
    }
  });

  // plan-remote_access/REQ-29: a new listener keeps the counts and the logins
  it('keeps the block and the logins when the listener opens again', async () => {
    const first = await open();
    const token = tokenOf(await enter());
    for (let index = 0; index < 5; index += 1) await miss();
    await first.close();
    await open();
    expect((await enter()).status).toBe(429);
    expect((await ask('GET', '/api/probe', { token })).status).toBe(200);
  });

  // spec LoginRoute: 400, 413 and 415 are not attempts
  it('refuses a body that is not a login, and does not count it', async () => {
    await open();
    const invalid = [
      '{"broken',
      '',
      '[]',
      'null',
      '"anna"',
      {},
      { username: 'anna' },
      { password: PASSWORD },
      { username: ['anna'], password: PASSWORD },
      { username: 'anna', password: { toString: PASSWORD } },
      { username: null, password: null },
      { username: 1, password: 2 },
      '{"__proto__":{"username":"anna"},"password":"x"}',
    ];
    for (const body of invalid) {
      const answer = await ask('POST', '/api/login', { body });
      expect([answer.status, answer.body], JSON.stringify(body)).toEqual([400, '{"error":"invalid_body"}']);
    }
    const large = await logIn(port, 'anna', 'x'.repeat(4200));
    expect([large.status, large.body]).toEqual([413, '{"error":"invalid_body"}']);
    const form = await ask('POST', '/api/login', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `username=anna&password=${encodeURIComponent(PASSWORD)}` });
    expect([form.status, form.body]).toEqual([415, '{"error":"invalid_body"}']);
    expect((await enter()).status).toBe(204);
  });

  // spec LoginRoute: a full queue refuses at once and is not an attempt
  it('answers 429 at once when 11 checks run or wait, and does not count the refused attempt', async () => {
    saved = { username: 'anna', password: await hashPassword(PASSWORD) };
    const app = Fastify();
    await serve(app);
    const attempt = (remoteAddress: string, password: string) =>
      app.inject({ method: 'POST', url: '/api/login', remoteAddress, headers: { host: `127.0.0.1:${port}`, origin: `https://127.0.0.1:${port}` }, payload: { username: 'anna', password } });
    const waiting = Array.from({ length: 11 }, (_, index) => attempt(`203.0.113.${index}`, 'wrong password').then((answer) => answer.statusCode));
    await vi.waitFor(() => expect(credentials.full).toBe(true), { interval: 1 });
    for (let index = 0; index < 6; index += 1) expect((await attempt('198.51.100.1', PASSWORD)).statusCode).toBe(429);
    expect(await Promise.all(waiting)).toEqual(Array(11).fill(401));
    expect((await attempt('198.51.100.1', PASSWORD)).statusCode).toBe(204);
    await app.close();
  });

  // plan-remote_access/REQ-29: the /64 network and the IPv4 form, through the route
  it('blocks the whole /64 network, and an IPv4 address in its IPv6 form', async () => {
    const app = Fastify();
    await serve(app);
    const attempt = async (remoteAddress: string, password: string) =>
      (await app.inject({ method: 'POST', url: '/api/login', remoteAddress, headers: { host: `127.0.0.1:${port}`, origin: `https://127.0.0.1:${port}` }, payload: { username: 'anna', password } })).statusCode;
    for (let index = 1; index <= 5; index += 1) {
      await attempt(`2001:db8:1:2::${index}`, 'wrong password');
      await attempt('::ffff:203.0.113.7', 'wrong password');
    }
    expect(await attempt('2001:db8:1:2:9::9', PASSWORD)).toBe(429);
    expect(await attempt('203.0.113.7', PASSWORD)).toBe(429);
    expect(await attempt('2001:db8:1:3::1', PASSWORD)).toBe(204);
    expect(await attempt('::ffff:203.0.113.8', PASSWORD)).toBe(204);
    await app.close();
  });

  // spec LoginRoute: 500 with no detail
  it('says only that the login failed when the check cannot run', async () => {
    saved = { username: 'anna', password: { ...cheapHash(PASSWORD), N: 3 } };
    await open();
    const answer = await enter();
    expect([answer.status, answer.body]).toEqual([500, '{"error":"login_failed"}']);
    expect(answer.headers['set-cookie']).toBeUndefined();
  });

  // plan-remote_access/REQ-17
  it('writes nothing of a login to the output', async () => {
    const writes = [vi.spyOn(process.stdout, 'write'), vi.spyOn(process.stderr, 'write')];
    try {
      await open();
      await miss();
      const token = tokenOf(await enter());
      await ask('POST', '/api/login', { body: `{"password":"${PASSWORD}"` });
      await ask('POST', '/api/logout', { token });
      await delay(50);
      const output = JSON.stringify(writes.flatMap((write) => write.mock.calls.map((call) => String(call[0]))));
      for (const secret of [PASSWORD, 'wrong password', token]) expect(output).not.toContain(secret);
    } finally {
      for (const write of writes) write.mockRestore();
    }
  });
});

describe('the end of a login', { timeout: 60_000 }, () => {
  // plan-remote_access/REQ-32
  it('logout ends the login on the backend, removes the cookie and closes its live streams, not those of another login', async () => {
    await open();
    const [mine, other] = [tokenOf(await enter()), tokenOf(await enter())];
    const myStream = await openSocket('/api/probe/socket', { cookie: cookie(mine) });
    const otherStream = await openSocket('/api/probe/socket', { cookie: cookie(other) });
    const ended = closed(myStream);
    const answer = await ask('POST', '/api/logout', { token: mine });
    expect([answer.status, answer.body, answer.headers.connection]).toEqual([204, '', 'close']);
    const removal = answer.headers['set-cookie']!.join();
    expect(removal).toMatch(/^__Host-vexel-login=;/);
    for (const attribute of ['Max-Age=0', 'Path=/', 'Secure']) expect(removal).toContain(attribute);
    await ended;
    expect((await ask('GET', '/api/probe', { token: mine })).status).toBe(401);
    expect(await openRemoteSocket(port, '/api/probe/socket', { cookie: cookie(mine) })).toBe(401);
    expect(otherStream.readyState).toBe(otherStream.OPEN);
    expect((await ask('GET', '/api/probe', { token: other })).status).toBe(200);
  });

  // plan-remote_access/REQ-32: only a logged-in client logs out, and never with a GET
  it('logout needs a login, and a GET does not log out', async () => {
    await open();
    const token = tokenOf(await enter());
    expect((await ask('POST', '/api/logout')).status).toBe(401);
    expect((await ask('GET', '/api/logout', { token })).status).toBe(404);
    expect((await ask('GET', '/api/probe', { token })).status).toBe(200);
  });

  // plan-remote_access/REQ-31
  it('after 24 hours the access ends, with the WebSockets and the answers that still run', async () => {
    await open();
    const token = tokenOf(await enter());
    const socket = await openSocket('/api/probe/socket', { cookie: cookie(token) });
    const stream = raw(`GET /api/probe/stream HTTP/1.1\r\nHost: a\r\nCookie: ${cookie(token)}\r\n\r\n`, 20_000);
    time += LOGIN_MS - 1000;
    expect((await ask('GET', '/api/probe', { token })).status).toBe(200);
    await delay(1500);
    expect(socket.readyState).toBe(socket.OPEN);
    const start = performance.now();
    time += 1000;
    expect((await ask('GET', '/api/probe', { token })).status).toBe(401);
    await closed(socket);
    expect(await stream).toMatchObject({ closed: true, text: expect.stringContaining('first') as string });
    expect(performance.now() - start).toBeLessThan(10_000);
  });

  // plan-remote_access/REQ-38, REQ-39
  it('endAll() closes the WebSockets and the answers that still run of every client, and each one needs a new login', async () => {
    await open();
    const tokens = [tokenOf(await enter()), tokenOf(await enter())];
    const webSockets = await Promise.all(tokens.map((token) => openSocket('/api/probe/socket', { cookie: cookie(token) })));
    const ended = webSockets.map(closed);
    const streams = [];
    for (const token of tokens) {
      const socket = tls.connect({ host: '127.0.0.1', port, rejectUnauthorized: false });
      sockets.push(socket);
      socket.on('error', () => undefined);
      ended.push(closed(socket));
      streams.push(new Promise((resolve) => socket.once('data', resolve)));
      socket.write(`GET /api/probe/stream HTTP/1.1\r\nHost: a\r\nCookie: ${cookie(token)}\r\n\r\n`);
    }
    await Promise.all(streams);
    logins.endAll();
    await Promise.all(ended);
    for (const token of tokens) {
      expect((await ask('GET', '/api/probe', { token })).status).toBe(401);
      expect(await openRemoteSocket(port, '/api/probe/socket', { cookie: cookie(token) })).toBe(401);
    }
    expect((await ask('GET', '/api/probe', { token: tokenOf(await enter()) })).status).toBe(200);
  });

  // decision "Login in progress"
  it('refuses a login whose password check ends after endAll(), with the answer of a wrong password', async () => {
    await open();
    const check = credentials.check.bind(credentials);
    let release: () => void = () => undefined;
    const blocked = new Promise<void>((resolve) => (release = resolve));
    const checking = vi.spyOn(credentials, 'check').mockImplementation(async (...values) => {
      const right = await check(...values);
      await blocked;
      return right;
    });
    const waiting = enter();
    await vi.waitFor(() => expect(checking).toHaveBeenCalled());
    logins.endAll();
    release();
    const answer = await waiting;
    expect([answer.status, answer.body]).toEqual([401, '{"error":"wrong_credentials"}']);
    expect(answer.headers['set-cookie']).toBeUndefined();
    expect((await enter()).status).toBe(204);
  });

  // spec RemoteGate: a normal connection is bound only until its answer ends
  it('keeps no connection of a finished request or a closed WebSocket', async () => {
    await open();
    const token = tokenOf(await enter());
    for (let index = 0; index < 10; index += 1) {
      await ask('GET', '/api/probe', { token });
      await ask('GET', '/', { token });
      const socket = await openSocket('/api/probe/socket', { cookie: cookie(token) });
      const end = closed(socket);
      socket.close();
      await end;
    }
    await vi.waitFor(() => expect(logins.find(token)!.connections.size).toBe(0));
  });
});

describe('the answers', { timeout: 60_000 }, () => {
  // decision "Response headers"
  it('forbid framing and are not cached, for every status; only a served file of /assets/ can be cached', async () => {
    await open();
    const token = tokenOf(await enter());
    const answers = {
      'login page': await ask('GET', '/login'),
      'login style': await ask('GET', '/login.css'),
      'page load, 302': await ask('GET', '/', { headers: HTML }),
      '401': await ask('GET', '/api/probe'),
      '403': await ask('POST', '/api/probe', { headers: { origin: 'null' } }),
      '403, malformed': await ask('GET', '/%zz', { token }),
      '403, long part': await ask('POST', `/api/sessions/${'a'.repeat(5000)}/stop`, { token }),
      '401, long part': await ask('GET', `/api/sessions/${'a'.repeat(5000)}/stop`),
      '302, long part': await ask('GET', `/api/sessions/${'a'.repeat(5000)}/stop`, { headers: HTML }),
      '404, long part': await ask('GET', `/api/sessions/${'a'.repeat(200)}/stop`, { token }),
      'very long part': await ask('GET', `/api/sessions/${'a'.repeat(5000)}/stop`, { token }),
      '400': await ask('POST', '/api/login', { body: '{' }),
      '204, login': await enter(),
      '404': await ask('GET', '/unknown', { token }),
      '404, asset': await ask('GET', '/assets/none.js', { token }),
      api: await ask('GET', '/api/probe', { token }),
      page: await ask('GET', '/', { token }),
      asset: await ask('GET', '/assets/index.js', { token }),
    };
    for (const [name, { headers }] of Object.entries(answers)) {
      expect(headers['x-frame-options'], name).toBe('DENY');
      expect(headers['content-security-policy'], name).toContain("frame-ancestors 'none'");
      expect(headers['x-content-type-options'], name).toBe('nosniff');
      if (name === 'asset') expect(headers['cache-control'], name).not.toContain('no-store');
      else expect(headers['cache-control'], name).toBe('no-store');
      expect(headers['access-control-allow-origin'], name).toBeUndefined();
      expect(headers.server ?? headers['x-powered-by'], name).toBeUndefined();
    }
    expect(answers['403, malformed']).toMatchObject({ status: 403, body: '{"error":"forbidden"}' });
    expect(answers['403, long part']).toMatchObject({ status: 403, body: '{"error":"forbidden"}' });
    expect(answers['401, long part']).toMatchObject({ status: 401, body: '{"error":"login_required"}' });
    expect(answers['302, long part']).toMatchObject({ status: 302, headers: { location: '/login' } });
    expect(answers['404, long part'].status).toBe(404);
    expect([403, 404]).toContain(answers['very long part'].status);
    expect(answers['very long part'].body).not.toContain(SECRET);
    expect(answers['404, asset'].status).toBe(404);
  });

  // plan-remote_access/REQ-27: decision "Login page"; plan-android_install/REQ-1: it declares the manifest
  it('the login page gives its own files only, and shows no version, folder or other site', async () => {
    await open();
    const page = await ask('GET', '/login', { headers: HTML });
    expect([page.status, page.headers['content-type']]).toEqual([200, expect.stringContaining('text/html')]);
    const files = [page, await ask('GET', '/login.css'), await ask('GET', '/login.js')];
    const { version } = JSON.parse(await readFile(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };
    for (const { status, body } of files) {
      expect(status).toBe(200);
      for (const text of [version, process.cwd(), dataDir, 'anna', SECRET]) expect(body).not.toContain(text);
      expect(body).not.toMatch(/https?:\/\/|url\(|@import/);
    }
    const linked = [...page.body.matchAll(/(?:src|href|action)="([^"]*)"/g)].map((match) => match[1]!);
    expect(linked.sort()).toEqual(['/api/login', '/login.css', '/login.js', '/manifest.webmanifest']);
    expect(page.body).toMatch(/<link rel="manifest" href="\/manifest\.webmanifest"/);
  });

  // plan-android_install decision "Login page policy"
  it('the login page loads only its own script, style, manifest, images and requests', async () => {
    await open();
    const policy = String((await ask('GET', '/login')).headers['content-security-policy']);
    const directives = Object.fromEntries(policy.split(';').map((part) => part.trim().split(/ (.*)/).slice(0, 2)) as [string, string][]);
    const sources = Object.fromEntries(Object.entries(directives).filter(([name]) => name.endsWith('-src')));
    expect(sources).toEqual({
      'default-src': "'none'",
      'script-src': "'self'",
      'style-src': "'self'",
      'connect-src': "'self'",
      'manifest-src': "'self'",
      'img-src': "'self'",
    });
  });
});

describe('InstallInformation', { timeout: 120_000 }, () => {
  // plan-android_install/REQ-2, REQ-3, REQ-4, REQ-18: decisions "Manifest", "Names", "Start address", "Colours"
  it('gives the manifest with no login', async () => {
    await open();
    const answer = await ask('GET', '/manifest.webmanifest');
    expect([answer.status, answer.headers['content-type']]).toEqual([200, expect.stringMatching(/^application\/manifest\+json/)]);
    const manifest = JSON.parse(answer.body) as { start_url: string; scope: string; icons: { src: string; sizes: string; type: string; purpose: string }[] };
    expect(manifest).toMatchObject({
      name: 'Vexel for Claude',
      short_name: 'Vexel',
      display: 'standalone',
      background_color: '#12151e',
      theme_color: '#12151e',
    });
    const icons = manifest.icons.map(({ src, ...icon }) => ({ ...icon, path: new URL(src, 'https://a.example:9443/manifest.webmanifest').pathname }));
    expect(icons).toEqual([
      { path: '/app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { path: '/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { path: '/app-icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ]);
    const base = 'https://a.example:9443/manifest.webmanifest';
    expect([new URL(manifest.start_url, base).href, new URL(manifest.scope, base).href]).toEqual(['https://a.example:9443/', 'https://a.example:9443/']);
    for (const address of [manifest.start_url, manifest.scope, ...manifest.icons.map(({ src }) => src)]) expect(address, 'relative').not.toMatch(/^[a-z]+:|^\//i);
  });

  // plan-android_install/REQ-2: decision "Icons"
  it.each([
    ['/app-icon-192.png', 192],
    ['/app-icon-512.png', 512],
    ['/app-icon-maskable-512.png', 512],
  ])('gives %s with no login, as a square PNG of %d px', async (url, side) => {
    await open();
    const response = await ask('GET', url);
    expect([response.status, response.headers['content-type']]).toEqual([200, 'image/png']);
    const png = await readFile(new URL(`./app-icons${url}`, import.meta.url));
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([side, side]);
    expect(Number(response.headers['content-length'])).toBe(png.length);
  });

  // plan-android_install/REQ-6: only the exact method and address are open
  it.each(PUBLIC_FILES)('opens nothing next to %s', async (url) => {
    await open();
    const near = [`${url}?`, `${url}?x=1`, `${url}/`, `/${url}`, url.toUpperCase(), url.replace(/[a-z]/, (letter) => `%${letter.charCodeAt(0).toString(16)}`), `/.${url}`, `${url}/../index.html`, `${url};x`, `/app-icons${url}`];
    for (const address of near) {
      const answer = await ask('GET', address);
      expect([answer.status, answer.body], address).toEqual([401, '{"error":"login_required"}']);
    }
    for (const method of ['HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS']) expect((await ask(method, url)).status, method).toBe(401);
    expect(handled).toEqual([]);
  });

  // plan-android_install/REQ-7
  it('gives the same answer with and without a login, with no version, session, folder or cookie', async () => {
    await open();
    const token = tokenOf(await enter());
    const { version } = JSON.parse(await readFile(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };
    for (const url of PUBLIC_FILES) {
      const answer = await ask('GET', url);
      expect((await ask('GET', url, { token })).body, url).toBe(answer.body);
      const shown = answer.body + JSON.stringify(answer.headers);
      for (const text of [version, process.cwd(), dataDir, 'anna', SECRET]) expect(shown, url).not.toContain(text);
      expect(answer.headers['set-cookie'], url).toBeUndefined();
    }
    expect(serviceCalls).toEqual([]);
  });
});

describe('RemoteListener with an application', { timeout: 120_000 }, () => {
  // spec RemoteListener: a request that is not valid HTTP gets no answer
  it('closes the connection with no answer for invalid HTTP, and keeps serving', async () => {
    await open();
    for (const bytes of [
      'not http at all\r\n\r\n',
      `POST /api/login HTTP/1.1\r\nHost: a\r\nContent-Length: 5\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\nGET /api/probe HTTP/1.1\r\n\r\n`,
      'GET /login HTTP/1.1\r\nHost: a\r\nBad Header: x\r\n\r\n',
      `GET /login HTTP/1.1\r\nHost: a\r\nX: ${'a'.repeat(100_000)}\r\n\r\n`,
    ])
      expect(await raw(bytes, 5000), bytes.slice(0, 40)).toEqual({ text: '', closed: true });
    expect((await ask('GET', '/login')).status).toBe(200);
    expect(handled).toEqual([]);
  });

  // spec RemoteListener: a request that is not complete after 30 seconds
  it('closes a login request that never ends, after 30 seconds', async () => {
    await open();
    const start = performance.now();
    const { closed: ended } = await raw(
      `POST /api/login HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: https://127.0.0.1:${port}\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n{"username"`,
      80_000,
    );
    expect(ended).toBe(true);
    expect(performance.now() - start).toBeGreaterThan(25_000);
    expect((await enter()).status, 'not an attempt, and the queue is free').toBe(204);
  });

  // spec RemoteListener: when `serve` fails, the port does not open
  it('opens no port when the application cannot be registered', async () => {
    await expect(openRemoteListener({ port, credentials: tls127, serve: () => Promise.reject(new Error('broken')) })).rejects.toThrow('broken');
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });

  // plan-remote_access/REQ-15: nothing stays after the listener closes
  it('leaves no socket and no timer after it opened and closed several times with clients', async () => {
    const cycle = async () => {
      const listener = await open();
      const token = tokenOf(await enter());
      const socket = await openSocket('/api/probe/socket', { cookie: cookie(token) });
      const end = closed(socket);
      await listener.close();
      await end;
      expect(logins.find(token)!.connections.size).toBe(0);
      logins.end(logins.find(token)!);
    };
    const resources = async () => {
      await delay(300);
      return process.getActiveResourcesInfo().filter((name) => /TCP|TLS|Timeout|Immediate/.test(name)).length;
    };
    await cycle();
    const before = await resources();
    for (let round = 0; round < 6; round += 1) await cycle();
    expect(await resources()).toBeLessThanOrEqual(before + 1);
    expect(serviceCalls).toEqual([]);
  });

  // spec RemoteAccessControl: `serve` gets each new listener with the public address
  it('RemoteAccessControl serves each new listener with the public address, and is not active when that fails', async () => {
    const files = new PrivateFiles(path.join(dataDir, 'control'));
    const store = await RemoteAccessStore.load(files);
    const authority = new CertificateAuthority({ files });
    const addresses: string[] = [];
    let broken = false;
    const control = new RemoteAccessControl({
      store,
      authority,
      localPort: await freePort(),
      serve: async (app, address) => {
        addresses.push(address);
        if (broken) throw new Error('broken');
        await registerRemoteApplication(app, { publicAddress: address, logins, block, credentials, registerRoutes: applicationRoutes });
      },
    });
    try {
      await store.save({ enabled: true, port, username: 'anna', password: cheapHash(PASSWORD), publicAddress: 'vexel.example.com' });
      await control.apply();
      expect((await enter()).status, 'only the public address').toBe(403);
      expect((await enter({ headers: { host: `vexel.example.com:${port}`, origin: `https://vexel.example.com:${port}` } })).status).toBe(204);
      await store.save({ publicAddress: '2001:db8::1' });
      await control.apply();
      expect((await enter({ headers: { host: `[2001:db8::1]:${port}`, origin: `https://[2001:db8::1]:${port}` } })).status).toBe(204);
      expect(addresses).toEqual(['vexel.example.com', '2001:db8::1']);
      broken = true;
      await store.save({ publicAddress: '203.0.113.7' });
      await control.apply();
      expect(await control.status()).toMatchObject({ status: 'not_active' });
      expect(await connectState(port)).toBe('ECONNREFUSED');
    } finally {
      await control.stop();
    }
  });
});
