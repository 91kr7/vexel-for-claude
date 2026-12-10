// WslPath: plan-windows_native/REQ-75, REQ-76.
import { describe, expect, it } from 'vitest';
import {
  WINDOWS_ENVIRONMENT,
  distributionPathOf,
  isDistributionEnvironment,
  isDistributionName,
  isLinuxAbsolutePath,
  linuxFolderForm,
  wslLocationOf,
} from './wsl-path.js';

describe('environment names', () => {
  it('names the Windows side "Windows"', () => {
    expect(WINDOWS_ENVIRONMENT).toBe('Windows');
  });

  it.each(['Ubuntu', 'Ubuntu-24.04', 'my_distro', 'a.b-c_9'])('accepts the distribution name %s', (name) => {
    expect(isDistributionName(name)).toBe(true);
  });

  it.each(['', '.', '..', 'Ubuntu Linux', 'a/b', 'a\\b', 'a:b', 'x\u0000'])('rejects the distribution name %j', (name) => {
    expect(isDistributionName(name)).toBe(false);
  });

  it('takes a valid name other than "Windows" as a distribution environment', () => {
    expect(isDistributionEnvironment('Ubuntu')).toBe(true);
    expect(isDistributionEnvironment('Windows')).toBe(false);
    expect(isDistributionEnvironment(undefined)).toBe(false);
    expect(isDistributionEnvironment('')).toBe(false);
    expect(isDistributionEnvironment('..')).toBe(false);
    expect(isDistributionEnvironment('bad name')).toBe(false);
  });
});

describe('Linux paths', () => {
  it('takes a path that starts with / and has no zero character as absolute', () => {
    expect(isLinuxAbsolutePath('/')).toBe(true);
    expect(isLinuxAbsolutePath('/home/me/demo')).toBe(true);
    expect(isLinuxAbsolutePath('home/me')).toBe(false);
    expect(isLinuxAbsolutePath('C:\\Users')).toBe(false);
    expect(isLinuxAbsolutePath('/home/\u0000x')).toBe(false);
    expect(isLinuxAbsolutePath('')).toBe(false);
  });

  it.each([
    ['/home//me/demo/', '/home/me/demo'],
    ['/home/me/./demo', '/home/me/demo'],
    ['/home/me/../you', '/home/you'],
    ['/../..', '/'],
    ['/', '/'],
    ['///', '/'],
    ['/a/b/c/..', '/a/b'],
  ])('gives the POSIX normal form of %s: %s', (input, expected) => {
    expect(linuxFolderForm(input)).toBe(expected);
  });
});

describe('wslLocationOf', () => {
  it.each([
    ['\\\\wsl.localhost\\Ubuntu\\home\\me\\demo', 'Ubuntu', '/home/me/demo'],
    ['\\\\wsl$\\Ubuntu\\home\\me\\demo', 'Ubuntu', '/home/me/demo'],
    ['\\\\wsl$\\Ubuntu', 'Ubuntu', '/'],
    ['\\\\wsl.localhost\\Ubuntu\\', 'Ubuntu', '/'],
    ['\\\\WSL.LOCALHOST\\Ubuntu\\home', 'Ubuntu', '/home'],
    ['\\\\Wsl$\\Debian\\srv', 'Debian', '/srv'],
    ['//wsl.localhost/Ubuntu/home/me/demo', 'Ubuntu', '/home/me/demo'],
    ['\\\\wsl.localhost/Ubuntu\\home//me\\.\\demo\\', 'Ubuntu', '/home/me/demo'],
    ['\\\\wsl.localhost\\Ubuntu-24.04\\home\\me\\a\\..\\b', 'Ubuntu-24.04', '/home/me/b'],
  ])('maps %s to %s and %s', (input, distribution, linuxPath) => {
    expect(wslLocationOf(input)).toEqual({ distribution, linuxPath });
  });

  it.each([
    'C:\\Users\\me',
    '/home/me',
    '\\\\server\\share\\folder',
    '\\\\wsl.localhost\\bad name\\home',
    '\\\\wsl.localhost\\..\\home',
    '\\\\wsl.localhost',
    '\\\\wsl.localhost\\',
    '',
  ])('gives undefined for %j', (input) => {
    expect(wslLocationOf(input)).toBeUndefined();
  });
});

describe('distributionPathOf', () => {
  it.each([
    ['C:\\Users\\me\\My Docs\\plan.md', '/mnt/c/Users/me/My Docs/plan.md'],
    ['C:/Users/me/plan.md', '/mnt/c/Users/me/plan.md'],
    ['D:\\', '/mnt/d'],
    ['d:\\Data\\x.txt', '/mnt/d/Data/x.txt'],
  ])('gives the mounted path of the drive path %s', (input, expected) => {
    expect(distributionPathOf(input, 'Ubuntu')).toBe(expected);
  });

  it('uses the mount root it is given', () => {
    expect(distributionPathOf('C:\\Users\\me', 'Ubuntu', '/windows')).toBe('/windows/c/Users/me');
  });

  it('gives the Linux path of a \\\\wsl.localhost or \\\\wsl$ path of the same distribution, in any letter case of the name', () => {
    expect(distributionPathOf('\\\\wsl.localhost\\Ubuntu\\home\\me\\a.txt', 'Ubuntu')).toBe('/home/me/a.txt');
    expect(distributionPathOf('\\\\wsl$\\ubuntu\\home\\me\\a.txt', 'Ubuntu')).toBe('/home/me/a.txt');
  });

  it.each(['\\\\wsl.localhost\\Debian\\home\\me\\a.txt', '\\\\server\\share\\a.txt', 'relative\\a.txt', '/home/me/a.txt'])(
    'gives undefined for %s, as wslpath fails there',
    (input) => {
      expect(distributionPathOf(input, 'Ubuntu')).toBeUndefined();
    },
  );
});
