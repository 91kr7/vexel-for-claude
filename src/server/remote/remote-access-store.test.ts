// Tests of plan-remote_access, batches remote-access-settings and public-port: RemoteAccessStore spec.
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import { hashPassword } from './password-hash.js';
import { PrivateFiles } from './private-files.js';
import { RemoteAccessStore } from './remote-access-store.js';
import { PASSWORD } from './remote-test-support.js';

const EMPTY = { enabled: false, username: '', publicAddress: '' };

let dataDir: string;
let files: PrivateFiles;
let file: string;

beforeEach(async () => {
  dataDir = await tempDir('ai-client-remote-store-');
  files = new PrivateFiles(dataDir);
  file = path.join(dataDir, 'remote-access', 'settings.json');
});

afterEach(() => rm(dataDir, { recursive: true, force: true }));

describe('RemoteAccessStore', () => {
  // plan-remote_access/REQ-2
  it('starts with the switch off and no value', async () => {
    expect((await RemoteAccessStore.load(files)).get()).toEqual(EMPTY);
  });

  // plan-remote_access/REQ-11, REQ-16
  it('gives the same settings after a restart, from a private file without the password', async () => {
    const password = await hashPassword(PASSWORD);
    const store = await RemoteAccessStore.load(files);
    await store.save({ port: 8443, username: 'anna', password, publicAddress: 'vexel.example.com' });
    await store.save({ enabled: true });
    const saved = { enabled: true, port: 8443, username: 'anna', password, publicAddress: 'vexel.example.com' };
    expect(store.get()).toEqual(saved);
    expect((await RemoteAccessStore.load(files)).get()).toEqual(saved);
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect(await readFile(file, 'utf8')).not.toContain(PASSWORD);
  });

  // plan-remote_access/REQ-53
  it('keeps the public port after a restart and after a change without it, and clears it on request', async () => {
    const store = await RemoteAccessStore.load(files);
    await store.save({ port: 8443, publicPort: 50443 });
    await store.save({ username: 'anna', port: 9443 });
    const saved = { ...EMPTY, port: 9443, username: 'anna', publicPort: 50443 };
    expect(store.get()).toEqual(saved);
    expect((await RemoteAccessStore.load(files)).get()).toEqual(saved);
    await store.save({ publicPort: undefined });
    const cleared = { ...EMPTY, port: 9443, username: 'anna' };
    expect(store.get()).toEqual(cleared);
    expect((await RemoteAccessStore.load(files)).get()).toEqual(cleared);
  });

  // plan-remote_access/REQ-47
  it('loads a file saved before the public port existed, and does not rewrite it', async () => {
    const old = { enabled: true, port: 8443, username: 'anna', password: await hashPassword(PASSWORD), publicAddress: 'vexel.example.com' };
    const text = JSON.stringify(old);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
    const write = vi.spyOn(files, 'write');
    expect((await RemoteAccessStore.load(files)).get()).toEqual(old);
    expect(write).not.toHaveBeenCalled();
    expect(await readFile(file, 'utf8')).toBe(text);
    write.mockRestore();
  });

  it('loses no change of parallel saves', async () => {
    const store = await RemoteAccessStore.load(files);
    await Promise.all([store.save({ port: 8443 }), store.save({ username: 'anna' }), store.save({ publicAddress: 'a.example' }), store.save({ port: 9443 })]);
    const expected = { ...EMPTY, port: 9443, username: 'anna', publicAddress: 'a.example' };
    expect(store.get()).toEqual(expected);
    expect((await RemoteAccessStore.load(files)).get()).toEqual(expected);
  });

  // spec RemoteAccessStore: `save` gives the settings that it replaced
  it('gives to each of two parallel saves the settings that it replaced', async () => {
    const store = await RemoteAccessStore.load(files);
    const [first, second] = await Promise.all([store.save({ username: 'anna' }), store.save({ username: 'bruno' })]);
    expect(first).toEqual(EMPTY);
    expect(second).toEqual({ ...EMPTY, username: 'anna' });
    expect(store.get()).toEqual({ ...EMPTY, username: 'bruno' });
  });

  it('rejects on a write error, keeps the old settings and saves again later', async () => {
    const store = await RemoteAccessStore.load(files);
    await store.save({ username: 'anna' });
    const write = vi.spyOn(files, 'write').mockRejectedValueOnce(new Error('disk full'));
    await expect(store.save({ username: 'bruno' })).rejects.toThrow();
    expect(store.get()).toEqual({ ...EMPTY, username: 'anna' });
    write.mockRestore();
    await store.save({ port: 8443 });
    expect((await RemoteAccessStore.load(files)).get()).toEqual({ ...EMPTY, username: 'anna', port: 8443 });
  });

  // decision "Broken settings file"
  it.each(['', '{"enabled":true,', 'null', '[]', '"text"', '7'])('loads the switch off and no value from the broken file %j', async (content) => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
    expect((await RemoteAccessStore.load(files)).get()).toEqual(EMPTY);
  });

  it('loads the switch off and no value from a file that cannot be read', async () => {
    await mkdir(file, { recursive: true });
    expect((await RemoteAccessStore.load(files)).get()).toEqual(EMPTY);
  });

  // plan-remote_access/REQ-16
  it('never accepts a readable password from the file', async () => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ enabled: true, port: 8443, username: 'anna', password: PASSWORD, publicAddress: 'a.example' }));
    const store = await RemoteAccessStore.load(files);
    expect(store.get().password).toBeUndefined();
    await store.save({ username: 'bruno' });
    expect(await readFile(file, 'utf8')).not.toContain(PASSWORD);
  });
});
