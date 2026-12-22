import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installMacAppBundle } from './mac-app-bundle.js';
import { applicationsDir, installMenuEntry, installWindowsShortcut, windowsShortcut } from './menu-entry.js';
import { brandWindowsExecutable } from './windows-executable.js';

const electronPath: string = createRequire(import.meta.url)('electron');

const options = {
  targetDir: applicationsDir(process.env),
  repoRoot: path.resolve(fileURLToPath(new URL('../..', import.meta.url))),
  electronPath,
  nodePath: process.execPath,
};
if (process.platform === 'win32') await brandWindowsExecutable({ electronPath, iconPath: windowsShortcut(options).icon });
const install =
  process.platform === 'darwin' ? installMacAppBundle : process.platform === 'win32' ? installWindowsShortcut : installMenuEntry;
const file = await install(options);
console.log(`Installed ${file}`);
