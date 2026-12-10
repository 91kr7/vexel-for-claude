// The login of a distribution for the usage limits, plan-windows_native/REQ-83: on Windows with no Windows login, the token
// of the default running distribution, then of the other running ones by name; a stopped one is never read. The
// distributions are faked with temp folders: no real ~/.claude is read, and the tests run on every platform.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readAccessToken } from './claude-credentials-token.js';
import { PlanLimitsReader } from './plan-limits-reader.js';
import { tempDir } from './test-support.js';
import type { WslDistribution } from './wsl/wsl-distribution-list.js';

// The file of a distribution is read as a Windows path (\\wsl.localhost): the tests that find a token there run on Windows only.
const onWindows = process.platform === 'win32';
const dirs: string[] = [];
const credentials = (accessToken: string) => JSON.stringify({ claudeAiOauth: { accessToken, refreshToken: 'fake-refresh' } });

async function folderWith(token?: string): Promise<string> {
  const dir = await tempDir('ai-client-wsl-credentials-');
  dirs.push(dir);
  if (token !== undefined) await writeFile(path.join(dir, '.credentials.json'), credentials(token));
  return dir;
}

/** Fake distributions: name → Claude Code folder (`undefined` → its home cannot be read). */
function fakeWsl(list: WslDistribution[], folders: Record<string, string | undefined>) {
  return {
    distributions: vi.fn(async () => list),
    claudeDir: vi.fn(async (name: string) => {
      const folder = folders[name];
      if (folder === undefined) throw new Error(`no home in ${name}`);
      return folder;
    }),
  };
}
const distribution = (name: string, running: boolean, isDefault = false): WslDistribution => ({ name, running, default: isDefault });

afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe('readAccessToken with distributions (Windows)', () => {
  it('the Windows login wins: no distribution is read', async () => {
    const windows = await folderWith('fake-windows-token');
    const wsl = fakeWsl([distribution('Ubuntu', true, true)], { Ubuntu: await folderWith('fake-ubuntu-token') });
    expect(await readAccessToken(windows, { platform: 'win32', wsl })).toBe('fake-windows-token');
    expect(wsl.claudeDir).not.toHaveBeenCalled();
  });

  it.runIf(onWindows)('without a Windows login, the login of the default running distribution', async () => {
    const wsl = fakeWsl([distribution('Alpine', true), distribution('Ubuntu', true, true)], {
      Alpine: await folderWith('fake-alpine-token'),
      Ubuntu: await folderWith('fake-ubuntu-token'),
    });
    expect(await readAccessToken(await folderWith(), { platform: 'win32', wsl })).toBe('fake-ubuntu-token');
  });

  it.runIf(onWindows)('a default distribution with no login: the first other running distribution with a login, in name order', async () => {
    const wsl = fakeWsl([distribution('Ubuntu', true, true), distribution('Zeta', true), distribution('Debian', true), distribution('Alpine', true)], {
      Ubuntu: await folderWith(),
      Zeta: await folderWith('fake-zeta-token'),
      Debian: await folderWith('fake-debian-token'),
      Alpine: await folderWith(),
    });
    expect(await readAccessToken(await folderWith(), { platform: 'win32', wsl })).toBe('fake-debian-token');
  });

  it('a stopped distribution is never read, the default one included', async () => {
    const wsl = fakeWsl([distribution('Ubuntu', false, true), distribution('Debian', false)], {
      Ubuntu: await folderWith('fake-ubuntu-token'),
      Debian: await folderWith('fake-debian-token'),
    });
    expect(await readAccessToken(await folderWith(), { platform: 'win32', wsl })).toBeUndefined();
    expect(wsl.claudeDir).not.toHaveBeenCalled();
  });

  it.runIf(onWindows)('a distribution whose home or file cannot be read is skipped', async () => {
    const broken = await folderWith();
    await mkdir(path.join(broken, '.credentials.json'));
    const wsl = fakeWsl([distribution('Ubuntu', true, true), distribution('Alpine', true), distribution('Debian', true)], {
      Ubuntu: undefined,
      Alpine: broken,
      Debian: await folderWith('fake-debian-token'),
    });
    expect(await readAccessToken(await folderWith(), { platform: 'win32', wsl })).toBe('fake-debian-token');
  });

  it('no running distribution with a login gives undefined, and a failed list too', async () => {
    const none = fakeWsl([distribution('Ubuntu', true, true)], { Ubuntu: await folderWith() });
    expect(await readAccessToken(await folderWith(), { platform: 'win32', wsl: none })).toBeUndefined();
    const failing = { distributions: vi.fn(async () => Promise.reject(new Error('wsl.exe failed'))), claudeDir: vi.fn() };
    expect(await readAccessToken(await folderWith(), { platform: 'win32', wsl: failing })).toBeUndefined();
  });

  it.runIf(onWindows)('a Windows file with no valid token counts as no login', async () => {
    const windows = await folderWith();
    await writeFile(path.join(windows, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: '' } }));
    const wsl = fakeWsl([distribution('Ubuntu', true, true)], { Ubuntu: await folderWith('fake-ubuntu-token') });
    expect(await readAccessToken(windows, { platform: 'win32', wsl })).toBe('fake-ubuntu-token');
  });

  it.each(['linux', 'darwin'] as const)('on %s the distributions are never read', async (platform) => {
    const wsl = fakeWsl([distribution('Ubuntu', true, true)], { Ubuntu: await folderWith('fake-ubuntu-token') });
    const readKeychain = vi.fn(async () => undefined);
    expect(await readAccessToken(await folderWith(), { platform, wsl, readKeychain })).toBeUndefined();
    expect(wsl.distributions).not.toHaveBeenCalled();
    expect(wsl.claudeDir).not.toHaveBeenCalled();
  });

  it('never writes the file of the distribution', async () => {
    const ubuntu = await folderWith('fake-ubuntu-token');
    const wsl = fakeWsl([distribution('Ubuntu', true, true)], { Ubuntu: ubuntu });
    const { readFile } = await import('node:fs/promises');
    const before = await readFile(path.join(ubuntu, '.credentials.json'), 'utf8');
    await readAccessToken(await folderWith(), { platform: 'win32', wsl });
    expect(await readFile(path.join(ubuntu, '.credentials.json'), 'utf8')).toBe(before);
  });
});

// PlanLimitsReader reads the platform of the server: the distribution login applies on Windows only.
describe.runIf(process.platform === 'win32')('PlanLimitsReader with the login of a distribution (Windows)', () => {
  it('calls the usage endpoint with the token of the distribution when Windows has no login', async () => {
    const wsl = fakeWsl([distribution('Ubuntu', true, true)], { Ubuntu: await folderWith('fake-ubuntu-token') });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ five_hour: { utilization: 12, resets_at: '2026-12-09T20:00:00Z' } }), { status: 200 }));
    await new PlanLimitsReader({ claudeDir: await folderWith(), fetch: fetchMock as unknown as typeof fetch, wsl }).read();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer fake-ubuntu-token');
  });

  it('gives unavailable with no request when no distribution has a login', async () => {
    const wsl = fakeWsl([distribution('Ubuntu', true, true)], { Ubuntu: await folderWith() });
    const fetchMock = vi.fn();
    expect(await new PlanLimitsReader({ claudeDir: await folderWith(), fetch: fetchMock as unknown as typeof fetch, wsl }).read()).toEqual({ status: 'unavailable' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
