// Tests of plan-remote_access, batch remote-access-settings: RemoteAccessSettingsRoute spec, with a real store and listener on 127.0.0.1.
import { readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { Writable } from 'node:stream';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import { CertificateAuthority } from './certificate-authority.js';
import { PrivateFiles } from './private-files.js';
import { RemoteAccessControl } from './remote-access-control.js';
import { registerRemoteAccessSettingsRoutes } from './remote-access-settings-route.js';
import { RemoteAccessStore } from './remote-access-store.js';
import { PASSWORD, VALID, closeServer, connectState, freePort, httpsRequest, occupy } from './remote-test-support.js';

const URL_PATH = '/api/remote-access/settings';
const EMPTY = {
  enabled: false,
  port: null,
  username: '',
  passwordSet: false,
  publicAddress: '',
  missing: ['port', 'username', 'password', 'publicAddress'],
  status: 'off',
};

let dataDir: string;
let files: PrivateFiles;
let store: RemoteAccessStore;
let control: RemoteAccessControl;
let app: FastifyInstance;
let log: string;
let answers: string;
let port: number;
let localPort: number;

beforeEach(async () => {
  vi.stubEnv('AI_CLIENT_REMOTE_HOST', '127.0.0.1');
  dataDir = await tempDir('ai-client-remote-route-');
  files = new PrivateFiles(dataDir);
  store = await RemoteAccessStore.load(files);
  port = await freePort();
  localPort = await freePort();
  log = '';
  answers = '';
  const stream = new Writable({
    write(chunk, _encoding, done) {
      log += String(chunk);
      done();
    },
  });
  app = Fastify({ logger: { level: 'trace', stream } });
  control = new RemoteAccessControl({ store, authority: new CertificateAuthority({ files }), localPort });
  registerRemoteAccessSettingsRoutes(app, { store, control, localPort });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await control.stop();
  await app.close();
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

async function put(payload: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const answer = await app.inject({ method: 'PUT', url: URL_PATH, headers: { 'content-type': 'application/json' }, payload: typeof payload === 'string' ? payload : JSON.stringify(payload) });
  answers += answer.body;
  return { status: answer.statusCode, body: answer.json() };
}

async function view(): Promise<Record<string, unknown>> {
  const answer = await app.inject({ method: 'GET', url: URL_PATH });
  expect(answer.statusCode).toBe(200);
  answers += answer.body;
  return answer.json();
}

const values = (change: Partial<typeof VALID> = {}) => ({ ...VALID, port: String(port), ...change });
const savedView = () => ({ enabled: false, port, username: 'anna', passwordSet: true, publicAddress: 'vexel.example.com', missing: [], status: 'off' });

describe('RemoteAccessSettingsRoute', () => {
  // plan-remote_access/REQ-2, REQ-4
  it('gives the switch off and the four missing values at first', async () => {
    expect(await view()).toEqual(EMPTY);
  });

  // plan-remote_access/REQ-3, REQ-6
  it('saves the four values, tells that a password is set and leaves the switch off', async () => {
    expect(await put(values())).toEqual({ status: 200, body: savedView() });
    expect(await view()).toEqual(savedView());
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });

  // plan-remote_access/REQ-6
  it('keeps the saved password with an empty one, and replaces it with a new one', async () => {
    await put(values());
    const first = store.get().password;
    expect(await put(values({ username: 'bruno', password: '' }))).toEqual({ status: 200, body: { ...savedView(), username: 'bruno' } });
    expect(store.get().password).toEqual(first);
    await put(values({ password: 'another long password' }));
    expect(store.get().password).not.toEqual(first);
  });

  // plan-remote_access/REQ-4, REQ-5
  it('refuses a save with wrong values: one reason each, and nothing changes', async () => {
    const answer = await put(values({ password: 'eight888', publicAddress: '' }));
    expect(answer).toEqual({
      status: 422,
      body: { error: 'invalid_values', reasons: { password: 'The password must have at least 12 characters.', publicAddress: 'Enter the public address.' } },
    });
    expect(await view()).toEqual(EMPTY);
  });

  // plan-remote_access/REQ-4
  it('does not turn the switch on while a value is missing', async () => {
    const answer = await put({ enabled: true });
    expect(answer.status).toBe(422);
    expect(answer.body).toMatchObject({ error: 'invalid_values' });
    expect(Object.keys(answer.body.reasons as object).sort()).toEqual(['password', 'port', 'publicAddress', 'username']);
    expect(await view()).toEqual(EMPTY);
  });

  // plan-remote_access/REQ-4
  it('does not turn the switch on with a saved value that is not valid', async () => {
    await put(values());
    await store.save({ port: localPort });
    const answer = await put({ enabled: true });
    expect(answer).toEqual({
      status: 422,
      body: { error: 'invalid_values', reasons: { port: `Vexel already uses port ${localPort} on this PC. Choose another port.` } },
    });
    expect((await view()).enabled).toBe(false);
  });

  // plan-remote_access/REQ-7, REQ-8, REQ-15
  it('turns remote access on and off', async () => {
    await put(values());
    expect(await put({ enabled: true })).toEqual({
      status: 200,
      body: { ...savedView(), enabled: true, status: 'active', address: `https://vexel.example.com:${port}` },
    });
    expect((await httpsRequest(port)).status).toBe(403);
    expect(await put({ enabled: false })).toEqual({ status: 200, body: savedView() });
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });

  // decisions "Refused save" and "Restart of the listener"
  it('follows a save while the switch is on, and keeps the listener after a refused one', async () => {
    await put(values());
    await put({ enabled: true });
    expect((await put(values({ port: 'x' }))).status).toBe(422);
    expect((await httpsRequest(port)).status).toBe(403);
    const next = await freePort();
    expect((await put(values({ port: String(next), password: '' }))).body).toMatchObject({ enabled: true, port: next, status: 'active' });
    expect(await connectState(port)).toBe('ECONNREFUSED');
    expect((await httpsRequest(next)).status).toBe(403);
  });

  // plan-remote_access/REQ-9
  it('answers 200 with the reason when the listener cannot start, and the switch can be turned off', async () => {
    await put(values());
    const other = await occupy(port);
    try {
      expect(await put({ enabled: true })).toEqual({
        status: 200,
        body: { ...savedView(), enabled: true, status: 'not_active', reason: `Port ${port} is already in use.` },
      });
      expect(await put({ enabled: false })).toEqual({ status: 200, body: savedView() });
    } finally {
      await closeServer(other);
    }
  });

  it('can always turn the switch off, also with no value saved', async () => {
    expect(await put({ enabled: false })).toEqual({ status: 200, body: EMPTY });
  });

  it.each([
    ['no JSON', '{"broken'],
    ['null', 'null'],
    ['a list', '[]'],
    ['no field', '{}'],
    ['a field missing', JSON.stringify({ port: '1', username: 'a', password: 'b' })],
    ['a number as port', JSON.stringify({ ...VALID, port: 8443 })],
    ['a text as switch', JSON.stringify({ enabled: 'true' })],
  ])('refuses a body with %s with 400', async (_name, body) => {
    expect(await put(body)).toEqual({ status: 400, body: { error: 'invalid_body' } });
    expect(await view()).toEqual(EMPTY);
  });

  it('refuses a body over 16 KB with 413', async () => {
    expect(await put(values({ password: 'p'.repeat(17 * 1024) }))).toEqual({ status: 413, body: { error: 'invalid_body' } });
    expect(await view()).toEqual(EMPTY);
  });

  it('answers 500 and changes nothing when the file cannot be written', async () => {
    await put(values());
    const write = vi.spyOn(files, 'write').mockRejectedValue(new Error('disk full'));
    expect(await put(values({ username: 'bruno' }))).toEqual({ status: 500, body: { error: 'save_failed' } });
    expect(await put({ enabled: true })).toEqual({ status: 500, body: { error: 'save_failed' } });
    write.mockRestore();
    expect(await view()).toEqual(savedView());
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });

  // plan-remote_access/REQ-6, REQ-16, REQ-17
  it('puts the password, its hash and the keys in no answer, no log and no readable file', async () => {
    const short = 'Zq8!Zq8';
    await put(values());
    await put({ enabled: true });
    await put(values({ password: short }));
    await put(`{"password":"${PASSWORD}"`);
    await put({ password: PASSWORD });
    vi.spyOn(files, 'write').mockRejectedValueOnce(new Error('disk full'));
    await put(values());
    await view();
    const { password } = store.get();
    for (const secret of [PASSWORD, short, password!.hash, password!.salt, 'PRIVATE KEY', 'BEGIN CERTIFICATE']) {
      expect(answers).not.toContain(secret);
      expect(log).not.toContain(secret);
    }
    for (const name of await readdir(files.folder)) expect(await readFile(path.join(files.folder, name), 'utf8')).not.toContain(PASSWORD);
  });
});
