// Tests of plan-remote_access, batch remote-access-settings: RemoteAccessControl spec, with real listeners on 127.0.0.1 only.
import { rm } from 'node:fs/promises';
import net from 'node:net';
import tls from 'node:tls';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import { CertificateAuthority } from './certificate-authority.js';
import { hashPassword, type PasswordHash } from './password-hash.js';
import { PrivateFiles } from './private-files.js';
import { RemoteAccessControl } from './remote-access-control.js';
import { type RemoteAccessSettings, RemoteAccessStore } from './remote-access-store.js';
import { PASSWORD, closeServer, connectState, freePort, httpsRequest, occupy } from './remote-test-support.js';

let password: PasswordHash;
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
  const files = new PrivateFiles(dataDir);
  store = await RemoteAccessStore.load(files);
  authority = new CertificateAuthority({ files });
  port = await freePort();
  localPort = await freePort();
  onFailure = vi.fn();
  control = new RemoteAccessControl({ store, authority, localPort, onFailure });
});

afterEach(async () => {
  vi.restoreAllMocks();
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
