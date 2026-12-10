import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { snapshotTree, tempDir } from '../test-support.js';
import { isAbsoluteFolder, isWindowsDrivePath, windowsFolderForm } from './windows-folder-form.js';

const onWindows = process.platform === 'win32';
// A drive-letter path that exists on no disk: its segments keep their letter case on every platform.
const MISSING = 'q:/ai-client-missing-root/Some/Folder';

describe('isWindowsDrivePath', () => {
  it.each(['C:', 'c:', 'C:\\', 'd:/', 'C:\\work', 'c:/work/demo'])('true for %s', (folder) => {
    expect(isWindowsDrivePath(folder)).toBe(true);
  });

  it.each(['/home/x', '\\x', '\\\\server\\share', 'C', 'CD:\\x', 'C:work', '', 'work\\demo', '1:\\x'])('false for %j', (folder) => {
    expect(isWindowsDrivePath(folder)).toBe(false);
  });
});

describe('isAbsoluteFolder', () => {
  // plan-windows_native/REQ-8
  it.each(['C:\\', 'c:/work', 'D:'])('on Windows accepts the drive-letter path %s', (folder) => {
    expect(isAbsoluteFolder(folder, 'win32')).toBe(true);
  });

  it.each(['\\x', '\\\\server\\share', '/home/x', 'work\\demo', 'relative/dir'])('on Windows refuses %s', (folder) => {
    expect(isAbsoluteFolder(folder, 'win32')).toBe(false);
  });

  it.each(['linux', 'darwin'] as const)('on %s follows the path.isAbsolute rule', (platform) => {
    expect(isAbsoluteFolder('/home/x', platform)).toBe(true);
    expect(isAbsoluteFolder('/', platform)).toBe(true);
    expect(isAbsoluteFolder('relative/dir', platform)).toBe(false);
  });

  it.skipIf(onWindows)('on Linux and macOS a drive-letter path is not absolute', () => {
    expect(isAbsoluteFolder('C:\\work')).toBe(false);
  });

  it('defaults to the server platform', () => {
    const absolute = onWindows ? 'C:\\work' : '/home/x';
    expect(isAbsoluteFolder(absolute)).toBe(true);
    expect(isAbsoluteFolder('relative')).toBe(false);
  });
});

describe('windowsFolderForm on paths that are not drive-letter paths', () => {
  it.each(['/home/x/', '/home/x', '/', '/Users/Dev/Project', '\\\\server\\share\\x', '\\\\wsl.localhost\\Ubuntu\\home'])(
    'returns %s unchanged',
    async (folder) => {
      expect(await windowsFolderForm(folder)).toBe(folder);
    },
  );
});

// plan-windows_native/REQ-9: these paths do not exist, so the result does not depend on the disk.
describe('windowsFolderForm on drive-letter paths', () => {
  it('upper-cases the drive letter and uses backslashes only', async () => {
    expect(await windowsFolderForm(MISSING)).toBe('Q:\\ai-client-missing-root\\Some\\Folder');
  });

  it('drops the trailing backslash and repeated separators', async () => {
    expect(await windowsFolderForm('q:\\ai-client-missing-root\\\\Some//Folder\\')).toBe('Q:\\ai-client-missing-root\\Some\\Folder');
  });

  it('resolves . and .. segments', async () => {
    expect(await windowsFolderForm('q:/ai-client-missing-root/./Some/Other/../Folder')).toBe('Q:\\ai-client-missing-root\\Some\\Folder');
  });

  it.each([
    ['q:', 'Q:\\'],
    ['Q:/', 'Q:\\'],
    ['q:\\', 'Q:\\'],
  ])('a drive root %s keeps its backslash: %s', async (folder, form) => {
    expect(await windowsFolderForm(folder)).toBe(form);
  });

  it('a missing folder keeps the letter case of its segments', async () => {
    expect(await windowsFolderForm('Q:\\AI-Client-Missing\\MiXeD\\case')).toBe('Q:\\AI-Client-Missing\\MiXeD\\case');
  });

  it('the form of a form is the same text', async () => {
    const form = await windowsFolderForm(MISSING);
    expect(await windowsFolderForm(form)).toBe(form);
  });

  it('never rejects', async () => {
    await expect(windowsFolderForm('c:/\0bad')).resolves.toEqual(expect.any(String));
    await expect(windowsFolderForm('')).resolves.toBe('');
  });
});

// plan-windows_native/REQ-8, REQ-9: the letter case on disk needs a Windows file system.
describe.runIf(onWindows)('windowsFolderForm with the disk of Windows', () => {
  let root: string;

  beforeAll(async () => {
    root = await tempDir('ai-client-form-');
    await mkdir(path.join(root, 'Work', 'Demo'), { recursive: true });
  });

  /** The temp root with its drive letter in lower case and forward slashes. */
  const looseRoot = () => root.replace(/^([A-Za-z]):/, (_m, letter: string) => `${letter.toLowerCase()}:`).replaceAll('\\', '/');

  it('takes the letter case of each existing segment from the disk', async () => {
    const form = await windowsFolderForm(`${looseRoot()}/work/demo`);
    expect(form.endsWith('\\Work\\Demo')).toBe(true);
    expect(form).toBe(await windowsFolderForm(path.join(root, 'Work', 'Demo')));
  });

  it('two paths that differ only in case and slashes give the same form', async () => {
    const a = await windowsFolderForm(`${looseRoot().toUpperCase()}/WORK/DEMO/`);
    const b = await windowsFolderForm(`${looseRoot()}\\work\\demo`.replaceAll('/', '\\'));
    expect(a).toBe(b);
    expect(a).toMatch(/^[A-Z]:\\/);
    expect(a).not.toContain('/');
  });

  it('keeps the received case from the first missing segment on', async () => {
    const form = await windowsFolderForm(`${looseRoot()}/work/Missing/sub`);
    expect(form.endsWith('\\Work\\Missing\\sub')).toBe(true);
  });

  it('the form of an existing folder is stable', async () => {
    const form = await windowsFolderForm(`${looseRoot()}/work/demo`);
    expect(await windowsFolderForm(form)).toBe(form);
  });

  it('only reads the disk: it creates nothing', async () => {
    const before = await snapshotTree(root);
    await windowsFolderForm(`${looseRoot()}/work/new-folder/deeper`);
    expect(await snapshotTree(root)).toEqual(before);
    expect(existsSync(path.join(root, 'Work', 'new-folder'))).toBe(false);
  });

  it('a drive root of the disk gives the upper-case letter and a backslash', async () => {
    const letter = root[0] ?? 'C';
    expect(await windowsFolderForm(`${letter.toLowerCase()}:`)).toBe(`${letter.toUpperCase()}:\\`);
  });
});
