// The product name and icon of electron.exe on Windows: they decide the Start menu shortcut Electron looks for.
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WINDOWS_SHORTCUT_FILE } from './menu-entry.js';
import { brandWindowsExecutable, WINDOWS_PRODUCT_NAME } from './windows-executable.js';

const run = promisify(execFile);
const iconPath = fileURLToPath(new URL('./icons/vexel-for-claude.ico', import.meta.url));
let tmp: string;

beforeAll(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'ai-client-windows-executable-test-'));
});

afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

/** A small executable with the version strings of Electron. */
async function fakeElectron(name: string): Promise<string> {
  const executable = NtExecutable.createEmpty(false, false);
  const resources = NtExecutableResource.from(executable);
  const language = { lang: 1033, codepage: 1200 };
  const version = Resource.VersionInfo.create(1033, {}, [
    { ...language, values: { ProductName: 'Electron', FileDescription: 'Electron', CompanyName: 'GitHub, Inc.' } },
  ]);
  version.outputToResourceEntries(resources.entries);
  resources.outputResource(executable);
  const file = path.join(tmp, name);
  await writeFile(file, Buffer.from(executable.generate()));
  return file;
}

async function readResources(file: string) {
  const { entries } = NtExecutableResource.from(NtExecutable.from(await readFile(file)));
  const version = Resource.VersionInfo.fromEntries(entries)[0]!;
  const groups = Resource.IconGroupEntry.fromEntries(entries);
  return { strings: version.getStringValues(version.getAllLanguagesForStringValues()[0]!), groups };
}

describe('brandWindowsExecutable', () => {
  it('uses the name of the shortcut, the one Electron looks for', () => {
    expect(`${WINDOWS_PRODUCT_NAME}.lnk`).toBe(WINDOWS_SHORTCUT_FILE);
  });

  it('sets the product name, the description and every size of the icon, and keeps the other strings', async () => {
    const electronPath = await fakeElectron('brand.exe');
    expect(await brandWindowsExecutable({ electronPath, iconPath })).toBe(true);
    const { strings, groups } = await readResources(electronPath);
    expect(strings).toMatchObject({ ProductName: 'Vexel for Claude', FileDescription: 'Vexel for Claude', CompanyName: 'GitHub, Inc.' });
    expect(groups).toHaveLength(1);
    expect(groups[0]!.icons).toHaveLength(Data.IconFile.from(await readFile(iconPath)).icons.length);
    expect((await readdir(tmp)).filter((name) => name.endsWith('.new'))).toEqual([]);
  });

  it('leaves an executable that already has the name unchanged', async () => {
    const electronPath = await fakeElectron('twice.exe');
    await brandWindowsExecutable({ electronPath, iconPath });
    const before = await readFile(electronPath);
    expect(await brandWindowsExecutable({ electronPath, iconPath })).toBe(false);
    expect((await readFile(electronPath)).equals(before)).toBe(true);
  });

  it.skipIf(process.platform !== 'win32')('asks to quit the app when the executable is running, and leaves it unchanged', async () => {
    const electronPath = path.join(tmp, 'running.exe');
    await copyFile(process.execPath, electronPath);
    const before = await readFile(electronPath);
    const running = run(electronPath, ['-e', 'setTimeout(() => {}, 60000)'], { windowsHide: true });
    running.catch(() => {});
    try {
      await new Promise((resolve) => running.child.once('spawn', resolve));
      await expect(brandWindowsExecutable({ electronPath, iconPath })).rejects.toThrow(/Quit Vexel for Claude/);
      expect((await readFile(electronPath)).equals(before)).toBe(true);
    } finally {
      const closed = new Promise((resolve) => running.child.once('close', resolve));
      running.child.kill();
      await closed;
    }
  }, 60_000);
});
