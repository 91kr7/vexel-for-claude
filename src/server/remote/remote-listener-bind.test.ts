// Tests of plan-remote_access, batch remote-access-settings: bind addresses of RemoteListener.
// A stand-in for `listen` records the asked address and binds to 127.0.0.1 instead: no port opens on the network.
import { rm } from 'node:fs/promises';
import net from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import { CertificateAuthority, type ServerCredentials } from './certificate-authority.js';
import { PrivateFiles } from './private-files.js';
import { type RemoteListener, openRemoteListener } from './remote-listener.js';
import { connectState, freePort, httpsRequest } from './remote-test-support.js';

let dataDir: string;
let credentials: ServerCredentials;
let port: number;
let asked: net.ListenOptions[];
let failures: Record<string, string>;
const listeners: RemoteListener[] = [];

beforeAll(async () => {
  dataDir = await tempDir('ai-client-remote-bind-');
  credentials = await new CertificateAuthority({ files: new PrivateFiles(dataDir) }).serverCredentials('127.0.0.1');
});

afterAll(() => rm(dataDir, { recursive: true, force: true }));

beforeEach(async () => {
  vi.stubEnv('AI_CLIENT_REMOTE_HOST', undefined);
  port = await freePort();
  asked = [];
  failures = {};
  const listen = net.Server.prototype.listen as (this: net.Server, ...args: unknown[]) => net.Server;
  vi.spyOn(net.Server.prototype, 'listen').mockImplementation(function (this: net.Server, ...args: unknown[]) {
    const options = args[0] as net.ListenOptions;
    if (typeof options !== 'object' || typeof options.host !== 'string') throw new Error('unexpected call of listen');
    asked.push(options);
    const code = failures[options.host];
    if (code !== undefined) {
      process.nextTick(() => this.emit('error', Object.assign(new Error(`listen ${code}`), { code })));
      return this;
    }
    return listen.call(this, { ...options, host: '127.0.0.1' }, ...args.slice(1));
  } as typeof net.Server.prototype.listen);
});

afterEach(async () => {
  for (const listener of listeners.splice(0)) await listener.close();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function open(): Promise<net.ListenOptions> {
  listeners.push(await openRemoteListener({ port, credentials }));
  expect((await httpsRequest(port)).status).toBe(403);
  return asked.at(-1)!;
}

describe('RemoteListener, bind address', () => {
  it('binds to every interface, IPv6 and IPv4 together', async () => {
    const bound = await open();
    expect(bound).toMatchObject({ host: '::', port });
    expect(bound.ipv6Only ?? false).toBe(false);
  });

  it.each(['EAFNOSUPPORT', 'EADDRNOTAVAIL'])('binds to every IPv4 interface when the PC has no IPv6 (%s)', async (code) => {
    failures = { '::': code, '::1': code };
    expect(await open()).toMatchObject({ host: '0.0.0.0', port });
  });

  // plan-remote_access/REQ-9
  it.each(['0.0.0.0', '127.0.0.1', '::1', '::'])('rejects with EADDRINUSE when a program uses the port on %s, and leaves no port open', async (host) => {
    failures = { [host]: 'EADDRINUSE' };
    await expect(openRemoteListener({ port, credentials })).rejects.toMatchObject({ code: 'EADDRINUSE' });
    expect(await connectState(port)).toBe('ECONNREFUSED');
  });

  // plan-remote_access/REQ-9
  it('rejects with EACCES when the port is not allowed', async () => {
    failures = { '0.0.0.0': 'EACCES', '127.0.0.1': 'EACCES', '::1': 'EACCES', '::': 'EACCES' };
    await expect(openRemoteListener({ port, credentials })).rejects.toMatchObject({ code: 'EACCES' });
  });

  it('asks only for 127.0.0.1 when AI_CLIENT_REMOTE_HOST is 127.0.0.1', async () => {
    vi.stubEnv('AI_CLIENT_REMOTE_HOST', '127.0.0.1');
    await open();
    expect(asked.map((options) => options.host)).toEqual(['127.0.0.1']);
  });

  it.each(['', '0.0.0.0', 'localhost', '192.0.2.1'])('ignores AI_CLIENT_REMOTE_HOST="%s"', async (value) => {
    vi.stubEnv('AI_CLIENT_REMOTE_HOST', value);
    expect((await open()).host).toBe('::');
  });
});
