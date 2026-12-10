// Tests of plan-macos_support, batch desktop-launch: MacAppBundle spec (REQ-16, REQ-17, REQ-18).
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { lstat, mkdir, mkdtemp, readdir, readFile, readlink, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bundleStarter, icnsFromPng, installMacAppBundle, MAC_APP_BUNDLE, MAC_APP_NAME, MAC_BUNDLE_ID, MAC_ICON_FILE } from './mac-app-bundle.js';

// Linux and macOS only: a folder name with characters that Windows refuses.
const onWindows = process.platform === 'win32';

const run = promisify(execFile);
const repoRoot = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const appIconPng = path.join(repoRoot, 'src/desktop/icons/vexel-for-claude.png');
let tmp: string;

beforeAll(async () => {
  tmp = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-mac-bundle-test-')));
});

afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

/** Entries of an Apple icon file; it checks the header length and that the entries cover the whole file. */
function icnsEntries(icns: Buffer): { type: string; data: Buffer }[] {
  expect(icns.subarray(0, 4).toString('latin1')).toBe('icns');
  expect(icns.readUInt32BE(4)).toBe(icns.length);
  const entries: { type: string; data: Buffer }[] = [];
  let offset = 8;
  while (offset + 8 <= icns.length) {
    const length = icns.readUInt32BE(offset + 4);
    expect(length).toBeGreaterThanOrEqual(8);
    entries.push({ type: icns.subarray(offset, offset + 4).toString('latin1'), data: icns.subarray(offset + 8, offset + length) });
    offset += length;
  }
  expect(offset).toBe(icns.length);
  return entries;
}

describe('MAC_* constants', () => {
  it('name the bundle, the app, its bundle id and its icon file', () => {
    expect(MAC_APP_BUNDLE).toBe('Vexel for Claude.app');
    expect(MAC_APP_NAME).toBe('Vexel for Claude');
    expect(MAC_BUNDLE_ID).toBe('io.github.91kr7.vexel-for-claude');
    expect(MAC_ICON_FILE).toBe('vexel-for-claude.icns');
  });
});

describe('icnsFromPng', () => {
  // MacAppBundle spec: the PNG twice, as ic08 and ic13, with matching lengths
  it('holds the AppIcon PNG as ic08 and ic13', async () => {
    const png = await readFile(appIconPng);
    const entries = icnsEntries(icnsFromPng(png));
    expect(entries.map((entry) => entry.type).sort()).toEqual(['ic08', 'ic13']);
    for (const entry of entries) expect(entry.data.equals(png)).toBe(true);
  });

  // MacAppBundle spec: header and entry lengths follow the content
  it('sizes the header and the entries by the content', () => {
    const data = Buffer.from('not really a png, 37 bytes long.....');
    const icns = icnsFromPng(data);
    expect(icns.length).toBe(8 + 2 * (8 + data.length));
    expect(icnsEntries(icns).map((entry) => entry.data.toString())).toEqual([data.toString(), data.toString()]);
  });

  // plan-macos_support/REQ-17: macOS reads the icon at the 256 px and 128 pt @2x sizes
  it.skipIf(process.platform !== 'darwin')('is an icon file that iconutil opens', async () => {
    const icns = path.join(tmp, 'check.icns');
    const iconset = path.join(tmp, 'check.iconset');
    await writeFile(icns, icnsFromPng(await readFile(appIconPng)));
    await run('iconutil', ['--convert', 'iconset', '--output', iconset, icns]);
    expect((await readdir(iconset)).sort()).toEqual(['icon_128x128@2x.png', 'icon_256x256.png']);
  });
});

describe('bundleStarter', () => {
  // MacAppBundle spec: sets AI_CLIENT_NODE, imports <repoRoot>/dist/desktop/main.js and waits for it, special paths unchanged
  it.skipIf(onWindows)('sets AI_CLIENT_NODE, then imports and waits for the desktop build, with special characters in the paths', async () => {
    const fakeRepo = path.join(tmp, `repo "q" 'a' $HOME %20 #x (y);z&`);
    const nodePath = `/opt/my "node" $PATH 'x' %41/bin/node`;
    const marker = path.join(tmp, 'starter-marker');
    await mkdir(path.join(fakeRepo, 'dist/desktop'), { recursive: true });
    await writeFile(path.join(fakeRepo, 'package.json'), '{"type":"module"}');
    await writeFile(
      path.join(fakeRepo, 'dist/desktop/main.js'),
      `import { writeFileSync } from 'node:fs';
       await new Promise((resolve) => setTimeout(resolve, 200));
       writeFileSync(process.env.VEXEL_TEST_MARKER, String(process.env.AI_CLIENT_NODE));`,
    );
    const appDir = path.join(tmp, 'bundle app');
    await mkdir(appDir);
    await writeFile(path.join(appDir, 'package.json'), '{"type":"module","main":"main.js"}');
    await writeFile(path.join(appDir, 'main.js'), bundleStarter({ repoRoot: fakeRepo, nodePath }));
    const runner = path.join(appDir, 'runner.js');
    await writeFile(
      runner,
      `import { existsSync, readFileSync } from 'node:fs';
       await import('./main.js');
       const marker = process.env.VEXEL_TEST_MARKER;
       console.log(existsSync(marker) ? 'done ' + readFileSync(marker, 'utf8') : 'not awaited');`,
    );
    const { AI_CLIENT_NODE: _ignored, ...env } = process.env;
    const { stdout } = await run(process.execPath, [runner], { env: { ...env, VEXEL_TEST_MARKER: marker }, timeout: 20_000 });
    expect(stdout.trim()).toBe(`done ${nodePath}`);
  });
});

describe.skipIf(process.platform !== 'darwin')('installMacAppBundle', () => {
  const electronPath = createRequire(import.meta.url)('electron') as string;
  const electronApp = path.resolve(electronPath, '../../..');
  const nodePath = process.execPath;
  let targetDir: string;
  let firstPath: string;
  let bundle: string;
  let staleFile: string;

  beforeAll(async () => {
    targetDir = path.join(tmp, 'Applications folder', 'nested');
    firstPath = await installMacAppBundle({ targetDir, repoRoot, electronPath, nodePath });
    staleFile = path.join(firstPath, 'Contents/Resources/stale-from-old-bundle.txt');
    await writeFile(staleFile, 'old');
    bundle = await installMacAppBundle({ targetDir, repoRoot, electronPath, nodePath });
  }, 300_000);

  async function plistJson(file: string): Promise<Record<string, unknown>> {
    const { stdout } = await run('plutil', ['-convert', 'json', '-o', '-', file]);
    return JSON.parse(stdout) as Record<string, unknown>;
  }

  /** Relative paths under a folder, with their kind and, for a symbolic link, its target. */
  async function tree(root: string, dir = root, out = new Map<string, string>()): Promise<Map<string, string>> {
    for (const name of await readdir(dir)) {
      const full = path.join(dir, name);
      const stats = await lstat(full);
      const relative = path.relative(root, full);
      if (stats.isSymbolicLink()) out.set(relative, `link -> ${await readlink(full)}`);
      else if (stats.isDirectory()) {
        out.set(relative, 'dir');
        await tree(root, full, out);
      } else out.set(relative, 'file');
    }
    return out;
  }

  // plan-macos_support/REQ-16: the install creates the folder and writes the app there
  it('creates the target folder and returns <targetDir>/Vexel for Claude.app', () => {
    expect(firstPath).toBe(path.join(targetDir, 'Vexel for Claude.app'));
    expect(bundle).toBe(firstPath);
    expect(existsSync(path.join(bundle, 'Contents/MacOS/Electron'))).toBe(true);
  });

  // MacAppBundle spec: an older bundle at the same path is removed first
  it('replaces an older bundle', () => {
    expect(existsSync(staleFile)).toBe(false);
  });

  // MacAppBundle spec: a copy of the Electron app, symbolic links kept as they are
  it('copies every entry of the Electron app, symbolic links kept', async () => {
    const source = await tree(electronApp);
    const copy = await tree(bundle);
    const differences = [...source].filter(([relative, kind]) => copy.get(relative) !== kind);
    expect(differences).toEqual([]);
    expect([...source.values()].some((kind) => kind.startsWith('link'))).toBe(true);
  });

  // MacAppBundle spec: package.json with name and version of the repository
  it('writes Contents/Resources/app/package.json with the name and version of the repository', async () => {
    const repoPackage = JSON.parse(await readFile(path.join(repoRoot, 'package.json'), 'utf8')) as { name: string; version: string };
    const appPackage = JSON.parse(await readFile(path.join(bundle, 'Contents/Resources/app/package.json'), 'utf8')) as unknown;
    expect(appPackage).toEqual({ name: repoPackage.name, version: repoPackage.version, type: 'module', main: 'main.js' });
    expect(repoPackage.name).toBe('ai-client');
  });

  // MacAppBundle spec: the app runs the desktop build of the repository with the absolute Node path
  it('writes Contents/Resources/app/main.js from bundleStarter', async () => {
    expect(await readFile(path.join(bundle, 'Contents/Resources/app/main.js'), 'utf8')).toBe(bundleStarter({ repoRoot, nodePath }));
  });

  // plan-macos_support/REQ-17, REQ-18: the icon made from the AppIcon
  it('writes the icon file from the AppIcon PNG', async () => {
    const icns = await readFile(path.join(bundle, 'Contents/Resources/vexel-for-claude.icns'));
    expect(icns.equals(icnsFromPng(await readFile(appIconPng)))).toBe(true);
  });

  // plan-macos_support/REQ-17, REQ-18: name, bundle id and icon in Info.plist; the executable stays Electron
  it('sets name, display name, bundle id and icon in Info.plist, and keeps the other keys of Electron', async () => {
    const plist = await plistJson(path.join(bundle, 'Contents/Info.plist'));
    expect(plist.CFBundleName).toBe('Vexel for Claude');
    expect(plist.CFBundleDisplayName).toBe('Vexel for Claude');
    expect(plist.CFBundleIdentifier).toBe('io.github.91kr7.vexel-for-claude');
    expect(plist.CFBundleIconFile).toBe('vexel-for-claude.icns');
    expect(plist.CFBundleExecutable).toBe('Electron');
    const original = await plistJson(path.join(electronApp, 'Contents/Info.plist'));
    for (const key of ['CFBundleName', 'CFBundleDisplayName', 'CFBundleIdentifier', 'CFBundleIconFile']) {
      delete plist[key];
      delete original[key];
    }
    expect(plist).toEqual(original);
  });

  // MacAppBundle spec: signed ad hoc, it passes a strict deep verification
  it('signs the whole bundle ad hoc', async () => {
    await expect(run('codesign', ['--verify', '--deep', '--strict', bundle])).resolves.toBeDefined();
    const { stderr } = await run('codesign', ['--display', '--verbose=2', bundle]);
    expect(stderr).toMatch(/^Signature=adhoc$/m);
    expect(stderr, 'the signature is made after Info.plist takes the bundle id').toMatch(/^Identifier=io\.github\.91kr7\.vexel-for-claude$/m);
  });

  // MacAppBundle spec: electronPath must be the main executable inside an .app
  it('rejects an Electron path that is not inside an .app', async () => {
    await expect(
      installMacAppBundle({ targetDir: path.join(tmp, 'rejected'), repoRoot, electronPath: path.join(tmp, 'electron'), nodePath }),
    ).rejects.toThrow();
  });
});
