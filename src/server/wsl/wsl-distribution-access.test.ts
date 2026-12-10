// Unit tests of WslDistributionAccess (module wsl): plan-windows_native/REQ-58, REQ-59.
import { describe, expect, it } from 'vitest';
import { delay } from '../test-support.js';
import { waitAtMost, WslDistributionAccess, wslWindowsPath } from './wsl-distribution-access.js';
import type { WslDistribution, WslRunner } from './wsl-distribution-list.js';

const UBUNTU: WslDistribution = { name: 'Ubuntu', running: true, default: true };
const DEBIAN: WslDistribution = { name: 'Debian', running: false, default: false };
const ALPINE: WslDistribution = { name: 'Alpine', running: true, default: false };

/** A WslRunner that answers `--exec` commands with the given home per distribution and records every call. */
function homeRunner(homes: Record<string, string | { stdout: string; exitCode: number }>) {
  const calls: string[][] = [];
  const run: WslRunner = async (args, options) => {
    calls.push([...args, ...(options?.timeoutMs !== undefined ? [`timeout=${options.timeoutMs}`] : [])]);
    const distribution = args[args.indexOf('--distribution') + 1] ?? '';
    const answer = homes[distribution];
    if (answer === undefined) return { stdout: Buffer.from(''), exitCode: 1 };
    const { stdout, exitCode } = typeof answer === 'string' ? { stdout: `${answer}\n`, exitCode: 0 } : answer;
    return { stdout: Buffer.from(stdout, 'utf8'), exitCode };
  };
  return { run, calls };
}

const execCalls = (calls: string[][]) => calls.filter((args) => args.includes('--exec'));

describe('wslWindowsPath', () => {
  it('turns a Linux path of a distribution into its \\\\wsl.localhost path', () => {
    expect(wslWindowsPath('Ubuntu', '/home/me/.claude')).toBe('\\\\wsl.localhost\\Ubuntu\\home\\me\\.claude');
  });

  it('turns each run of "/" into one "\\" and drops a trailing one', () => {
    expect(wslWindowsPath('Ubuntu', '//proc///')).toBe('\\\\wsl.localhost\\Ubuntu\\proc');
  });
});

describe('waitAtMost', () => {
  it('gives the value of a promise that settles in time', async () => {
    expect(await waitAtMost(Promise.resolve(7), 1000)).toBe(7);
  });

  it('gives undefined when the promise takes longer than the limit', async () => {
    expect(await waitAtMost(delay(500).then(() => 7), 20)).toBeUndefined();
  });
});

describe('WslDistributionAccess.run', () => {
  it('runs the command with wsl.exe --distribution <d> --exec and gives the output as UTF-8 text', async () => {
    const calls: string[][] = [];
    const access = new WslDistributionAccess({
      list: async () => [UBUNTU],
      run: async (args) => {
        calls.push(args);
        return { stdout: Buffer.from('caffè\n', 'utf8'), exitCode: 3 };
      },
    });
    expect(await access.run('Ubuntu', ['echo', 'caffè'])).toEqual({ stdout: 'caffè\n', exitCode: 3 });
    expect(calls).toHaveLength(1);
    const args = calls[0]!;
    expect(args.slice(args.indexOf('--distribution'), args.indexOf('--distribution') + 2)).toEqual(['--distribution', 'Ubuntu']);
    expect(args.slice(args.indexOf('--exec'))).toEqual(['--exec', 'echo', 'caffè']);
  });

  it('passes the time limit to the runner', async () => {
    const { run, calls } = homeRunner({ Ubuntu: '/home/me' });
    await new WslDistributionAccess({ list: async () => [UBUNTU], run }).run('Ubuntu', ['true'], { timeoutMs: 1234 });
    expect(calls[0]).toContain('timeout=1234');
  });

  it('rejects as the runner does', async () => {
    const access = new WslDistributionAccess({ list: async () => [UBUNTU], run: async () => Promise.reject(new Error('cannot start')) });
    await expect(access.run('Ubuntu', ['true'])).rejects.toThrow('cannot start');
  });
});

describe('WslDistributionAccess.home and claudeDir', () => {
  it('gives the HOME of the default user of the distribution', async () => {
    const { run } = homeRunner({ Ubuntu: '/home/me' });
    expect(await new WslDistributionAccess({ list: async () => [UBUNTU], run }).home('Ubuntu')).toBe('/home/me');
  });

  it('keeps a home found once: a later call runs no command', async () => {
    const { run, calls } = homeRunner({ Ubuntu: '/home/me' });
    const access = new WslDistributionAccess({ list: async () => [UBUNTU], run });
    await access.home('Ubuntu');
    await access.home('Ubuntu');
    await access.claudeDir('Ubuntu');
    expect(execCalls(calls)).toHaveLength(1);
  });

  it('rejects when the command fails', async () => {
    const { run } = homeRunner({ Ubuntu: { stdout: '/home/me\n', exitCode: 1 } });
    await expect(new WslDistributionAccess({ list: async () => [UBUNTU], run }).home('Ubuntu')).rejects.toThrow();
  });

  it('rejects when the output is not a path that starts with "/"', async () => {
    const { run } = homeRunner({ Ubuntu: 'home/me' });
    await expect(new WslDistributionAccess({ list: async () => [UBUNTU], run }).home('Ubuntu')).rejects.toThrow();
  });

  it('gives the Claude Code folder of the distribution as a \\\\wsl.localhost path', async () => {
    const { run } = homeRunner({ Ubuntu: '/home/me' });
    expect(await new WslDistributionAccess({ list: async () => [UBUNTU], run }).claudeDir('Ubuntu')).toBe('\\\\wsl.localhost\\Ubuntu\\home\\me\\.claude');
  });
});

describe('WslDistributionAccess.runningClaudeFolders', () => {
  // plan-windows_native/REQ-58, REQ-59
  it('gives one entry per running distribution, in list order, with its Claude Code folder and process table', async () => {
    const { run } = homeRunner({ Ubuntu: '/home/me', Alpine: '/root', Debian: '/home/deb' });
    const access = new WslDistributionAccess({ list: async () => [UBUNTU, DEBIAN, ALPINE], run });
    expect(await access.runningClaudeFolders()).toEqual([
      { distribution: 'Ubuntu', claudeDir: '\\\\wsl.localhost\\Ubuntu\\home\\me\\.claude', procDir: '\\\\wsl.localhost\\Ubuntu\\proc' },
      { distribution: 'Alpine', claudeDir: '\\\\wsl.localhost\\Alpine\\root\\.claude', procDir: '\\\\wsl.localhost\\Alpine\\proc' },
    ]);
  });

  // plan-windows_native/REQ-59: a command in a stopped distribution would start it
  it('runs no command in a stopped distribution', async () => {
    const { run, calls } = homeRunner({ Ubuntu: '/home/me', Debian: '/home/deb' });
    await new WslDistributionAccess({ list: async () => [UBUNTU, DEBIAN], run }).runningClaudeFolders();
    expect(execCalls(calls).some((args) => args.includes('Debian'))).toBe(false);
  });

  it('leaves out a distribution whose home cannot be found', async () => {
    const { run } = homeRunner({ Alpine: '/root' });
    const folders = await new WslDistributionAccess({ list: async () => [UBUNTU, ALPINE], run }).runningClaudeFolders();
    expect(folders.map((f) => f.distribution)).toEqual(['Alpine']);
  });

  // plan-windows_native/REQ-66
  it('gives no entry when there is no distribution', async () => {
    const { run } = homeRunner({});
    expect(await new WslDistributionAccess({ list: async () => [], run }).runningClaudeFolders()).toEqual([]);
  });
});

describe('WslDistributionAccess.distributions', () => {
  it('shares one list between calls within the reuse time', async () => {
    let lists = 0;
    const access = new WslDistributionAccess({ list: async () => (lists++, [UBUNTU]), listReuseMs: 10_000 });
    await Promise.all([access.distributions(), access.distributions()]);
    await access.distributions();
    expect(lists).toBe(1);
  });

  it('starts a new list after the reuse time', async () => {
    let lists = 0;
    const access = new WslDistributionAccess({ list: async () => (lists++, [UBUNTU]), listReuseMs: 20 });
    await access.distributions();
    await delay(60);
    await access.distributions();
    expect(lists).toBe(2);
  });

  it('gives a copy: changing the result changes no later result', async () => {
    const access = new WslDistributionAccess({ list: async () => [{ ...UBUNTU }], listReuseMs: 10_000 });
    const first = await access.distributions();
    first.pop();
    first.push({ ...DEBIAN });
    expect(await access.distributions()).toEqual([UBUNTU]);
  });

  it('gives [] the first time a list is slower than the limit, and its result serves the next call', async () => {
    const access = new WslDistributionAccess({
      list: () => delay(150).then(() => [UBUNTU]),
      listLimitMs: 20,
      listReuseMs: 0,
    });
    expect(await access.distributions()).toEqual([]);
    await delay(250);
    const next = await access.distributions();
    expect(next).toEqual([UBUNTU]);
  });

  it('gives the previous list when a later list is slower than the limit', async () => {
    let call = 0;
    const access = new WslDistributionAccess({
      list: () => (++call === 1 ? Promise.resolve([UBUNTU]) : delay(300).then(() => [UBUNTU, ALPINE])),
      listLimitMs: 30,
      listReuseMs: 0,
    });
    expect(await access.distributions()).toEqual([UBUNTU]);
    await delay(5);
    expect(await access.distributions()).toEqual([UBUNTU]);
  });

  it('gives the previous list when a list fails, and [] when the first one fails', async () => {
    let call = 0;
    const access = new WslDistributionAccess({
      list: () => (++call === 2 ? Promise.resolve([UBUNTU]) : Promise.reject(new Error('wsl.exe failed'))),
      listReuseMs: 0,
    });
    expect(await access.distributions()).toEqual([]);
    await delay(5);
    expect(await access.distributions()).toEqual([UBUNTU]);
    await delay(5);
    expect(await access.distributions()).toEqual([UBUNTU]);
  });
});
