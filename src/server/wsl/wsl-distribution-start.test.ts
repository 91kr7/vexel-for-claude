// Unit tests of WslDistributionAccess.start, from its spec. Both the list and the runner are fakes: no distribution starts.
import { describe, expect, it } from 'vitest';
import { delay } from '../test-support.js';
import { WslDistributionAccess, type WslDistributionAccessOptions } from './wsl-distribution-access.js';
import type { WslRunner } from './wsl-distribution-list.js';

/** A stopped "Ubuntu" that `exec` may start, and a running "Alpine". */
function fakeWsl(exec: (wsl: { running: boolean }) => Promise<number>, options: WslDistributionAccessOptions = {}) {
  const wsl = { running: false };
  const calls: { args: string[]; timeoutMs: number | undefined }[] = [];
  const run: WslRunner = async (args, runOptions) => {
    calls.push({ args, timeoutMs: runOptions?.timeoutMs });
    return { stdout: Buffer.from(''), exitCode: await exec(wsl) };
  };
  const list = async () => [
    { name: 'Ubuntu', running: wsl.running, default: true },
    { name: 'Alpine', running: true, default: false },
  ];
  const access = new WslDistributionAccess({ list, run, listReuseMs: 50, ...options });
  return { access, calls, wsl };
}

const starts = async (wsl: { running: boolean }) => {
  wsl.running = true;
  return 0;
};

describe('WslDistributionAccess.start', () => {
  it('runs "true" inside a stopped distribution, once', async () => {
    const { access, calls } = fakeWsl(starts);
    await access.start('Ubuntu');
    expect(calls.map((call) => call.args)).toEqual([['--distribution', 'Ubuntu', '--exec', 'true']]);
  });

  it('resolves only once distributions() gives it as running, also past a shared list that does not', async () => {
    const { access } = fakeWsl(starts, { listReuseMs: 400 });
    expect((await access.distributions()).find((item) => item.name === 'Ubuntu')?.running).toBe(false);
    await access.start('Ubuntu');
    expect((await access.distributions()).find((item) => item.name === 'Ubuntu')?.running).toBe(true);
  });

  it('waits for a distribution that is not in the running ones at once after the command', async () => {
    const { access, wsl } = fakeWsl(async () => 0);
    let done = false;
    const starting = access.start('Ubuntu').then(() => (done = true));
    await delay(400);
    expect(done).toBe(false);
    wsl.running = true;
    await starting;
  });

  it('runs no command when it already runs', async () => {
    const { access, calls } = fakeWsl(starts);
    await access.start('Alpine');
    expect(calls).toEqual([]);
  });

  it('rejects, with no command, when the list does not hold it', async () => {
    const { access, calls } = fakeWsl(starts);
    await expect(access.start('Debian')).rejects.toThrow();
    expect(calls).toEqual([]);
  });

  it('rejects when the command ends with an error, or cannot run', async () => {
    await expect(fakeWsl(async () => 1).access.start('Ubuntu')).rejects.toThrow();
    await expect(fakeWsl(() => Promise.reject(new Error('no wsl.exe'))).access.start('Ubuntu')).rejects.toThrow('no wsl.exe');
  });

  it('rejects past startLimitMs, and gives that limit to the command', async () => {
    const { access, calls } = fakeWsl(async () => 0, { startLimitMs: 300 });
    await expect(access.start('Ubuntu')).rejects.toThrow();
    expect(calls.map((call) => call.timeoutMs)).toEqual([300]);
  });

  it('gives the command 60 s by default', async () => {
    const { access, calls } = fakeWsl(starts);
    await access.start('Ubuntu');
    expect(calls[0]?.timeoutMs).toBe(60_000);
  });
});
