import { realpath } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const nativeRealpath = promisify(realpath.native);

const DRIVE_PATH = /^[A-Za-z]:([\\/]|$)/;

export function isWindowsDrivePath(folder: string): boolean {
  return DRIVE_PATH.test(folder);
}

export function isAbsoluteFolder(folder: string, platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'win32' ? isWindowsDrivePath(folder) : path.isAbsolute(folder);
}

function lexicalForm(folder: string): string {
  const normalized = path.win32.normalize(`${folder.slice(0, 2).toUpperCase()}\\${folder.slice(2)}`);
  return normalized.length > 3 ? normalized.replace(/\\+$/, '') : normalized;
}

async function diskNameOf(parent: string, name: string): Promise<string | undefined> {
  const entries = await readdir(parent).catch(() => undefined);
  if (entries === undefined) return undefined;
  if (entries.includes(name)) return name;
  const lower = name.toLowerCase();
  return entries.find((entry) => entry.toLowerCase() === lower);
}

async function diskCaseOf(folder: string): Promise<string> {
  const real = await nativeRealpath(folder).catch(() => undefined);
  if (real !== undefined && real.toLowerCase() === folder.toLowerCase()) return lexicalForm(real);
  const [root = '', ...names] = folder.split('\\').filter((part, index) => index === 0 || part !== '');
  let current = `${root}\\`;
  for (const [index, name] of names.entries()) {
    const onDisk = await diskNameOf(current, name);
    if (onDisk === undefined) return path.win32.join(current, ...names.slice(index));
    current = path.win32.join(current, onDisk);
  }
  return current;
}

/** The Windows folder form of a drive-letter path; any other path is returned unchanged. */
export async function windowsFolderForm(folder: string): Promise<string> {
  if (!isWindowsDrivePath(folder)) return folder;
  return diskCaseOf(lexicalForm(folder));
}
