// Unit tests of the GitEnvironment spec, plan-windows_native/REQ-79. The distribution is faked: these run on every platform.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import type { WslCommandResult } from '../wsl/wsl-distribution-access.js';
import { distributionGitFolders, gitTargetOf, LOCAL_GIT_FOLDERS } from './git-environment.js';
import { GitRunner } from './git-runner.js';

const fakeWsl = (answer: (distribution: string, command: string[]) => Promise<WslCommandResult>) => ({ run: vi.fn(answer) });
const okWsl = () => fakeWsl(async () => ({ stdout: '', exitCode: 0 }) as WslCommandResult);
const fakeRunner = () => ({ run: vi.fn(async () => ''), runCapped: vi.fn(async () => ({ output: '', truncated: false })) });

describe('distributionGitFolders', () => {
  it('uses the POSIX path rules', () => {
    expect(distributionGitFolders(okWsl(), 'Ubuntu').path).toBe(path.posix);
  });

  it('reads a folder under /mnt/<letter> as the Windows drive path', () => {
    const folders = distributionGitFolders(okWsl(), 'Ubuntu');
    expect(folders.readable('/mnt/c/x')).toBe('C:\\x');
    expect(folders.readable('/mnt/d/work/demo')).toBe('D:\\work\\demo');
  });

  it('reads any other Linux path through \\\\wsl.localhost of the distribution', () => {
    expect(distributionGitFolders(okWsl(), 'Ubuntu').readable('/home/me')).toBe('\\\\wsl.localhost\\Ubuntu\\home\\me');
    expect(distributionGitFolders(okWsl(), 'Debian').readable('/tmp/demo')).toBe('\\\\wsl.localhost\\Debian\\tmp\\demo');
  });

  it('realFolder asks the distribution and gives the physical Linux path in folder form', async () => {
    const wsl = fakeWsl(async () => ({ stdout: '/home/me/real-demo\n', exitCode: 0 }) as WslCommandResult);
    expect(await distributionGitFolders(wsl, 'Ubuntu').realFolder('/home/me/demo')).toBe('/home/me/real-demo');
    expect(wsl.run).toHaveBeenCalledTimes(1);
    const [distribution, command] = wsl.run.mock.calls[0]!;
    expect(distribution).toBe('Ubuntu');
    expect(command).toContain('/home/me/demo');
  });

  it('realFolder gives undefined when the command fails', async () => {
    const wsl = fakeWsl(async () => ({ stdout: '', exitCode: 1 }) as WslCommandResult);
    expect(await distributionGitFolders(wsl, 'Ubuntu').realFolder('/home/me/missing')).toBeUndefined();
  });

  it('realFolder gives undefined when the distribution cannot be reached', async () => {
    const wsl = fakeWsl(async () => Promise.reject(new Error('wsl.exe failed')));
    expect(await distributionGitFolders(wsl, 'Ubuntu').realFolder('/home/me/demo')).toBeUndefined();
  });

  it('realFolder gives undefined when the answer is not an absolute Linux path', async () => {
    const wsl = fakeWsl(async () => ({ stdout: 'not a path\n', exitCode: 0 }) as WslCommandResult);
    expect(await distributionGitFolders(wsl, 'Ubuntu').realFolder('/home/me/demo')).toBeUndefined();
  });
});

describe('LOCAL_GIT_FOLDERS', () => {
  let dir: string;

  beforeAll(async () => {
    dir = await tempDir('ai-client-git-folders-');
    await mkdir(path.join(dir, 'folder'));
    await writeFile(path.join(dir, 'file.txt'), 'x');
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('uses the platform path rules and reads a folder as it is', () => {
    expect(LOCAL_GIT_FOLDERS.path).toBe(path);
    expect(LOCAL_GIT_FOLDERS.readable(path.join(dir, 'folder'))).toBe(path.join(dir, 'folder'));
  });

  it('realFolder gives a folder of the machine, and undefined for a file or a missing path', async () => {
    const real = await LOCAL_GIT_FOLDERS.realFolder(path.join(dir, 'folder'));
    expect(real).toBeDefined();
    expect(path.basename(real!)).toBe('folder');
    expect(await LOCAL_GIT_FOLDERS.realFolder(path.join(dir, 'file.txt'))).toBeUndefined();
    expect(await LOCAL_GIT_FOLDERS.realFolder(path.join(dir, 'missing'))).toBeUndefined();
  });

  it.runIf(process.platform === 'win32')('realFolder gives the Windows folder form on Windows', async () => {
    const real = await LOCAL_GIT_FOLDERS.realFolder(path.join(dir, 'folder').replaceAll('\\', '/').toLowerCase());
    expect(real).toMatch(/^[A-Z]:\\/);
    expect(real).not.toContain('/');
  });
});

describe('gitTargetOf', () => {
  const local = path.resolve('some', 'project');

  describe('with options.wsl (Windows backend)', () => {
    it('a distribution: the Linux folder form of the path, the runner of that distribution and its folders', () => {
      const runner = fakeRunner();
      const ubuntuRunner = fakeRunner();
      const distributionRunner = vi.fn(() => ubuntuRunner);
      const target = gitTargetOf(runner, { wsl: okWsl(), distributionRunner }, '/home/me/demo/', 'Ubuntu');
      if ('error' in target) throw new Error(target.error);
      expect(target.folder).toBe('/home/me/demo');
      expect(target.runner).toBe(ubuntuRunner);
      expect(distributionRunner).toHaveBeenCalledWith('Ubuntu');
      expect(target.folders.path).toBe(path.posix);
      expect(target.folders.readable('/home/me/demo')).toBe('\\\\wsl.localhost\\Ubuntu\\home\\me\\demo');
    });

    it('a distribution without distributionRunner gets a GitRunner by default', () => {
      const target = gitTargetOf(fakeRunner(), { wsl: okWsl() }, '/home/me/demo', 'Ubuntu');
      if ('error' in target) throw new Error(target.error);
      expect(target.runner).toBeInstanceOf(GitRunner);
    });

    it('an invalid distribution name gives invalid_environment', () => {
      expect(gitTargetOf(fakeRunner(), { wsl: okWsl() }, '/home/me/demo', 'bad name')).toEqual({ error: 'invalid_environment' });
      expect(gitTargetOf(fakeRunner(), { wsl: okWsl() }, '/home/me/demo', '')).toEqual({ error: 'invalid_environment' });
    });

    it('a distribution with a missing or non-Linux path gives invalid_path', () => {
      expect(gitTargetOf(fakeRunner(), { wsl: okWsl() }, undefined, 'Ubuntu')).toEqual({ error: 'invalid_path' });
      expect(gitTargetOf(fakeRunner(), { wsl: okWsl() }, 'relative/demo', 'Ubuntu')).toEqual({ error: 'invalid_path' });
      expect(gitTargetOf(fakeRunner(), { wsl: okWsl() }, 'C:\\work\\demo', 'Ubuntu')).toEqual({ error: 'invalid_path' });
    });

    it('no environment, or "Windows": a folder of the server machine with the given runner', () => {
      const runner = fakeRunner();
      for (const environment of [undefined, 'Windows']) {
        const target = gitTargetOf(runner, { wsl: okWsl() }, local, environment);
        if ('error' in target) throw new Error(target.error);
        expect(target).toEqual({ folder: path.resolve(local), runner, folders: LOCAL_GIT_FOLDERS });
      }
    });
  });

  describe('without options.wsl (Linux, macOS, the Linux app under WSL)', () => {
    it('ignores the environment: the folder of the server machine and the given runner', () => {
      const runner = fakeRunner();
      const distributionRunner = vi.fn(() => fakeRunner());
      for (const environment of [undefined, 'Windows', 'Ubuntu', 'bad name']) {
        const target = gitTargetOf(runner, { distributionRunner }, local, environment);
        expect(target).toEqual({ folder: path.resolve(local), runner, folders: LOCAL_GIT_FOLDERS });
      }
      expect(distributionRunner).not.toHaveBeenCalled();
    });

    it('a missing or relative path gives invalid_path', () => {
      expect(gitTargetOf(fakeRunner(), {}, undefined, undefined)).toEqual({ error: 'invalid_path' });
      expect(gitTargetOf(fakeRunner(), {}, 'relative/demo', 'Ubuntu')).toEqual({ error: 'invalid_path' });
    });
  });
});
