import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tempDir, waitFor } from '../test-support.js';
import { ProcessReader, type ProcessFacts } from './process-reader.js';
import type { ProcessMarkerRecord } from './windows-process-markers.js';
import { WindowsProcessReader, runWindowsTool, splitWindowsCommandLine } from './windows-process-reader.js';

// Tests of the WindowsProcessReader spec, plan-windows_native/REQ-13, REQ-14, REQ-16.
// The tool runner is faked where the output is the system's; the real reads run on Windows only.
const onWindows = process.platform === 'win32';

describe('splitWindowsCommandLine', () => {
  it.each([
    ['a quoted program name with blanks, then plain arguments', '"C:\\Program Files\\nodejs\\node.exe" --import tsx src\\server\\main.ts', ['C:\\Program Files\\nodejs\\node.exe', '--import', 'tsx', 'src\\server\\main.ts']],
    ['an unquoted program name ends at the first blank', 'C:\\nodejs\\node.exe x', ['C:\\nodejs\\node.exe', 'x']],
    ['backslashes are plain in the program name, also before its closing quote', '"C:\\dir\\" arg', ['C:\\dir\\', 'arg']],
    ['blanks split outside quotes, several blanks and tabs count as one', 'a.exe  x\ty   z', ['a.exe', 'x', 'y', 'z']],
    ['quotes keep blanks inside one argument', 'a.exe "a b" c', ['a.exe', 'a b', 'c']],
    ['quotes can open in the middle of an argument', 'a.exe --name="a b"c', ['a.exe', '--name=a bc']],
    ['backslashes not before a quote are literal', 'a.exe a\\\\b C:\\x\\', ['a.exe', 'a\\\\b', 'C:\\x\\']],
    ['2n backslashes before a quote give n backslashes and the quote opens', 'a.exe a\\\\\\\\"b c"', ['a.exe', 'a\\\\b c']],
    ['2n backslashes before a quote give n backslashes and the quote closes', 'a.exe "C:\\dir\\\\" next', ['a.exe', 'C:\\dir\\', 'next']],
    ['2n+1 backslashes before a quote give n backslashes and a literal quote', 'a.exe a\\\\\\"b', ['a.exe', 'a\\"b']],
    ['one backslash before a quote gives a literal quote', 'a.exe \\"x\\"', ['a.exe', '"x"']],
    ['"" inside quotes is a literal quote', 'a.exe "a""b"', ['a.exe', 'a"b']],
    ['"" alone is an empty argument', 'a.exe "" x', ['a.exe', '', 'x']],
  ])('%s', (_name, text, expected) => {
    expect(splitWindowsCommandLine(text)).toEqual(expected);
  });
});

describe('runWindowsTool', () => {
  it('gives the standard output, also with a non-zero exit code', async () => {
    expect(await runWindowsTool(process.execPath, ['-e', 'process.stdout.write("out"); process.exit(3)'])).toBe('out');
  });

  it('rejects when the tool cannot start', async () => {
    await expect(runWindowsTool(path.join(await tempDir(), 'missing-tool.exe'), [])).rejects.toThrow();
  });
});

describe('WindowsProcessReader with a faked tool', () => {
  const V4 = [
    'Connessioni attive',
    '',
    '  Proto  Indirizzo locale          Indirizzo esterno        Stato           PID',
    '  TCP    0.0.0.0:5000           0.0.0.0:0              IN ASCOLTO       1234',
    '  TCP    127.0.0.1:4002         0.0.0.0:0              LISTENING       1234',
    '  TCP    127.0.0.1:51000        127.0.0.1:4002         ESTABLISHED     1234',
    '  TCP    0.0.0.0:6000           0.0.0.0:0              LISTENING       999',
  ].join('\r\n');
  const V6 = [
    'Active Connections',
    '',
    '  Proto  Local Address          Foreign Address        State           PID',
    '  TCP    [::]:5001              [::]:0                 LISTENING       1234',
    '  TCP    [::1]:5000             [::]:0                 LISTENING       1234',
    '  TCP    [::1]:52000            [::1]:5001             ESTABLISHED     1234',
  ].join('\r\n');
  /** netstat as Windows answers it: `-p TCP` gives the IPv4 rows, `-p TCPv6` the IPv6 rows. */
  const netstat = async (_file: string, args: string[]) => {
    const protocol = args[args.indexOf('-p') + 1];
    if (args.indexOf('-p') < 0) return `${V4}\r\n${V6}`;
    return protocol?.toUpperCase() === 'TCPV6' ? V6 : V4;
  };

  it('plan-windows_native/REQ-13 gives the listening IPv4 and IPv6 ports of each pid, sorted, whatever the state word', async () => {
    const reader = new WindowsProcessReader({ markerDir: 'unused', run: netstat });
    const ports = await reader.readListeningPorts([1234, 555]);
    expect(ports.get(1234)).toEqual([4002, 5000, 5001]);
    expect(ports.has(555)).toBe(false);
    expect(ports.has(999)).toBe(false);
  });

  it('a failing netstat gives no entry', async () => {
    const reader = new WindowsProcessReader({ markerDir: 'unused', run: async () => Promise.reject(new Error('no tool')) });
    expect((await reader.readListeningPorts([1234])).size).toBe(0);
  });

  it('a failing PowerShell run makes readProcesses reject', async () => {
    const reader = new WindowsProcessReader({ markerDir: path.join(await tempDir(), 'none'), run: async () => Promise.reject(new Error('no tool')) });
    await expect(reader.readProcesses()).rejects.toThrow();
  });

  it('a failing query makes isRunning false', async () => {
    const reader = new WindowsProcessReader({ markerDir: 'unused', run: async () => Promise.reject(new Error('no tool')) });
    expect(await reader.isRunning(1234, '1700000000000')).toBe(false);
  });
});

describe.runIf(onWindows)('WindowsProcessReader on the real system', () => {
  const ARGS = ['-e', 'setInterval(() => {}, 1000)', 'an argument with blanks', 'a "quoted" word', 'C:\\trailing\\'];
  let markerDir: string;
  let packageDir: string;
  let child: ChildProcess;
  let late: ChildProcess;
  let spawnedFrom: number;
  let spawnedTo: number;
  let facts: ProcessFacts[];
  const children: ChildProcess[] = [];

  const run = (args: string[]) => {
    const started = spawn(process.execPath, args, { stdio: 'ignore', windowsHide: true });
    children.push(started);
    return started;
  };
  const factOf = (pid: number | undefined) => facts.find((fact) => fact.pid === pid);
  const writeRecord = (value: ProcessMarkerRecord) => writeFile(path.join(markerDir, `${value.pid}.json`), JSON.stringify(value));

  beforeAll(async () => {
    const root = await tempDir('ai-client-win-reader-');
    markerDir = path.join(root, 'processes');
    packageDir = path.join(root, 'pkg');
    await mkdir(markerDir);
    await mkdir(packageDir);
    await writeFile(path.join(packageDir, 'package.json'), JSON.stringify({ name: 'pkg-x' }));
    spawnedFrom = Date.now();
    child = run(ARGS);
    late = run(['-e', 'setInterval(() => {}, 1000)']);
    spawnedTo = Date.now();
    // Written after the child started: it counts for the child.
    await writeRecord({ pid: child.pid!, writtenAt: Date.now() + 1000, cwd: packageDir, markers: { testServer: false, sessionId: 's-9' } });
    // Written before the process started: a leftover of an earlier run of the same pid.
    await writeRecord({ pid: late.pid!, writtenAt: spawnedFrom - 60_000, cwd: packageDir, markers: { testServer: true, sessionId: 'old' } });
    facts = await new WindowsProcessReader({ markerDir }).readProcesses();
  }, 60_000);

  afterAll(async () => {
    for (const started of children) started.kill();
    await waitFor(() => children.every((started) => started.exitCode !== null || started.signalCode !== null), 'children end', 10_000);
  }, 20_000);

  it('plan-windows_native/REQ-13 lists the current process and its child with pid and parent', () => {
    expect(factOf(process.pid)?.ppid).toBe(process.ppid);
    expect(factOf(child.pid)?.ppid).toBe(process.pid);
  });

  it('gives the creation time in epoch ms, as a number and as text', () => {
    const fact = factOf(child.pid)!;
    expect(fact.startTicks).toMatch(/^\d+$/);
    expect(fact.startTicks).toBe(String(fact.startedAt));
    expect(fact.startedAt).toBeGreaterThanOrEqual(spawnedFrom - 2000);
    expect(fact.startedAt).toBeLessThanOrEqual(spawnedTo + 2000);
  });

  it('splits the command line into the arguments the process got', () => {
    const argv = factOf(child.pid)!.argv;
    expect(argv[0]?.toLowerCase()).toMatch(/node\.exe$/);
    expect(argv.slice(1)).toEqual(ARGS);
  });

  it('plan-windows_native/REQ-14 takes folder, package name and markers from a record written after the start', () => {
    const fact = factOf(child.pid)!;
    expect(fact.cwd).toBe(packageDir);
    expect(fact.cwdPackageName).toBe('pkg-x');
    expect(fact.markers).toEqual({ testServer: false, sessionId: 's-9' });
  });

  it('plan-windows_native/REQ-14 ignores a record written before the process started', () => {
    const fact = factOf(late.pid)!;
    expect(fact).toBeDefined();
    expect(fact.cwd).toBeUndefined();
    expect(fact.cwdPackageName).toBeUndefined();
    expect(fact.markers).toEqual({ testServer: false });
  });

  it('a process with no record has no folder and no markers', () => {
    const fact = factOf(process.pid)!;
    expect(fact.cwd).toBeUndefined();
    expect(fact.markers).toEqual({ testServer: false });
  });

  it('plan-windows_native/REQ-16 lists no process of another Windows user', () => {
    const systemPids = ['services.exe', 'lsass.exe', 'wininit.exe', 'smss.exe']
      .flatMap((image) => execFileSync('tasklist', ['/fo', 'csv', '/nh', '/fi', `IMAGENAME eq ${image}`], { encoding: 'utf8', windowsHide: true }).split(/\r?\n/))
      .map((line) => Number(/^"[^"]*","(\d+)"/.exec(line)?.[1]))
      .filter((pid) => Number.isInteger(pid));
    expect(systemPids.length).toBeGreaterThan(0);
    const listed = new Set(facts.map((fact) => fact.pid));
    expect(listed.has(4)).toBe(false);
    for (const pid of systemPids) expect(listed.has(pid)).toBe(false);
  });

  it('isRunning is true for the pid and its start time, false for another start time and after the end', async () => {
    const reader = new WindowsProcessReader({ markerDir });
    const ticks = factOf(late.pid)!.startTicks;
    expect(await reader.isRunning(late.pid!, ticks)).toBe(true);
    expect(await reader.isRunning(late.pid!, String(Number(ticks) + 1))).toBe(false);
    late.kill();
    await waitFor(() => late.exitCode !== null || late.signalCode !== null, 'late child end', 10_000);
    expect(await reader.isRunning(late.pid!, ticks)).toBe(false);
  }, 30_000);

  it('plan-windows_native/REQ-13 gives the IPv4 and IPv6 ports the process listens on, not its connected sockets', async () => {
    const listen = (host: string) =>
      new Promise<net.Server>((resolve, reject) => {
        const listener = net.createServer((socket) => socket.end());
        listener.once('error', reject);
        listener.listen(0, host, () => resolve(listener));
      });
    const v4 = await listen('127.0.0.1');
    const v6 = await listen('::1').catch(() => undefined);
    const client = net.connect((v4.address() as net.AddressInfo).port, '127.0.0.1');
    await new Promise((resolve) => client.once('connect', resolve));
    try {
      const expected = [v4, v6].flatMap((listener) => (listener ? [(listener.address() as net.AddressInfo).port] : [])).sort((a, b) => a - b);
      const ports = await new WindowsProcessReader({ markerDir }).readListeningPorts([process.pid]);
      expect(ports.get(process.pid)).toEqual(expected);
      expect(ports.get(process.pid)).not.toContain(client.localPort);
    } finally {
      client.destroy();
      v4.close();
      v6?.close();
    }
  }, 30_000);

  it('plan-windows_native/REQ-13 ProcessReader with no procDir gives the Windows facts, with the marker files of markerDir', async () => {
    const fact = (await new ProcessReader({ markerDir }).readProcesses()).find((entry) => entry.pid === child.pid);
    expect(fact?.cwd).toBe(packageDir);
    expect(fact?.markers.sessionId).toBe('s-9');
    expect(fact?.startTicks).toMatch(/^\d+$/);
  }, 30_000);
});
