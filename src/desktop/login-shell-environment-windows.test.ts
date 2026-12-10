// Tests of plan-windows_native, batch desktop-launch: LoginShellEnvironment.readWindowsPathEnvironment (REQ-23).
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { readWindowsPathEnvironment, type WindowsPathRunner } from './login-shell-environment.js';

/** A runner that answers with the registry values the way the PowerShell probe prints them. */
const registry = (machine: string, user: string): WindowsPathRunner => async () => JSON.stringify({ machine, user });

const pathKeys = (env: NodeJS.ProcessEnv) => Object.keys(env).filter((name) => name.toUpperCase() === 'PATH');

describe('readWindowsPathEnvironment', () => {
  const base = { Path: 'C:\\old', USERPROFILE: 'C:\\Users\\me', ComSpec: 'C:\\Windows\\system32\\cmd.exe' };

  it('sets PATH to the system Path, then the user Path, and keeps the other variables', async () => {
    const env = await readWindowsPathEnvironment({ env: base, run: registry('C:\\Windows\\system32;C:\\Windows', 'C:\\Users\\me\\tools;C:\\Users\\me\\.local\\bin') });
    expect(env).toEqual({ ...base, Path: 'C:\\Windows\\system32;C:\\Windows;C:\\Users\\me\\tools;C:\\Users\\me\\.local\\bin' });
  });

  it('leaves out an empty part', async () => {
    expect((await readWindowsPathEnvironment({ env: base, run: registry('C:\\Windows', '') })).Path).toBe('C:\\Windows');
    expect((await readWindowsPathEnvironment({ env: base, run: registry('', 'C:\\Users\\me\\tools') })).Path).toBe('C:\\Users\\me\\tools');
  });

  it('keeps the environment unchanged when both values are empty', async () => {
    expect(await readWindowsPathEnvironment({ env: base, run: registry('', '') })).toEqual(base);
  });

  it('keeps the name of the PATH variable the environment already uses', async () => {
    const env = await readWindowsPathEnvironment({ env: { PATH: 'C:\\old', HOME: 'h' }, run: registry('C:\\sys', 'C:\\usr') });
    expect(env).toEqual({ PATH: 'C:\\sys;C:\\usr', HOME: 'h' });
  });

  it('holds one PATH variable only when the environment has several spellings', async () => {
    const env = await readWindowsPathEnvironment({ env: { Path: 'a', PATH: 'b', path: 'c', X: '1' }, run: registry('C:\\sys', 'C:\\usr') });
    const keys = pathKeys(env);
    expect(keys).toHaveLength(1);
    expect(['Path', 'PATH', 'path']).toContain(keys[0]);
    expect(env[keys[0]!]).toBe('C:\\sys;C:\\usr');
    expect(env.X).toBe('1');
  });

  it('names the variable Path when the environment has none', async () => {
    const env = await readWindowsPathEnvironment({ env: { X: '1' }, run: registry('C:\\sys', '') });
    expect(env).toEqual({ X: '1', Path: 'C:\\sys' });
  });

  it('keeps any character of the values', async () => {
    const odd = 'C:\\Tools é ü;C:\\Program Files (x86)\\a&b;C:\\100%';
    expect((await readWindowsPathEnvironment({ env: base, run: registry('C:\\Windows', odd) })).Path).toBe(`C:\\Windows;${odd}`);
  });

  it('keeps the environment unchanged when the run fails', async () => {
    const env = await readWindowsPathEnvironment({ env: base, run: async () => Promise.reject(new Error('no powershell')) });
    expect(env).toEqual(base);
  });

  it.each(['', 'not json', '42', 'null', '{"machine": 3, "user": null}'])('keeps the environment unchanged on output %j', async (output) => {
    expect(await readWindowsPathEnvironment({ env: base, run: async () => output })).toEqual(base);
  });

  it('keeps the environment unchanged when the timeout passes, and does not wait longer', async () => {
    const start = Date.now();
    const env = await readWindowsPathEnvironment({ env: base, timeoutMs: 200, run: () => new Promise(() => {}) });
    expect(env).toEqual(base);
    expect(Date.now() - start).toBeLessThan(2000);
  });

  it('gives the runner the timeout, 3 s by default', async () => {
    const seen: number[] = [];
    const run: WindowsPathRunner = async (_file, _args, timeoutMs) => {
      seen.push(timeoutMs);
      return JSON.stringify({ machine: 'C:\\sys', user: '' });
    };
    await readWindowsPathEnvironment({ env: base, run });
    await readWindowsPathEnvironment({ env: base, run, timeoutMs: 1234 });
    expect(seen).toEqual([3000, 1234]);
  });

  it('runs Windows PowerShell', async () => {
    let file = '';
    await readWindowsPathEnvironment({ env: { ...base, SystemRoot: 'C:\\Windows' }, run: async (f) => ((file = f), JSON.stringify({ machine: 'C:\\sys', user: '' })) });
    expect(file.toLowerCase()).toMatch(/\\windowspowershell\\v1\.0\\powershell\.exe$/);
  });

  it('defaults the environment to the app environment', async () => {
    const env = await readWindowsPathEnvironment({ run: async () => 'invalid' });
    expect(env).toEqual(process.env);
  });
});

/** The registry value as `reg query` prints it, with its %VARIABLES% expanded from this process. */
function regPath(key: string): string {
  let out: string;
  try {
    out = execFileSync('reg', ['query', key, '/v', 'Path'], { encoding: 'utf8', windowsHide: true });
  } catch {
    return '';
  }
  const match = /^\s*Path\s+REG_(?:EXPAND_)?SZ\s+(.*)$/im.exec(out);
  const value = match?.[1]?.trimEnd() ?? '';
  const lookup = new Map(Object.entries(process.env).map(([k, v]) => [k.toUpperCase(), v]));
  return value.replace(/%([^%]+)%/g, (whole, name: string) => lookup.get(name.toUpperCase()) ?? whole);
}

// plan-windows_native/REQ-23: the PATH of a new terminal, read from the real registry
describe.skipIf(process.platform !== 'win32')('readWindowsPathEnvironment on this machine', () => {
  it('gives the system Path then the user Path of the registry, expanded', async () => {
    const machine = regPath('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment');
    const user = regPath('HKCU\\Environment');
    const base = { Path: 'C:\\nowhere', SystemRoot: process.env.SystemRoot, USERPROFILE: process.env.USERPROFILE };
    const env = await readWindowsPathEnvironment({ env: base, timeoutMs: 10_000 });
    expect(pathKeys(env)).toEqual(['Path']);
    expect(env.Path).toBe([machine, user].filter(Boolean).join(';'));
    expect(env.Path!.toLowerCase()).toContain('\\system32');
  }, 20_000);
});
