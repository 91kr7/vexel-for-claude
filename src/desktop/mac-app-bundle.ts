import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

export const MAC_APP_BUNDLE = 'Vexel for Claude.app';
export const MAC_APP_NAME = 'Vexel for Claude';
export const MAC_BUNDLE_ID = 'io.github.91kr7.vexel-for-claude';
export const MAC_ICON_FILE = 'vexel-for-claude.icns';

export interface MacAppBundleOptions {
  targetDir: string;
  repoRoot: string;
  electronPath: string;
  nodePath: string;
}

const run = promisify(execFile);

export function bundleStarter({ repoRoot, nodePath }: { repoRoot: string; nodePath: string }): string {
  const mainUrl = pathToFileURL(path.join(repoRoot, 'dist/desktop/main.js')).href;
  return [`process.env.AI_CLIENT_NODE = ${JSON.stringify(nodePath)};`, `await import(${JSON.stringify(mainUrl)});`, ''].join('\n');
}

function icnsChunk(type: string, data: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.write(type, 0, 'ascii');
  header.writeUInt32BE(data.length + 8, 4);
  return Buffer.concat([header, data]);
}

// ic08 is 256 px at 1x, ic13 is 128 pt at 2x: macOS scales them for the other sizes.
export function icnsFromPng(png: Buffer): Buffer {
  const body = Buffer.concat([icnsChunk('ic08', png), icnsChunk('ic13', png)]);
  return icnsChunk('icns', body);
}

function electronAppOf(electronPath: string): string {
  const app = path.resolve(electronPath, '../../..');
  if (!app.endsWith('.app')) throw new Error(`Not an Electron app bundle: ${electronPath}`);
  return app;
}

export async function installMacAppBundle(options: MacAppBundleOptions): Promise<string> {
  const bundle = path.join(options.targetDir, MAC_APP_BUNDLE);
  const resources = path.join(bundle, 'Contents/Resources');
  const appDir = path.join(resources, 'app');
  const infoPlist = path.join(bundle, 'Contents/Info.plist');
  const { name, version } = JSON.parse(await readFile(path.join(options.repoRoot, 'package.json'), 'utf8')) as {
    name: string;
    version: string;
  };

  await mkdir(options.targetDir, { recursive: true });
  await rm(bundle, { recursive: true, force: true });
  await cp(electronAppOf(options.electronPath), bundle, {
    recursive: true,
    verbatimSymlinks: true,
    mode: constants.COPYFILE_FICLONE,
  });
  await mkdir(appDir);
  await writeFile(path.join(appDir, 'package.json'), `${JSON.stringify({ name, version, type: 'module', main: 'main.js' }, null, 2)}\n`);
  await writeFile(path.join(appDir, 'main.js'), bundleStarter(options));
  const png = await readFile(path.join(options.repoRoot, 'src/desktop/icons/vexel-for-claude.png'));
  await writeFile(path.join(resources, MAC_ICON_FILE), icnsFromPng(png));
  const keys: [string, string][] = [
    ['CFBundleName', MAC_APP_NAME],
    ['CFBundleDisplayName', MAC_APP_NAME],
    ['CFBundleIdentifier', MAC_BUNDLE_ID],
    ['CFBundleIconFile', MAC_ICON_FILE],
  ];
  for (const [key, value] of keys) await run('/usr/bin/plutil', ['-replace', key, '-string', value, infoPlist]);
  await run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', bundle]);
  return bundle;
}
