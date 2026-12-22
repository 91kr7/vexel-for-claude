// Tests of plan-windows_native, batch desktop-launch: MenuEntry and AppIcon on Windows (REQ-17, REQ-18).
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applicationsDir,
  installWindowsShortcut,
  NODE_PATH_SWITCH,
  nodePathSwitchValue,
  WINDOWS_APP_USER_MODEL_ID,
  WINDOWS_SHORTCUT_FILE,
  windowsCommandLineArgument,
  WINDOWS_ELECTRON_SHORTCUT_FILE,
  WINDOWS_TOAST_ACTIVATOR_CLSID,
  windowsShortcut,
} from './menu-entry.js';

const run = promisify(execFile);
const repoRoot = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const onWindows = process.platform === 'win32';
let tmp: string;

beforeAll(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'ai-client-menu-windows-test-'));
});

afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

/** Splits a command line tail as CommandLineToArgvW does (Microsoft C runtime rules). */
function commandLineToArgv(line: string): string[] {
  const args: string[] = [];
  let current = '';
  let started = false;
  let quoted = false;
  for (let i = 0; i < line.length; ) {
    const c = line[i]!;
    if (c === '\\') {
      let count = 0;
      while (line[i] === '\\') {
        count++;
        i++;
      }
      if (line[i] === '"') {
        current += '\\'.repeat(Math.floor(count / 2));
        if (count % 2 === 1) {
          current += '"';
          i++;
        }
      } else current += '\\'.repeat(count);
      started = true;
    } else if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 2;
        continue;
      }
      quoted = !quoted;
      started = true;
      i++;
    } else if ((c === ' ' || c === '\t') && !quoted) {
      if (started) args.push(current);
      current = '';
      started = false;
      i++;
    } else {
      current += c;
      started = true;
      i++;
    }
  }
  if (started) args.push(current);
  return args;
}

/** Arguments a real Windows process receives for the given command line tail. */
async function realArgv(tail: string): Promise<string[]> {
  const script = path.join(tmp, 'print-argv.cjs');
  await writeFile(script, 'process.stdout.write(JSON.stringify(process.argv.slice(2)))');
  // Verbatim arguments: the command line is exactly the tail, so the program name needs its own quotes.
  const child = spawn(process.execPath, [windowsCommandLineArgument(script), tail], {
    argv0: `"${process.execPath}"`,
    windowsVerbatimArguments: true,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let stdout = '';
  child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString('utf8')));
  await new Promise((resolve) => child.once('close', resolve));
  return JSON.parse(stdout) as string[];
}

interface ShortcutFields {
  target: string;
  args: string;
  workingDirectory: string;
  icon: string;
  description: string;
  appUserModelId: string;
  toastActivatorClsid: string;
}

/** Reads a .lnk file through the Windows shell, independently from the writer. */
async function readShortcut(file: string): Promise<ShortcutFields> {
  const script = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$file = $env:TEST_LNK
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($file)
$folder = (New-Object -ComObject Shell.Application).Namespace((Split-Path $file))
$item = $folder.ParseName((Split-Path $file -Leaf))
ConvertTo-Json -Compress @{ target = $s.TargetPath; args = $s.Arguments; workingDirectory = $s.WorkingDirectory; icon = $s.IconLocation; description = $s.Description; appUserModelId = [string]$item.ExtendedProperty('System.AppUserModel.ID'); toastActivatorClsid = [string]$item.ExtendedProperty('System.AppUserModel.ToastActivatorCLSID') }
`;
  const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], {
    env: { ...process.env, TEST_LNK: file },
    windowsHide: true,
    encoding: 'utf8',
  });
  return JSON.parse(stdout) as ShortcutFields;
}

describe('applicationsDir on Windows', () => {
  it('uses AI_CLIENT_APPLICATIONS_DIR when set', () => {
    expect(applicationsDir({ AI_CLIENT_APPLICATIONS_DIR: 'D:\\apps', APPDATA: 'C:\\Users\\u\\AppData\\Roaming' }, 'win32')).toBe('D:\\apps');
  });

  it('else uses the Start menu Programs folder in APPDATA', () => {
    const dir = applicationsDir({ APPDATA: 'C:\\Users\\u\\AppData\\Roaming', XDG_DATA_HOME: 'C:\\xdg' }, 'win32');
    expect(dir).toBe('C:\\Users\\u\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs');
  });

  it('defaults APPDATA to ~\\AppData\\Roaming', () => {
    const backslashes = (value: string) => value.replaceAll('/', '\\');
    expect(backslashes(applicationsDir({}, 'win32'))).toBe(`${backslashes(os.homedir())}\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs`);
  });
});

describe('windowsCommandLineArgument', () => {
  it('leaves a value with no blank and no quote unchanged', () => {
    expect(windowsCommandLineArgument('C:\\Users\\me\\repo')).toBe('C:\\Users\\me\\repo');
    expect(windowsCommandLineArgument(`${NODE_PATH_SWITCH}=C:\\node\\node.exe`)).toBe(`${NODE_PATH_SWITCH}=C:\\node\\node.exe`);
  });

  it('quotes an empty value', () => {
    expect(windowsCommandLineArgument('')).toBe('""');
    expect(commandLineToArgv(`a ${windowsCommandLineArgument('')} b`)).toEqual(['a', '', 'b']);
  });

  const tricky = [
    'C:\\Program Files\\nodejs\\node.exe',
    'C:\\my repo\\',
    'C:\\my repo\\\\',
    'say "hi"',
    'back\\"slash',
    'tab\there',
    'C:\\a b\\"c\\\\"',
    '"',
    '\\',
  ];

  it.each(tricky)('gives back %j unchanged through the CommandLineToArgvW rules', (value) => {
    const quoted = windowsCommandLineArgument(value);
    expect(quoted.startsWith('"') && quoted.endsWith('"')).toBe(value.includes(' ') || value.includes('\t') || value.includes('"'));
    expect(commandLineToArgv(`x ${quoted} y`)).toEqual(['x', value, 'y']);
  });

  it.skipIf(!onWindows)('gives back every value unchanged to a real Windows process', async () => {
    expect(await realArgv(tricky.map(windowsCommandLineArgument).join(' '))).toEqual(tricky);
  });
});

describe('nodePathSwitchValue', () => {
  it('reads the value of --ai-client-node=<path>', () => {
    expect(nodePathSwitchValue(['electron.exe', 'C:\\repo', '--ai-client-node=C:\\Program Files\\nodejs\\node.exe'])).toBe('C:\\Program Files\\nodejs\\node.exe');
  });

  it('takes the first one when there are several', () => {
    expect(nodePathSwitchValue(['--ai-client-node=C:\\first\\node.exe', '--ai-client-node=C:\\second\\node.exe'])).toBe('C:\\first\\node.exe');
  });

  it('is undefined when there is none or the value is empty', () => {
    expect(nodePathSwitchValue(['electron.exe', 'C:\\repo', '--ai-client-nodes=x', '--ai-client-node'])).toBeUndefined();
    expect(nodePathSwitchValue(['--ai-client-node='])).toBeUndefined();
    expect(nodePathSwitchValue([])).toBeUndefined();
  });
});

describe('windowsShortcut', () => {
  const options = { repoRoot: 'C:\\Users\\me\\my repo', electronPath: 'C:\\Users\\me\\my repo\\node_modules\\electron\\dist\\electron.exe', nodePath: 'C:\\Program Files\\nodejs\\node.exe' };

  it('runs Electron on the repository, from the folder of the executable as Electron requires', () => {
    const shortcut = windowsShortcut(options);
    expect(shortcut.target).toBe(options.electronPath);
    expect(shortcut.workingDirectory).toBe('C:\\Users\\me\\my repo\\node_modules\\electron\\dist');
    expect(shortcut.description).toBe('Manage Claude Code sessions');
  });

  it('passes the repository and the Node path switch, each quoted for the Windows command line', () => {
    const shortcut = windowsShortcut(options);
    expect(shortcut.args).toBe([options.repoRoot, `--ai-client-node=${options.nodePath}`].map(windowsCommandLineArgument).join(' '));
    const argv = commandLineToArgv(shortcut.args);
    expect(argv).toEqual([options.repoRoot, `--ai-client-node=${options.nodePath}`]);
    expect(nodePathSwitchValue(argv)).toBe(options.nodePath);
  });

  it('carries the app AppUserModelID', () => {
    expect(WINDOWS_APP_USER_MODEL_ID).toBe('io.github.91kr7.vexel-for-claude');
    expect(windowsShortcut(options).appUserModelId).toBe(WINDOWS_APP_USER_MODEL_ID);
  });

  it('points the icon to the AppIcon ICO in the repository', () => {
    expect(windowsShortcut(options).icon).toBe('C:\\Users\\me\\my repo\\src\\desktop\\icons\\vexel-for-claude.ico');
  });

  it.skipIf(!onWindows)('the icon of the real repository exists', () => {
    expect(existsSync(windowsShortcut({ ...options, repoRoot }).icon)).toBe(true);
  });
});

describe.skipIf(!onWindows)('installWindowsShortcut', () => {
  const options = () => ({ repoRoot, electronPath: path.join(tmp, 'fake electron.exe'), nodePath: 'C:\\Program Files\\nodejs\\node.exe' });

  it('creates the target folder, writes Vexel for Claude.lnk with the shortcut fields and returns its path', async () => {
    const targetDir = path.join(tmp, 'new', 'Start Menu', 'Programs');
    const file = await installWindowsShortcut({ targetDir, ...options() });
    expect(WINDOWS_SHORTCUT_FILE).toBe('Vexel for Claude.lnk');
    expect(file).toBe(path.join(targetDir, 'Vexel for Claude.lnk'));
    const expected = windowsShortcut(options());
    const read = await readShortcut(file);
    expect(read.target.toLowerCase()).toBe(expected.target.toLowerCase());
    expect(read.args).toBe(expected.args);
    expect(read.workingDirectory).toBe(expected.workingDirectory);
    expect(read.icon.replace(/,\d+$/, '')).toBe(expected.icon);
    expect(read.description).toBe(expected.description);
    expect(read.appUserModelId).toBe(WINDOWS_APP_USER_MODEL_ID);
    expect(read.toastActivatorClsid.toUpperCase()).toBe(WINDOWS_TOAST_ACTIVATOR_CLSID);
  }, 60_000);

  it('replaces an older shortcut', async () => {
    const targetDir = path.join(tmp, 'existing');
    await mkdir(targetDir);
    await writeFile(path.join(targetDir, 'Vexel for Claude.lnk'), 'old');
    const file = await installWindowsShortcut({ targetDir, ...options() });
    expect((await stat(file)).size).toBeGreaterThan(3);
    expect((await readShortcut(file)).appUserModelId).toBe(WINDOWS_APP_USER_MODEL_ID);
  }, 60_000);

  it('removes the Electron shortcut that has the AppUserModelID of the app', async () => {
    const targetDir = path.join(tmp, 'old electron');
    const old = path.join(targetDir, WINDOWS_ELECTRON_SHORTCUT_FILE);
    await rename(await installWindowsShortcut({ targetDir, ...options() }), old);
    const file = await installWindowsShortcut({ targetDir, ...options() });
    expect(existsSync(old)).toBe(false);
    expect(existsSync(file)).toBe(true);
  }, 60_000);

  it('keeps an Electron shortcut of another app, or one it cannot read', async () => {
    const targetDir = path.join(tmp, 'other electron');
    await mkdir(targetDir);
    const old = path.join(targetDir, WINDOWS_ELECTRON_SHORTCUT_FILE);
    const script = '$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:TEST_LNK); $s.TargetPath = $env:ComSpec; $s.Save()';
    await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: { ...process.env, TEST_LNK: old }, windowsHide: true });
    await installWindowsShortcut({ targetDir, ...options() });
    expect(existsSync(old)).toBe(true);
    await writeFile(old, 'not a shortcut');
    await installWindowsShortcut({ targetDir, ...options() });
    expect(await readFile(old, 'utf8')).toBe('not a shortcut');
  }, 90_000);

  it('keeps values with quotes and $ as data, never as script', async () => {
    const targetDir = path.join(tmp, "quoted ' $(dir)");
    const weird = { ...options(), nodePath: "C:\\odd $env:TEMP ' `x` \"q\"\\node.exe" };
    const file = await installWindowsShortcut({ targetDir, ...weird });
    expect((await readShortcut(file)).args).toBe(windowsShortcut(weird).args);
  }, 60_000);

  it('rejects when Windows cannot write the shortcut', async () => {
    const targetDir = path.join(tmp, 'blocked');
    await mkdir(path.join(targetDir, 'Vexel for Claude.lnk'), { recursive: true });
    await expect(installWindowsShortcut({ targetDir, ...options() })).rejects.toThrow();
  }, 60_000);
});

// plan-windows_native/REQ-17, REQ-18: the install command writes the shortcut, never into the real Start menu here
describe.skipIf(!onWindows)('install command on Windows', () => {
  it('installs the shortcut in applicationsDir with the running Node and the repository Electron, and prints the path', async () => {
    const targetDir = path.join(tmp, 'command programs');
    const { stdout } = await run(process.execPath, ['--import', 'tsx', 'src/desktop/install-menu-entry.ts'], {
      cwd: repoRoot,
      env: { ...process.env, AI_CLIENT_APPLICATIONS_DIR: targetDir },
      timeout: 60_000,
      windowsHide: true,
    });
    const file = path.join(targetDir, 'Vexel for Claude.lnk');
    expect(stdout.trim()).toBe(`Installed ${file}`);
    const electronPath = createRequire(import.meta.url)('electron') as string;
    const read = await readShortcut(file);
    expect(read.target.toLowerCase()).toBe(electronPath.toLowerCase());
    expect(commandLineToArgv(read.args)).toEqual([repoRoot, `--ai-client-node=${process.execPath}`]);
    expect(read.appUserModelId).toBe(WINDOWS_APP_USER_MODEL_ID);
    expect(existsSync(read.icon.replace(/,\d+$/, ''))).toBe(true);
  }, 90_000);
});

describe('AppIcon ICO', () => {
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];

  async function entries(): Promise<{ width: number; height: number; bitCount: number; data: Buffer }[]> {
    const ico = await readFile(path.join(repoRoot, 'src/desktop/icons/vexel-for-claude.ico'));
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    const count = ico.readUInt16LE(4);
    return Array.from({ length: count }, (_, i) => {
      const at = 6 + i * 16;
      const size = ico.readUInt32LE(at + 8);
      const offset = ico.readUInt32LE(at + 12);
      return { width: ico[at] || 256, height: ico[at + 1] || 256, bitCount: ico.readUInt16LE(at + 6), data: ico.subarray(offset, offset + size) };
    });
  }

  it('holds the sizes 16, 20, 24, 32, 40, 48, 64, 128 and 256 px', async () => {
    const list = await entries();
    expect(list.map((e) => e.width).sort((a, b) => a - b)).toEqual(sizes);
    for (const e of list) expect(e.height).toBe(e.width);
  });

  it('every image is 32-bit with transparency', async () => {
    for (const e of await entries()) {
      if (e.data.subarray(1, 4).toString('latin1') === 'PNG') {
        expect(e.data.readUInt32BE(16)).toBe(e.width);
        expect(e.data[24]).toBe(8);
        expect(e.data[25]).toBe(6);
      } else {
        // BITMAPINFOHEADER: 32 bits per pixel, so the 4th byte of each pixel is the alpha. The rounded corner is transparent.
        expect(e.data.readUInt16LE(14)).toBe(32);
        const headerSize = e.data.readUInt32LE(0);
        expect(e.data[headerSize + 3]).toBeLessThan(255);
      }
    }
  });
});
