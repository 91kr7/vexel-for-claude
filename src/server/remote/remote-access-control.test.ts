// Tests of plan-remote_access, batches remote-access-settings, certificate, public-port, disconnection and remote-use: RemoteAccessControl spec, with real listeners on 127.0.0.1 only.
import { readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import { CertificateAuthority } from './certificate-authority.js';
import { LoginRegister } from './login-register.js';
import { hashPassword, type PasswordHash } from './password-hash.js';
import { PrivateFiles } from './private-files.js';
import { RemoteAccessControl } from './remote-access-control.js';
import { type RemoteAccessSettings, RemoteAccessStore } from './remote-access-store.js';
import { PASSWORD, closeServer, connectState, freePort, httpsRequest, occupy, servedSerial, trusting } from './remote-test-support.js';

let password: PasswordHash;
const DAY = 24 * 60 * 60 * 1000;

let time: number;
let files: PrivateFiles;
let dataDir: string;
let store: RemoteAccessStore;
let authority: CertificateAuthority;
let port: number;
let localPort: number;
let onFailure: ReturnType<typeof vi.fn<(reason: string, error?: unknown) => void>>;
let control: RemoteAccessControl;

beforeAll(async () => {
  vi.stubEnv('AI_CLIENT_REMOTE_HOST', '127.0.0.1');
  password = await hashPassword(PASSWORD);
});

afterAll(() => {
  vi.unstubAllEnvs();
});

beforeEach(async () => {
  dataDir = await tempDir('ai-client-remote-control-');
  time = Date.now();
  files = new PrivateFiles(dataDir);
  store = await RemoteAccessStore.load(files);
  authority = new CertificateAuthority({ files, now: () => time });
  port = await freePort();
  localPort = await freePort();
  onFailure = vi.fn();
  control = new RemoteAccessControl({ store, authority, localPort, onFailure });
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  await control.stop();
  await rm(dataDir, { recursive: true, force: true });
});

const saveOn = (change: Partial<RemoteAccessSettings> = {}) =>
  store.save({ enabled: true, port, username: 'anna', password, publicAddress: 'vexel.example.com', ...change });

/** An open TLS connection, and whether the server closed it. */
async function hold(at: number): Promise<{ closed: Promise<void>; isClosed: () => boolean; destroy: () => void }> {
  const socket = tls.connect({ host: '127.0.0.1', port: at, rejectUnauthorized: false });
  await new Promise<void>((resolve, reject) => {
    socket.once('secureConnect', resolve);
    socket.once('error', reject);
  });
  socket.on('error', () => undefined);
  socket.resume();
  return { closed: new Promise((resolve) => socket.once('close', () => resolve())), isClosed: () => socket.destroyed, destroy: () => socket.destroy() };
}

describe('RemoteAccessControl', () => {
  // plan-remote_access/REQ-7, REQ-15
  it('is off and opens no port while the switch is off', async () => {
    await saveOn({ enabled: false });
    await control.apply();
    expect(await control.status()).toEqual({ status: 'off' });
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });

  // plan-remote_access/REQ-7, REQ-8
  it.each([
    ['vexel.example.com', 'vexel.example.com'],
    ['203.0.113.7', '203.0.113.7'],
    ['2001:db8::1', '[2001:db8::1]'],
  ])('is active with the full address for %s', async (publicAddress, shown) => {
    await saveOn({ publicAddress });
    await control.apply();
    expect(await control.status()).toEqual({ status: 'active', address: `https://${shown}:${port}` });
    expect((await httpsRequest(port)).status).toBe(403);
    expect(onFailure).not.toHaveBeenCalled();
  });

  // plan-remote_access/REQ-8: the stand-in for `listen` moves port 443 to a free one
  it('leaves port 443 out of the address', async () => {
    const listen = net.Server.prototype.listen as (this: net.Server, ...args: unknown[]) => net.Server;
    vi.spyOn(net.Server.prototype, 'listen').mockImplementation(function (this: net.Server, ...args: unknown[]) {
      return listen.call(this, { ...(args[0] as net.ListenOptions), port }, ...args.slice(1));
    } as typeof net.Server.prototype.listen);
    await saveOn({ port: 443 });
    await control.apply();
    expect(await control.status()).toEqual({ status: 'active', address: 'https://vexel.example.com' });
  });

  // plan-remote_access/REQ-15
  it('closes the port and its connections when the switch goes off', async () => {
    await saveOn();
    await control.apply();
    const held = await hold(port);
    await store.save({ enabled: false });
    await control.apply();
    await held.closed;
    expect(await control.status()).toEqual({ status: 'off' });
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });

  // decision "Restart of the listener"
  it('restarts for a new port or public address, and keeps the connections when neither changes', async () => {
    await saveOn();
    await control.apply();
    const held = await hold(port);
    await store.save({ username: 'bruno' });
    await control.apply();
    expect((await httpsRequest(port)).status).toBe(403);
    expect(held.isClosed()).toBe(false);

    await store.save({ publicAddress: '203.0.113.7' });
    await control.apply();
    await held.closed;
    expect(await control.status()).toEqual({ status: 'active', address: `https://203.0.113.7:${port}` });

    const next = await freePort();
    await store.save({ port: next });
    await control.apply();
    expect(await connectState(port)).toBe('ECONNREFUSED');
    expect((await httpsRequest(next)).status).toBe(403);
  });

  // plan-remote_access/REQ-9
  it('says that the port is in use, keeps the switch on and tries again at the next apply', async () => {
    const other = await occupy(port);
    await saveOn();
    await control.apply();
    const reason = `Port ${port} is already in use.`;
    expect(await control.status()).toEqual({ status: 'not_active', reason });
    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(onFailure.mock.calls[0]?.[0]).toBe(reason);
    expect(store.get().enabled).toBe(true);
    await closeServer(other);
    await control.apply();
    expect(await control.status()).toMatchObject({ status: 'active' });
  });

  // plan-remote_access/REQ-9
  it.each([
    ['EACCES', (at: number) => `Port ${at} is not allowed for this user. Choose a port above 1023.`],
    ['EMFILE', (at: number) => `Port ${at} could not be opened.`],
  ])('gives the reason of the port error %s', async (code, reasonFor) => {
    vi.spyOn(net.Server.prototype, 'listen').mockImplementation(function (this: net.Server) {
      process.nextTick(() => this.emit('error', Object.assign(new Error(`listen ${code}`), { code })));
      return this;
    } as typeof net.Server.prototype.listen);
    await saveOn();
    await control.apply();
    expect(await control.status()).toEqual({ status: 'not_active', reason: reasonFor(port) });
  });

  // plan-remote_access/REQ-9, REQ-18
  it('says that the certificate could not be created, and opens no port', async () => {
    vi.spyOn(authority, 'serverCredentials').mockRejectedValue(new Error('broken'));
    await saveOn();
    await control.apply();
    expect(await control.status()).toEqual({ status: 'not_active', reason: 'The certificate could not be created.' });
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });

  // plan-remote_access/REQ-9: a saved value that is not valid any more, e.g. after a change of the local port
  it('gives the reason of the settings check for a saved value that is not valid', async () => {
    await saveOn({ port: localPort });
    await control.apply();
    expect(await control.status()).toEqual({
      status: 'not_active',
      reason: `Vexel already uses port ${localPort} on this PC. Choose another port.`,
    });
    await saveOn({ password: undefined });
    await control.apply();
    expect(await control.status()).toEqual({ status: 'not_active', reason: 'Enter a password.' });
  });

  it('runs the operations in the order of the calls', async () => {
    await saveOn();
    const operations = [control.apply()];
    await store.save({ enabled: false });
    operations.push(control.apply());
    await store.save({ enabled: true });
    operations.push(control.apply());
    expect(await control.status()).toMatchObject({ status: 'active' });
    await Promise.all(operations);
    expect((await httpsRequest(port)).status).toBe(403);
  });

  it('stop() closes the port for good', async () => {
    await saveOn();
    await control.apply();
    await control.stop();
    expect(await connectState(port)).toBe('ECONNREFUSED');
    await control.apply();
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });
});

describe('RemoteAccessControl: the public port', () => {
  // plan-remote_access/REQ-49
  it.each([
    ['vexel.example.com', 50443, 'https://vexel.example.com:50443'],
    ['2001:db8::1', 50443, 'https://[2001:db8::1]:50443'],
    ['vexel.example.com', 443, 'https://vexel.example.com'],
  ])('is in the full address of %s with %i', async (publicAddress, publicPort, address) => {
    await saveOn({ publicAddress, publicPort });
    await control.apply();
    expect(await control.status()).toEqual({ status: 'active', address });
    expect((await httpsRequest(port)).status).toBe(403);
  });

  // decision "Two ports"
  it('is never opened on the PC, and can be in use there', async () => {
    const publicPort = await freePort();
    await saveOn({ publicPort });
    await control.apply();
    expect(await control.status()).toMatchObject({ status: 'active' });
    expect(await connectState(publicPort)).toBe('ECONNREFUSED');
    await store.save({ publicPort: localPort });
    const other = await occupy(localPort);
    try {
      await control.apply();
      expect(await control.status()).toEqual({ status: 'active', address: `https://vexel.example.com:${localPort}` });
    } finally {
      await closeServer(other);
    }
  });

  // plan-remote_access/REQ-51: decision "Change with the switch on"
  it('applies at once when it alone changes: the listener opens again on the same port', async () => {
    await saveOn();
    await control.apply();
    for (const [publicPort, shown] of [
      [50443, 50443],
      [50444, 50444],
      [undefined, port],
    ] as const) {
      const held = await hold(port);
      await store.save({ publicPort });
      await control.apply();
      await held.closed;
      expect(await control.status()).toEqual({ status: 'active', address: `https://vexel.example.com:${shown}` });
      expect((await httpsRequest(port)).status).toBe(403);
    }
  });

  // plan-remote_access/REQ-47
  it('follows the port while it is empty', async () => {
    await saveOn();
    await control.apply();
    const next = await freePort();
    await store.save({ port: next });
    await control.apply();
    expect(await control.status()).toEqual({ status: 'active', address: `https://vexel.example.com:${next}` });
    expect(store.get().publicPort).toBeUndefined();
  });

  // spec RemoteAccessControl: a new port restarts the listener although the full address stays
  it('stays in the address when the port changes, and the listener moves to the new port', async () => {
    await saveOn({ publicPort: 50443 });
    await control.apply();
    const next = await freePort();
    await store.save({ port: next });
    await control.apply();
    expect(await control.status()).toEqual({ status: 'active', address: 'https://vexel.example.com:50443' });
    expect(await connectState(port)).toBe('ECONNREFUSED');
    expect((await httpsRequest(next)).status).toBe(403);
  });

  // spec RemoteAccessControl: nothing changed
  it('keeps the connections when the full address and the port stay', async () => {
    await saveOn();
    await control.apply();
    const held = await hold(port);
    await store.save({ publicPort: port });
    await control.apply();
    expect((await httpsRequest(port)).status).toBe(403);
    expect(held.isClosed()).toBe(false);
    held.destroy();
  });

  // plan-remote_access/REQ-9: decision "Failed start"
  it('is not in the reason of a port in use', async () => {
    const other = await occupy(port);
    try {
      await saveOn({ publicPort: 50443 });
      await control.apply();
      expect(await control.status()).toEqual({ status: 'not_active', reason: `Port ${port} is already in use.` });
    } finally {
      await closeServer(other);
    }
  });
});

describe('RemoteAccessControl: the disconnection', () => {
  const NOT_SAVED = 'The switch could not be saved as off, so remote access starts again with Vexel. Turn it off again.';
  let logins: LoginRegister;
  let token: string;

  beforeEach(async () => {
    logins = new LoginRegister();
    control = new RemoteAccessControl({ store, authority, localPort, onFailure, logins });
    await saveOn();
    await control.apply();
    token = logins.create();
  });

  afterEach(() => {
    logins.endAll();
  });

  // plan-remote_access/REQ-39
  it('apply() with the switch off ends every login, closes every connection and frees the port', async () => {
    const other = logins.create();
    const held = [await hold(port), await hold(port)];
    await store.save({ enabled: false });
    await control.apply();
    await Promise.all(held.map((one) => one.closed));
    expect(logins.find(token)).toBeUndefined();
    expect(logins.find(other)).toBeUndefined();
    expect(await control.status()).toEqual({ status: 'off' });
    await closeServer(await occupy(port));
  });

  // decision "Change of port, public port or public address"
  it('ends no login when the listener opens again for a new port, public port or public address', async () => {
    for (const change of [{ port: await freePort() }, { publicPort: 50443 }, { publicPort: undefined }, { publicAddress: '203.0.113.7' }]) {
      await store.save(change);
      await control.apply();
      expect(await control.status(), JSON.stringify(change)).toMatchObject({ status: 'active' });
      expect(logins.find(token), JSON.stringify(change)).toBeDefined();
    }
  });

  // plan-remote_access/REQ-38
  it('endLogins() ends every login, and the listener stays', async () => {
    const connection = { destroy: vi.fn() };
    logins.hold(logins.find(token)!, connection);
    control.endLogins();
    expect(connection.destroy).toHaveBeenCalled();
    expect(logins.find(token)).toBeUndefined();
    expect(await control.status()).toMatchObject({ status: 'active' });
    expect((await httpsRequest(port)).status).toBe(403);
  });

  // plan-remote_access/REQ-39
  it('turnOff() closes everything before the switch is saved, and each apply() keeps it closed until turnOn()', async () => {
    const held = await hold(port);
    await control.turnOff();
    await held.closed;
    expect(await control.status(), 'before apply(), with the saved switch still on').toEqual({ status: 'off' });
    expect(logins.find(token)).toBeUndefined();
    expect(await connectState(port)).toBe('ECONNREFUSED');

    await store.save({ port: await freePort(), username: 'bruno' });
    await control.apply();
    expect(await connectState(store.get().port!)).toBe('ECONNREFUSED');
    expect(await control.status()).toEqual({ status: 'not_active', reason: NOT_SAVED });

    control.turnOn();
    await control.apply();
    expect(await control.status()).toMatchObject({ status: 'active' });
    expect((await httpsRequest(store.get().port!)).status).toBe(403);
  });

  // plan-remote_access/REQ-39
  it('turnOff() is off once the switch is saved', async () => {
    await control.turnOff();
    await store.save({ enabled: false });
    await control.apply();
    expect(await control.status()).toEqual({ status: 'off' });
  });

  // spec RemoteAccessControl: `turnOff` does not wait for the operations already asked for
  it('turnOff() closes the connections while another operation still runs', async () => {
    const held = await hold(port);
    let release: () => void = () => undefined;
    const blocked = new Promise<void>((resolve) => (release = resolve));
    vi.spyOn(authority, 'replace').mockImplementation(() => blocked);
    const replacing = control.replaceCertificate();
    const off = control.turnOff();
    try {
      expect(logins.find(token)).toBeUndefined();
      await held.closed;
      expect(await connectState(port)).toBe('ECONNREFUSED');
    } finally {
      release();
      await Promise.all([replacing, off]);
    }
    expect(await connectState(port), 'the operation does not open the port again').toBe('ECONNREFUSED');
  });

  // plan-remote_access/REQ-39
  it('turnOff() during a start leaves no port open', async () => {
    await control.stop();
    let release: () => void = () => undefined;
    const blocked = new Promise<void>((resolve) => (release = resolve));
    const serve = vi.fn(() => blocked);
    control = new RemoteAccessControl({ store, authority, localPort, onFailure, logins, serve });
    const starting = control.apply();
    await vi.waitFor(() => expect(serve).toHaveBeenCalled());
    const off = control.turnOff();
    release();
    await Promise.all([starting, off]);
    expect(await connectState(port)).toBe('ECONNREFUSED');
    await control.apply();
    expect(await connectState(port)).toBe('ECONNREFUSED');
    expect(await control.status()).toEqual({ status: 'not_active', reason: NOT_SAVED });
  });

  // decision "How a client is disconnected": it does not wait for the client
  it('turnOff() frees the port with a client that never reads or answers', async () => {
    const socket = net.connect({ host: '127.0.0.1', port, allowHalfOpen: true });
    socket.on('error', () => undefined);
    await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
    socket.pause();
    try {
      await control.turnOff();
      await closeServer(await occupy(port));
    } finally {
      socket.destroy();
    }
  });
});

describe('RemoteAccessControl: the certificate', () => {
  const authorityFile = () => path.join(files.folder, 'authority.pem');
  const fakeTimers = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  const yearsAgo = (years: number, days: number) => new Date().setUTCFullYear(new Date().getUTCFullYear() - years) + days * DAY;

  /** Remote access active since 380 days: its server certificate is still valid now, with fewer than 30 days left. */
  async function activeSince380Days(): Promise<Buffer> {
    fakeTimers();
    time -= 380 * DAY;
    const file = await control.certificateFile();
    await saveOn();
    await control.apply();
    return file;
  }

  // plan-remote_access/REQ-24
  it('a client that trusts only the saved file opens each new address', async () => {
    const file = await control.certificateFile();
    for (const publicAddress of ['203.0.113.7', 'vexel.example.com', '2001:db8::1']) {
      await saveOn({ publicAddress });
      await control.apply();
      expect((await httpsRequest(port, trusting(file, publicAddress))).status).toBe(403);
    }
    await expect(httpsRequest(port, trusting(file, 'vexel.example.com'))).rejects.toThrow();
  });

  // plan-remote_access/REQ-25: decision "Renewal"
  it('renews the certificate at the 24-hour check with no restart, and a client that trusts only the saved file still connects', async () => {
    const file = await activeSince380Days();
    const first = await servedSerial(port);
    expect((await httpsRequest(port, trusting(file, 'vexel.example.com'))).status).toBe(403);
    const held = await hold(port);
    time = Date.now();

    await vi.advanceTimersByTimeAsync(DAY - 60_000);
    await control.status();
    expect(await servedSerial(port), 'no check before 24 hours').toBe(first);
    await vi.advanceTimersByTimeAsync(60_000);
    await control.status();
    const second = await servedSerial(port);
    expect(second).not.toBe(first);
    expect((await httpsRequest(port, trusting(file, 'vexel.example.com'))).status).toBe(403);
    expect(held.isClosed()).toBe(false);
    held.destroy();

    await vi.advanceTimersByTimeAsync(DAY);
    await control.status();
    expect(await servedSerial(port), 'a certificate with 30 days or more stays').toBe(second);
    expect(onFailure).not.toHaveBeenCalled();
  });

  // plan-remote_access/REQ-25
  it('keeps the listener open when the check fails, and tries again at the next one', async () => {
    await activeSince380Days();
    const first = await servedSerial(port);
    const pem = await readFile(authorityFile(), 'utf8');
    time = Date.now();
    await writeFile(authorityFile(), 'broken');
    await vi.advanceTimersByTimeAsync(DAY);
    expect(await control.status()).toEqual({ status: 'active', address: `https://vexel.example.com:${port}` });
    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(await servedSerial(port)).toBe(first);

    await writeFile(authorityFile(), pem);
    await vi.advanceTimersByTimeAsync(DAY);
    await control.status();
    expect(await servedSerial(port)).not.toBe(first);
    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it('checks nothing after the switch goes off', async () => {
    await activeSince380Days();
    await store.save({ enabled: false });
    await control.apply();
    const issue = vi.spyOn(authority, 'serverCredentials');
    await vi.advanceTimersByTimeAsync(3 * DAY);
    await control.status();
    expect(issue).not.toHaveBeenCalled();
  });

  // plan-remote_access/REQ-25: decision "Expired or unreadable authority"
  it.each([
    ['expired', 'The certificate has expired. Create a new one.'],
    ['unreadable', 'The saved certificate cannot be read. Create a new one.'],
  ])('does not start with an authority that is %s, and starts once a new one is created', async (state, reason) => {
    time = yearsAgo(10, -3);
    const old = await control.certificateFile();
    time = Date.now();
    if (state === 'unreadable') await writeFile(authorityFile(), 'broken');
    await saveOn();
    await control.apply();
    expect(await control.status()).toEqual({ status: 'not_active', reason });
    expect(await control.certificateNotice()).toBe(state);
    expect(await connectState(port)).toBe('ECONNREFUSED');
    expect(store.get().enabled).toBe(true);

    await control.replaceCertificate();
    expect(await control.status()).toMatchObject({ status: 'active' });
    expect(await control.certificateNotice()).toBeUndefined();
    const file = await control.certificateFile();
    expect(file.equals(old)).toBe(false);
    expect((await httpsRequest(port, trusting(file, 'vexel.example.com'))).status).toBe(403);
  });

  // plan-remote_access/REQ-25: decision "End of the authority"
  it('stays active while the authority ends, and uses the new one with no restart', async () => {
    time = yearsAgo(10, 20);
    const old = await control.certificateFile();
    time = Date.now();
    await saveOn();
    await control.apply();
    expect(await control.certificateNotice()).toBe('ending');
    expect((await httpsRequest(port, trusting(old, 'vexel.example.com'))).status).toBe(403);
    const held = await hold(port);

    await control.replaceCertificate();
    const file = await control.certificateFile();
    expect((await httpsRequest(port, trusting(file, 'vexel.example.com'))).status).toBe(403);
    await expect(httpsRequest(port, trusting(old, 'vexel.example.com'))).rejects.toThrow();
    expect(held.isClosed()).toBe(false);
    held.destroy();
  });

  it('rejects and keeps the status when the new authority cannot be created', async () => {
    await control.certificateFile();
    await writeFile(authorityFile(), 'broken');
    await saveOn();
    await control.apply();
    const before = await control.status();
    vi.spyOn(files, 'write').mockRejectedValue(new Error('disk full'));
    await expect(control.replaceCertificate()).rejects.toThrow();
    expect(await control.status()).toEqual(before);
  });

  it('opens no port for a new certificate while the switch is off', async () => {
    await control.certificateFile();
    await writeFile(authorityFile(), 'broken');
    await saveOn({ enabled: false });
    await control.apply();
    await control.replaceCertificate();
    expect(await control.status()).toEqual({ status: 'off' });
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });
});
