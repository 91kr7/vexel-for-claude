// The environment of the session rows, plan-windows_native/REQ-80: on Windows each Claude session and fake Claude row has
// the environment of its facts, else "Windows"; on Linux and macOS no row has one. A fake reader: runs on every platform.
import { describe, expect, it, vi } from 'vitest';
import { ProcessList } from './process-list.js';
import type { ProcessFacts } from './process-reader.js';
import { claude, fakeClaude, server } from './processes-test-support.js';

const OWN = 999;

function listOf(facts: ProcessFacts[], platform: NodeJS.Platform) {
  return new ProcessList({
    reader: { readProcesses: vi.fn(async () => facts), readListeningPorts: vi.fn(async () => new Map<number, number[]>()) },
    registry: { hostedPids: () => [30, 31] },
    tracker: { get: () => undefined },
    ownPid: OWN,
    appName: 'ai-client',
    platform,
  });
}

const facts = () => [
  server(OWN),
  claude(30, OWN, 'windows-session', { cwd: 'C:\\work\\demo' }),
  claude(31, OWN, 'ubuntu-session', { cwd: '/home/me/demo', environment: 'Ubuntu' }),
  fakeClaude(40, OWN),
  fakeClaude(41, OWN, { environment: 'Debian' }),
];

describe('ProcessList environments', () => {
  it('on Windows gives each Claude session and fake Claude row its environment, "Windows" when the facts have none', async () => {
    const rows = await listOf(facts(), 'win32').list();
    const environmentOf = (pid: number) => rows.find((row) => row.pid === pid)?.environment;
    expect(environmentOf(30)).toBe('Windows');
    expect(environmentOf(31)).toBe('Ubuntu');
    expect(environmentOf(40)).toBe('Windows');
    expect(environmentOf(41)).toBe('Debian');
    expect(rows.find((row) => row.pid === 31)).toMatchObject({ kind: 'claude-session', folder: '/home/me/demo', hosted: true });
  });

  it('on Windows gives a server row no environment', async () => {
    const rows = await listOf(facts(), 'win32').list();
    expect(rows.find((row) => row.pid === OWN)).not.toHaveProperty('environment');
  });

  it.each(['linux', 'darwin'] as const)('on %s gives no row an environment', async (platform) => {
    const rows = await listOf(facts(), platform).list();
    expect(rows.length).toBe(5);
    for (const row of rows) expect(row).not.toHaveProperty('environment');
  });
});
