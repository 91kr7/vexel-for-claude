// Tests of plan-remote_access, batches remote-access-settings and any-router-port: RemoteAccessStore spec.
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

  // plan-remote_access/REQ-57: the load ignores the value and rewrites nothing, the next save drops it
  it.each([50443, 0, 70000, 80.5, '50443', 'https', '', null, true, {}, [1]])('loads a file with the public port %j of an earlier version, and drops it at the next save', async (publicPort) => {
    const old = { enabled: true, port: 8443, username: 'anna', password: await hashPassword(PASSWORD), publicAddress: 'vexel.example.com' };
    const text = JSON.stringify({ ...old, publicPort });
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
    const store = await RemoteAccessStore.load(files);
    expect(Object.entries(store.get()).sort()).toEqual(Object.entries(old).sort());
    expect(await readFile(file, 'utf8')).toBe(text);
    await store.save({ username: 'bruno' });
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ ...old, username: 'bruno' });
    expect((await RemoteAccessStore.load(files)).get()).toEqual({ ...old, username: 'bruno' });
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
