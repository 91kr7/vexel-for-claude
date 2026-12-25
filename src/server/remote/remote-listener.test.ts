// Tests of plan-remote_access, batches remote-access-settings, certificate and remote-use: RemoteListener spec, from the outside on 127.0.0.1 only.
import { rm } from 'node:fs/promises';
import net from 'node:net';
import tls from 'node:tls';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import fastifyWebsocket from '@fastify/websocket';
import WebSocket from 'ws';
import { delay, tempDir } from '../test-support.js';
import { CertificateAuthority, type ServerCredentials } from './certificate-authority.js';
import { PrivateFiles } from './private-files.js';
import { type RemoteListener, openRemoteListener } from './remote-listener.js';
import { closeServer, connectState, freePort, httpsRequest, occupy, servedSerial } from './remote-test-support.js';

const FORBIDDEN = { error: 'forbidden' };

let dataDir: string;
let credentials: ServerCredentials;
let port: number;
const listeners: RemoteListener[] = [];
const sockets: net.Socket[] = [];

beforeAll(async () => {
  vi.stubEnv('AI_CLIENT_REMOTE_HOST', '127.0.0.1');
  dataDir = await tempDir('ai-client-remote-listener-');
  credentials = await new CertificateAuthority({ files: new PrivateFiles(dataDir) }).serverCredentials('127.0.0.1');
});

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.destroy();
  for (const listener of listeners.splice(0)) await listener.close();
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

async function open(): Promise<RemoteListener> {
  port = await freePort();
  const listener = await openRemoteListener({ port, credentials });
  listeners.push(listener);
  return listener;
}

function track<T extends net.Socket>(socket: T): T {
  socket.on('error', () => undefined);
  sockets.push(socket);
  return socket;
}

const closed = (socket: net.Socket) => new Promise<number>((resolve) => socket.once('close', () => resolve(performance.now())));

async function connectTcp(): Promise<net.Socket> {
  const socket = track(net.connect({ host: '127.0.0.1', port }));
  await new Promise<void>((resolve) => socket.once('connect', resolve));
  return socket.resume();
}

async function connectTls(options: tls.ConnectionOptions = {}): Promise<tls.TLSSocket> {
  const socket = tls.connect({ host: '127.0.0.1', port, rejectUnauthorized: false, ...options });
  await new Promise<void>((resolve, reject) => {
    socket.once('secureConnect', resolve);
    socket.once('error', reject);
  });
  return track(socket);
}

describe('RemoteListener', () => {
  it.each([
    ['GET', '/'],
    ['GET', '/index.html'],
    ['GET', '/assets/index.js'],
    ['GET', '/api/health'],
    ['GET', '/api/sessions'],
    ['GET', '/api/remote-access/settings'],
    ['PUT', '/api/remote-access/settings'],
    ['GET', '/api/remote-access/certificate'],
    ['POST', '/api/remote-access/certificate'],
    ['POST', '/api/sessions'],
    ['DELETE', '/api/sessions/1'],
    ['OPTIONS', '/api/health'],
    ['PROPFIND', '/'],
    ['GET', '/not/a/route'],
    ['GET', '/%zz'],
    ['GET', '/%'],
    ['GET', '//..//..'],
    ['GET', `/${'a'.repeat(5000)}`],
  ])('refuses %s %.40s with 403 and no data', async (method, path) => {
    await open();
    const answer = await httpsRequest(port, { method, path, headers: { 'content-type': 'application/json' } }, method === 'PUT' ? '{"enabled":false}' : undefined);
    expect(answer.status).toBe(403);
    expect(JSON.parse(answer.body)).toEqual(FORBIDDEN);
  });

  it('refuses a request that declares itself local', async () => {
    await open();
    const headers = { host: 'localhost', origin: 'http://127.0.0.1:4001', 'x-forwarded-for': '127.0.0.1', 'x-real-ip': '127.0.0.1', forwarded: 'for=127.0.0.1' };
    expect((await httpsRequest(port, { path: '/api/health', headers })).status).toBe(403);
  });

  it('refuses a malformed body as any other request', async () => {
    await open();
    const answer = await httpsRequest(port, { method: 'POST', path: '/api/sessions', headers: { 'content-type': 'application/json' } }, '{"broken');
    expect(answer).toEqual({ status: 403, body: JSON.stringify(FORBIDDEN) });
  });

  it.each(['/api/sessions/1/terminal', '/api/events', '/unknown'])('refuses a WebSocket upgrade on %s with 403', async (path) => {
    await open();
    const socket = new WebSocket(`wss://127.0.0.1:${port}${path}`, { rejectUnauthorized: false });
    const answer = await new Promise<{ status?: number; body: string }>((resolve, reject) => {
      socket.once('open', () => reject(new Error('the upgrade was accepted')));
      socket.once('error', reject);
      socket.once('unexpected-response', (_request, response) => {
        let body = '';
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () => resolve({ status: response.statusCode, body }));
      });
    });
    expect(answer.status).toBe(403);
    expect(JSON.parse(answer.body)).toEqual(FORBIDDEN);
  });

  // plan-remote_access/REQ-19
  it('gives no HTTP answer to plain HTTP', async () => {
    await open();
    const socket = await connectTcp();
    let answer = '';
    socket.on('data', (chunk) => (answer += chunk.toString('latin1')));
    const end = closed(socket);
    socket.write('GET /api/health HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n');
    await end;
    expect(answer).not.toContain('HTTP/');
    expect(answer).not.toContain('forbidden');
  });

  // plan-remote_access/REQ-19
  it('accepts TLS 1.2 and 1.3, and refuses TLS 1.1', async () => {
    await open();
    expect((await connectTls({ maxVersion: 'TLSv1.2' })).getProtocol()).toBe('TLSv1.2');
    expect((await connectTls()).getProtocol()).toBe('TLSv1.3');
    await expect(connectTls({ minVersion: 'TLSv1', maxVersion: 'TLSv1.1', ciphers: 'DEFAULT:@SECLEVEL=0' })).rejects.toMatchObject({
      code: 'ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION',
    });
  });

  it('closes a further connection when 200 are open, and accepts one again when one ends', async () => {
    await open();
    const held: net.Socket[] = [];
    while (held.length < 200) held.push(await connectTcp());
    const extra = await connectTcp();
    await closed(extra);
    expect(held.filter((socket) => socket.destroyed)).toHaveLength(0);
    for (const socket of held.splice(0, 5)) socket.destroy();
    await vi.waitFor(async () => expect((await httpsRequest(port)).status).toBe(403), { timeout: 5000 });
  });

  it('closes a connection with no TLS handshake, or with no complete headers, after 10 seconds', { timeout: 60_000 }, async () => {
    await open();
    const start = performance.now();
    const silent = await connectTcp();
    const slow = await connectTls();
    slow.write('GET / HTTP/1.1\r\nHost: a\r\n');
    slow.resume();
    const ends = await Promise.all([closed(silent), closed(slow)]);
    for (const end of ends) {
      expect(end - start).toBeGreaterThan(9000);
      expect(end - start).toBeLessThan(30_000);
    }
  });

  it('keeps answering after broken connections', async () => {
    await open();
    for (let round = 0; round < 5; round += 1) {
      (await connectTcp()).write(Buffer.from([0x16, 3, 1, 0, 1, 0]));
      (await connectTls()).destroy();
      (await connectTcp()).resetAndDestroy();
      (await connectTls()).write('not http at all\r\n\r\n');
    }
    expect((await httpsRequest(port)).status).toBe(403);
  });

  // plan-remote_access/REQ-25
  it('useCredentials() gives the new certificate to the next connections and keeps the open ones', async () => {
    const listener = await open();
    const held = await connectTls();
    const before = await servedSerial(port);
    listener.useCredentials(await new CertificateAuthority({ files: new PrivateFiles(dataDir) }).serverCredentials('203.0.113.7'));
    expect(await servedSerial(port)).not.toBe(before);
    expect((await connectTls()).getPeerCertificate().subjectaltname).toBe('IP Address:203.0.113.7');
    let answer = '';
    held.on('data', (chunk) => (answer += chunk));
    held.write('GET / HTTP/1.1\r\nHost: a\r\n\r\n');
    await vi.waitFor(() => expect(answer).toContain('403'), { timeout: 5000 });
  });

  // plan-remote_access/REQ-15
  it('close() ends every open connection at once and frees the port', async () => {
    const listener = await open();
    const connections = [await connectTcp(), await connectTls(), await connectTls()];
    connections[2]!.write('GET / HTTP/1.1\r\n');
    for (const socket of connections) socket.resume();
    const ends = Promise.all(connections.map(closed));
    const start = performance.now();
    await listener.close();
    await ends;
    expect(performance.now() - start).toBeLessThan(5000);
    expect(await connectState(port)).toBe('ECONNREFUSED');
    await closeServer(await occupy(port));
  });

  // plan-remote_access/REQ-9
  it('rejects with EADDRINUSE when another program uses the port', async () => {
    port = await freePort();
    const other = await occupy(port);
    try {
      await expect(openRemoteListener({ port, credentials })).rejects.toMatchObject({ code: 'EADDRINUSE' });
    } finally {
      await closeServer(other);
    }
  });

  it('writes nothing to the output for a request', async () => {
    const writes = [vi.spyOn(process.stdout, 'write'), vi.spyOn(process.stderr, 'write')];
    try {
      await open();
      await httpsRequest(port, { path: '/secret-path', headers: { authorization: 'Basic c2VjcmV0' } });
      await delay(50);
      expect(JSON.stringify(writes.flatMap((write) => write.mock.calls.map((call) => String(call[0]))))).not.toContain('secret-path');
    } finally {
      for (const write of writes) write.mockRestore();
    }
  });
});

describe('RemoteListener pings', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  // plan-remote_access/REQ-36: decision "Dead connections", backend side
  it('pings each WebSocket every 30 seconds, and closes only the one that did not answer the previous ping', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    port = await freePort();
    let answers = 0;
    listeners.push(
      await openRemoteListener({
        port,
        credentials,
        serve: async (app) => {
          await app.register(fastifyWebsocket);
          app.get('/live', { websocket: true }, (socket) => {
            socket.on('pong', () => (answers += 1));
          });
        },
      }),
    );
    const connect = async (autoPong: boolean) => {
      const socket = new WebSocket(`wss://127.0.0.1:${port}/live`, { rejectUnauthorized: false, autoPong });
      const client = { socket, pings: 0, closed: false };
      socket.on('ping', () => (client.pings += 1));
      socket.on('close', () => (client.closed = true));
      await new Promise((resolve, reject) => socket.once('open', resolve).once('error', reject));
      return client;
    };
    const live = await connect(true);
    const dead = await connect(false);
    try {
      vi.advanceTimersByTime(29_999);
      await delay(100);
      expect([live.pings, dead.pings]).toEqual([0, 0]);
      for (let round = 1; round <= 3; round += 1) {
        vi.advanceTimersByTime(round === 1 ? 1 : 30_000);
        await vi.waitFor(() => expect([live.pings, answers]).toEqual([round, round]), { timeout: 8000 });
        await vi.waitFor(() => expect([dead.pings, dead.closed]).toEqual([1, round > 1]), { timeout: 8000 });
        expect(live.closed).toBe(false);
      }
    } finally {
      live.socket.terminate();
      dead.socket.terminate();
    }
  });
});
