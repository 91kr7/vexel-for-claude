// Tests of plan-remote_access, batches remote-access-settings, certificate, public-port and disconnection: RemoteAccessSettingsRoute spec, with a real store and listener on 127.0.0.1.
import { X509Certificate, createPrivateKey } from 'node:crypto';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Writable } from 'node:stream';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import { CertificateAuthority } from './certificate-authority.js';
import { LoginRegister } from './login-register.js';
import { PrivateFiles } from './private-files.js';
import { RemoteAccessControl } from './remote-access-control.js';
import { registerRemoteAccessSettingsRoutes } from './remote-access-settings-route.js';
import { RemoteAccessStore } from './remote-access-store.js';
import { PASSWORD, VALID, closeServer, connectState, freePort, httpsRequest, occupy, trusting } from './remote-test-support.js';

const URL_PATH = '/api/remote-access/settings';
const CERTIFICATE_PATH = '/api/remote-access/certificate';
const DAY = 24 * 60 * 60 * 1000;
const EMPTY = {
  enabled: false,
  port: null,
  username: '',
  passwordSet: false,
  publicAddress: '',
  publicPort: null,
  missing: ['port', 'username', 'password', 'publicAddress'],
  status: 'off',
};

let time: number;
let dataDir: string;
let files: PrivateFiles;
let store: RemoteAccessStore;
let logins: LoginRegister;
let control: RemoteAccessControl;
let app: FastifyInstance;
let log: string;
let answers: string;
let port: number;
let localPort: number;

beforeEach(async () => {
  vi.stubEnv('AI_CLIENT_REMOTE_HOST', '127.0.0.1');
  dataDir = await tempDir('ai-client-remote-route-');
  time = Date.now();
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
  logins = new LoginRegister();
  control = new RemoteAccessControl({ store, authority: new CertificateAuthority({ files, now: () => time }), localPort, logins });
  registerRemoteAccessSettingsRoutes(app, { store, control, localPort });
});

afterEach(async () => {
  vi.restoreAllMocks();
  logins.endAll();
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
const savedView = () => ({ enabled: false, port, username: 'anna', passwordSet: true, publicAddress: 'vexel.example.com', publicPort: null, missing: [], status: 'off' });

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
    ['a number as public port', JSON.stringify({ ...VALID, publicPort: 50443 })],
    ['null as public port', JSON.stringify({ ...VALID, publicPort: null })],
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

describe('RemoteAccessSettingsRoute: the public port', () => {
  // plan-remote_access/REQ-46: decision "Routes"
  it('is saved, kept by a body without it, and cleared by an empty text', async () => {
    const withPort = { ...savedView(), publicPort: 50443 };
    expect(await put(values({ publicPort: ' 50443 ' }))).toEqual({ status: 200, body: withPort });
    expect(await view()).toEqual(withPort);
    expect(await put(values({ username: 'bruno' }))).toEqual({ status: 200, body: { ...withPort, username: 'bruno' } });
    expect(await put(values({ publicPort: '' }))).toEqual({ status: 200, body: savedView() });
    expect(await view()).toEqual(savedView());
  });

  // plan-remote_access/REQ-48
  it('is refused with its reason when it is wrong, and nothing changes; the port of the local listener is accepted', async () => {
    await put(values({ publicPort: '50443' }));
    expect(await put(values({ username: 'bruno', publicPort: '70000' }))).toEqual({
      status: 422,
      body: { error: 'invalid_values', reasons: { publicPort: 'The public port must be a whole number from 1 to 65535.' } },
    });
    expect(await view()).toEqual({ ...savedView(), publicPort: 50443 });
    expect((await put(values({ publicPort: String(localPort) }))).body).toEqual({ ...savedView(), publicPort: localPort });
  });

  // plan-remote_access/REQ-49, REQ-51
  it('is in the address, and a change of it applies at once while the switch is on', async () => {
    await put(values({ publicPort: '50443' }));
    const active = { ...savedView(), enabled: true, status: 'active' };
    expect(await put({ enabled: true })).toEqual({ status: 200, body: { ...active, publicPort: 50443, address: 'https://vexel.example.com:50443' } });
    expect((await put(values({ publicPort: '443', password: '' }))).body).toEqual({ ...active, publicPort: 443, address: 'https://vexel.example.com' });
    expect((await put(values({ publicPort: '', password: '' }))).body).toEqual({ ...active, address: `https://vexel.example.com:${port}` });
    expect((await httpsRequest(port)).status).toBe(403);
  });
});

describe('RemoteAccessSettingsRoute: the disconnection of the remote clients', () => {
  /** A login with one open connection. */
  function connect(onClose: () => void = () => undefined): { isOver: () => boolean; isOpen: () => boolean } {
    const token = logins.create();
    const connection = { destroy: vi.fn(onClose) };
    logins.hold(logins.find(token)!, connection);
    return {
      isOver: () => logins.find(token) === undefined && connection.destroy.mock.calls.length > 0,
      isOpen: () => logins.find(token) !== undefined && connection.destroy.mock.calls.length === 0,
    };
  }

  beforeEach(async () => {
    await put(values());
    await put({ enabled: true });
  });

  // plan-remote_access/REQ-38; decision "What counts as a change"
  it.each([
    ['a new username', { username: 'bruno', password: '' }],
    ['a username with another case', { username: 'Anna', password: '' }],
    ['a new password', { password: 'another long password' }],
    ['the same password typed again', { password: PASSWORD }],
    ['a new username and password', { username: 'bruno', password: 'another long password' }],
  ])('%s ends every login before the answer, and the listener stays active', async (_name, change) => {
    const clients = [connect(), connect()];
    expect(await put(values(change))).toMatchObject({ status: 200, body: { status: 'active' } });
    for (const client of clients) expect(client.isOver()).toBe(true);
    expect((await httpsRequest(port)).status).toBe(403);
  });

  // decision "What counts as a change"
  it('ends no login for the same username with an empty password, also with a new port, public port or public address', async () => {
    const client = connect();
    const next = String(await freePort());
    for (const change of [{}, { publicPort: '50443' }, { publicAddress: '203.0.113.7' }, { port: next }]) {
      expect((await put(values({ password: '', ...change }))).status, JSON.stringify(change)).toBe(200);
      expect(client.isOpen(), JSON.stringify(change)).toBe(true);
    }
  });

  // plan-remote_access/REQ-38: nothing changed, so nobody is disconnected
  it('ends no login when the save is refused or fails', async () => {
    const client = connect();
    expect((await put(values({ username: 'bruno', password: 'short' }))).status).toBe(422);
    expect((await put(values({ port: 'x', password: 'another long password' }))).status).toBe(422);
    vi.spyOn(files, 'write').mockRejectedValueOnce(new Error('disk full'));
    expect(await put(values({ username: 'bruno', password: 'another long password' }))).toEqual({ status: 500, body: { error: 'save_failed' } });
    expect(client.isOpen()).toBe(true);
  });

  // decision "Order"
  it('saves the new values before it ends the logins', async () => {
    const old = store.get().password;
    let seen: ReturnType<typeof store.get> | undefined;
    connect(() => (seen ??= store.get()));
    await put(values({ username: 'bruno', password: 'another long password' }));
    expect(seen?.username).toBe('bruno');
    expect(seen?.password).not.toEqual(old);
  });

  // plan-remote_access/REQ-39
  it('the switch off closes everything before it is saved, and the switch on again asks for a new login', async () => {
    const client = connect();
    const write = files.write.bind(files);
    const atWrite: unknown[] = [];
    vi.spyOn(files, 'write').mockImplementation(async (...args) => {
      atWrite.push(client.isOver(), await connectState(port));
      return write(...args);
    });
    expect(await put({ enabled: false })).toEqual({ status: 200, body: savedView() });
    expect(atWrite).toEqual([true, 'ECONNREFUSED']);
    expect(await put({ enabled: true })).toMatchObject({ status: 200, body: { status: 'active' } });
    expect(client.isOver()).toBe(true);
  });

  // plan-remote_access/REQ-39; spec RemoteAccessSettingsRoute: `save_failed` of the switch off
  it('stays closed when the switch off cannot be saved, until the switch on', async () => {
    const client = connect();
    const failed = {
      ...savedView(),
      enabled: true,
      status: 'not_active',
      reason: 'The switch could not be saved as off, so remote access starts again with Vexel. Turn it off again.',
    };
    vi.spyOn(files, 'write').mockRejectedValueOnce(new Error('disk full'));
    expect(await put({ enabled: false })).toEqual({ status: 500, body: { error: 'save_failed' } });
    expect(client.isOver()).toBe(true);
    expect(await connectState(port)).toBe('ECONNREFUSED');
    expect(await view()).toEqual(failed);

    expect(await put(values({ username: 'bruno', password: '' }))).toEqual({ status: 200, body: { ...failed, username: 'bruno' } });
    expect(await connectState(port)).toBe('ECONNREFUSED');

    expect((await put({ enabled: true })).body).toMatchObject({ enabled: true, status: 'active' });
    expect((await httpsRequest(port)).status).toBe(403);
  });

  // plan-remote_access/REQ-39
  it('a second switch off after a failed one is saved', async () => {
    vi.spyOn(files, 'write').mockRejectedValueOnce(new Error('disk full'));
    await put({ enabled: false });
    expect(await put({ enabled: false })).toEqual({ status: 200, body: savedView() });
    expect((await RemoteAccessStore.load(files)).get().enabled).toBe(false);
  });
});

describe('RemoteAccessSettingsRoute: the certificate', () => {
  const download = () => app.inject({ method: 'GET', url: CERTIFICATE_PATH });
  const authorityFile = () => path.join(files.folder, 'authority.pem');
  const tenYearsAgo = () => new Date().setUTCFullYear(new Date().getUTCFullYear() - 10);

  async function create(): Promise<{ status: number; body: Record<string, unknown> }> {
    const answer = await app.inject({ method: 'POST', url: CERTIFICATE_PATH });
    return { status: answer.statusCode, body: answer.json() };
  }

  /** Saves an authority that is ending, expired or unreadable now. */
  async function authorityThatIs(state: 'ending' | 'expired' | 'unreadable'): Promise<void> {
    time = tenYearsAgo() + (state === 'expired' ? -3 : 20) * DAY;
    await download();
    time = Date.now();
    if (state === 'unreadable') await writeFile(authorityFile(), 'broken');
  }

  // plan-remote_access/REQ-20, REQ-21
  it('gives the certificate as a download, with the switch off and no value saved, and no key', async () => {
    const answer = await download();
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-disposition']).toMatch(/^attachment; filename="?vexel-for-claude\.cer"?$/);
    expect(answer.headers['cache-control']).toContain('no-store');
    const file = answer.rawPayload;
    expect(new X509Certificate(file).raw.equals(file)).toBe(true);
    const pem = await readFile(authorityFile(), 'utf8');
    expect(new X509Certificate(file).fingerprint256).toBe(new X509Certificate(pem).fingerprint256);
    const secret = Buffer.from(createPrivateKey(pem).export({ format: 'jwk' }).d ?? '', 'base64url');
    expect(file.includes(secret)).toBe(false);
    expect(log).not.toContain('PRIVATE KEY');
    expect((await download()).rawPayload.equals(file)).toBe(true);
    expect(await view()).toEqual(EMPTY);
  });

  // plan-remote_access/REQ-24
  it('gives one file that is enough for a strict client, before and after a new public address', async () => {
    const file = (await download()).rawPayload;
    await put(values());
    await put({ enabled: true });
    expect((await httpsRequest(port, trusting(file, 'vexel.example.com'))).status).toBe(403);
    await put(values({ publicAddress: '203.0.113.7', password: '' }));
    expect((await httpsRequest(port, trusting(file, '203.0.113.7'))).status).toBe(403);
    expect((await download()).rawPayload.equals(file)).toBe(true);
  });

  // plan-remote_access/REQ-25
  it.each(['expired', 'unreadable'] as const)('answers 409 and tells the notice for an authority that is %s, and changes nothing', async (state) => {
    await authorityThatIs(state);
    const pem = await readFile(authorityFile(), 'utf8');
    const answer = await download();
    expect({ status: answer.statusCode, body: answer.json() }).toEqual({ status: 409, body: { error: 'certificate_unusable' } });
    expect(await view()).toEqual({ ...EMPTY, certificateNotice: state });
    expect(await readFile(authorityFile(), 'utf8')).toBe(pem);
  });

  it('answers 500 when the certificate cannot be created', async () => {
    const write = vi.spyOn(files, 'write').mockRejectedValue(new Error('disk full'));
    const answer = await download();
    expect({ status: answer.statusCode, body: answer.json() }).toEqual({ status: 500, body: { error: 'certificate_failed' } });
    write.mockRestore();
    await authorityThatIs('unreadable');
    vi.spyOn(files, 'write').mockRejectedValue(new Error('disk full'));
    expect(await create()).toEqual({ status: 500, body: { error: 'certificate_failed' } });
    expect((await view()).certificateNotice).toBe('unreadable');
  });

  // plan-remote_access/REQ-25: decision "End of the authority"
  it('creates no new certificate while there is no notice', async () => {
    const file = (await download()).rawPayload;
    expect(await create()).toEqual({ status: 200, body: EMPTY });
    expect((await download()).rawPayload.equals(file)).toBe(true);
  });

  // plan-remote_access/REQ-25
  it.each([
    ['ending', 'active'],
    ['expired', 'not_active'],
    ['unreadable', 'not_active'],
  ] as const)('creates a new certificate on request when the old one is %s, and the listener uses it', async (state, status) => {
    await authorityThatIs(state);
    await put(values());
    expect((await put({ enabled: true })).body).toMatchObject({ enabled: true, status, certificateNotice: state });
    expect(await create()).toEqual({
      status: 200,
      body: { ...savedView(), enabled: true, status: 'active', address: `https://vexel.example.com:${port}` },
    });
    expect((await httpsRequest(port, trusting((await download()).rawPayload, 'vexel.example.com'))).status).toBe(403);
  });
});
