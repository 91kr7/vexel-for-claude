import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { mkdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tempDir, waitFor } from '../test-support.js';
import { MacProcessReader, runTool } from './mac-process-reader.js';
import type { ProcessFacts } from './process-reader.js';

// Linux and macOS only: the fake tools are shell scripts, stopped by a POSIX signal.
const onWindows = process.platform === 'win32';

// Unit tests of MacProcessReader, plan-macos_support/REQ-10, REQ-11, REQ-12: a fake `ps` and `lsof` for the rules
// on any platform, the real tools on macOS only.
const PS = '/bin/ps';
const LSOF = '/usr/sbin/lsof';
const OWN_UID = process.getuid?.() ?? 501;
const START = 1_764_583_200;
const dirs: string[] = [];
const children: ChildProcess[] = [];
const servers: net.Server[] = [];

afterEach(async () => {
  for (const child of children.splice(0)) if (child.pid !== undefined && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  for (const server of servers.splice(0)) await new Promise((resolve) => server.close(resolve));
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

interface FakeMacProcess {
  pid: number;
  ppid?: number;
  uid?: number;
  state?: string;
  /** Start time in epoch seconds. */
  start?: number;
  /** The argument line that `ps` shows. */
  command?: string;
  /** The `comm` column, default the first word of `command`. */
  comm?: string;
  /** `hidden` → macOS shows no environment for it. */
  env?: Record<string, string> | 'hidden';
  /** The argument line at the second read, when it changed in between. */
  laterCommand?: string;
  /** Ended before the second read. */
  endsBeforeSecondRead?: boolean;
  cwd?: string;
  /** `lsof` names of its TCP sockets in LISTEN state, e.g. `127.0.0.1:3000`. */
  listens?: string[];
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (value: number) => String(value).padStart(2, '0');

/** `ps -o lstart` of an epoch second, as `ps` prints it with TZ=UTC0. */
function lstart(epochSeconds: number): string {
  const date = new Date(epochSeconds * 1000);
  const time = `${two(date.getUTCHours())}:${two(date.getUTCMinutes())}:${two(date.getUTCSeconds())}`;
  return `${DAYS[date.getUTCDay()]} ${MONTHS[date.getUTCMonth()]} ${String(date.getUTCDate()).padStart(2, ' ')} ${time} ${date.getUTCFullYear()}`;
}

const valueAfter = (args: string[], flag: string) => {
  const index = args.indexOf(flag);
  return index === -1 ? undefined : args[index + 1];
};

function fakePs(processes: FakeMacProcess[], args: string[]): string {
  const fields = (valueAfter(args, '-o') ?? '').split(',').map((field) => field.replace(/=$/, ''));
  const withEnv = args.includes('-E');
  const onlyPid = valueAfter(args, '-p');
  const listed = processes.filter((fake) => (onlyPid === undefined ? args.includes('-A') : String(fake.pid) === onlyPid));
  const lines: string[] = [];
  for (const fake of listed) {
    const command = fake.command ?? 'node';
    if (!withEnv && fake.endsBeforeSecondRead) continue;
    const environment = withEnv && fake.env !== 'hidden' ? Object.entries(fake.env ?? { HOME: '/Users/me' }).map(([key, value]) => `${key}=${value}`) : [];
    const columns = fields.map((field) => {
      switch (field) {
        case 'pid':
          return String(fake.pid).padStart(5);
        case 'ppid':
          return String(fake.ppid ?? 1).padStart(5);
        case 'uid':
          return String(fake.uid ?? OWN_UID).padStart(5);
        case 'state':
          return (fake.state ?? 'S').padEnd(4);
        case 'lstart':
          return lstart(fake.start ?? START);
        case 'command':
          return withEnv ? [command, ...environment].join(' ') : (fake.laterCommand ?? command);
        case 'comm':
          return fake.comm ?? command.split(' ')[0] ?? '';
        default:
          throw new Error(`the fake ps has no field ${field}`);
      }
    });
    lines.push(columns.join(' '));
  }
  return lines.length === 0 ? '' : `${lines.join('\n')}\n`;
}

function fakeLsof(processes: FakeMacProcess[], args: string[]): string {
  const pids = valueAfter(args, '-p')?.split(',').map(Number);
  const uid = valueAfter(args, '-u');
  const listed = processes.filter((fake) => (pids === undefined || pids.includes(fake.pid)) && (uid === undefined || String(fake.uid ?? OWN_UID) === uid));
  if (valueAfter(args, '-d') === 'cwd') return listed.filter((fake) => fake.cwd).map((fake) => `p${fake.pid}\nfcwd\nn${fake.cwd}\n`).join('');
  if (args.includes('-iTCP') && args.includes('-sTCP:LISTEN'))
    return listed
      .filter((fake) => fake.listens?.length)
      .map((fake) => `p${fake.pid}\n${(fake.listens ?? []).map((name, index) => `f${index + 3}\nn${name}\n`).join('')}`)
      .join('');
  throw new Error(`the fake lsof has no mode for ${args.join(' ')}`);
}

/** A runner that answers as `ps` and `lsof` would for these processes; `fail` names a tool that cannot start. */
function fakeTools(processes: FakeMacProcess[], fail: { ps?: boolean; lsof?: boolean } = {}) {
  return vi.fn(async (file: string, args: string[]) => {
    if (file === PS) {
      if (fail.ps) throw Object.assign(new Error('spawn /bin/ps ENOENT'), { code: 'ENOENT' });
      return fakePs(processes, args);
    }
    if (file === LSOF) {
      if (fail.lsof) throw Object.assign(new Error('spawn /usr/sbin/lsof ENOENT'), { code: 'ENOENT' });
      return fakeLsof(processes, args);
    }
    throw new Error(`unexpected tool ${file}`);
  });
}

const readerOf = (processes: FakeMacProcess[], fail: { ps?: boolean; lsof?: boolean } = {}) =>
  new MacProcessReader({ uid: OWN_UID, run: fakeTools(processes, fail) });

const byPid = (facts: ProcessFacts[], pid: number) => facts.find((entry) => entry.pid === pid);

describe('MacProcessReader.readProcesses with fake tools', () => {
  // spec MacProcessReader: start mark in whole epoch seconds of lstart (UTC), startedAt = mark × 1000
  it('gives pid, ppid, the start mark in epoch seconds and the start time in ms', async () => {
    const facts = await readerOf([{ pid: 42, ppid: 7, start: START, command: 'node --import tsx src/server/main.ts' }]).readProcesses();
    expect(byPid(facts, 42)).toMatchObject({ pid: 42, ppid: 7, startTicks: String(START), startedAt: START * 1000 });
  });

  it('gives a different start mark to two runs that started one second apart', async () => {
    const facts = await readerOf([
      { pid: 42, start: START },
      { pid: 43, start: START + 1 },
    ]).readProcesses();
    expect(byPid(facts, 43)?.startTicks).toBe(String(Number(byPid(facts, 42)?.startTicks) + 1));
  });

  // plan-macos_support/REQ-10: only the processes of the current user
  it('lists only the processes of the given uid', async () => {
    const facts = await readerOf([{ pid: 42 }, { pid: 43, uid: OWN_UID + 1 }]).readProcesses();
    expect(facts.map((entry) => entry.pid)).toEqual([42]);
  });

  it.skipIf(onWindows)('lists only the processes of the server user when no uid is given', async () => {
    const reader = new MacProcessReader({ run: fakeTools([{ pid: 42 }, { pid: 43, uid: OWN_UID + 1 }]) });
    expect((await reader.readProcesses()).map((entry) => entry.pid)).toEqual([42]);
  });

  it('splits the argument line at each space when it starts with the comm value', async () => {
    const [facts] = await readerOf([{ pid: 42, command: 'node --import tsx src/server/main.ts' }]).readProcesses();
    expect(facts?.argv).toEqual(['node', '--import', 'tsx', 'src/server/main.ts']);
  });

  it('keeps the spaces of argv[0] given by comm and splits only the rest', async () => {
    const electron = '/Users/me/My Apps/Electron.app/Contents/MacOS/Electron';
    const [facts] = await readerOf([{ pid: 42, comm: electron, command: `${electron} . --flag` }]).readProcesses();
    expect(facts?.argv).toEqual([electron, '.', '--flag']);
  });

  it('gives argv[0] alone when the argument line is just the comm value with spaces', async () => {
    const app = '/Applications/My App.app/Contents/MacOS/My App';
    const [facts] = await readerOf([{ pid: 42, comm: app, command: app }]).readProcesses();
    expect(facts?.argv).toEqual([app]);
  });

  it('splits the whole line at each space when it does not start with the comm value', async () => {
    const [facts] = await readerOf([{ pid: 42, comm: '/usr/local/bin/node', command: 'node worker.js --x' }]).readProcesses();
    expect(facts?.argv).toEqual(['node', 'worker.js', '--x']);
  });

  it('does not take comm as argv[0] when the line only starts with the same letters', async () => {
    const [facts] = await readerOf([{ pid: 42, comm: '/usr/bin/no', command: '/usr/bin/node a b' }]).readProcesses();
    expect(facts?.argv).toEqual(['/usr/bin/node', 'a', 'b']);
  });

  it('shows an argument with a space, after argv[0], as several arguments', async () => {
    const [facts] = await readerOf([{ pid: 42, command: 'node -e setInterval(() => {}, 1000)' }]).readProcesses();
    expect(facts?.argv).toEqual(['node', '-e', 'setInterval(()', '=>', '{},', '1000)']);
  });

  // plan-macos_support/REQ-11: the marks come from the app markers of the environment
  it('reads the four app markers from the environment after the arguments and keeps no other variable', async () => {
    const env = {
      HOME: '/Users/me',
      AI_CLIENT_SESSION_ID: 'abc-123',
      AI_CLIENT_LAUNCHER: '4242:1764583100',
      AI_CLIENT_TEST_SERVER: '1',
      AI_CLIENT_CLAUDE_CLI: '/x/test-support/fake-claude.mjs',
      SECRET_TOKEN: 'hidden',
    };
    const [facts] = await readerOf([{ pid: 42, command: 'node a.js', env }]).readProcesses();
    expect(facts?.argv).toEqual(['node', 'a.js']);
    expect(facts?.markers).toEqual({
      sessionId: 'abc-123',
      launcher: { pid: 4242, startTicks: '1764583100' },
      testServer: true,
      claudeCli: '/x/test-support/fake-claude.mjs',
    });
    expect(JSON.stringify(facts)).not.toContain('hidden');
  });

  it('keeps a space inside a variable value that is not followed by NAME=', async () => {
    const [facts] = await readerOf([{ pid: 42, env: { AI_CLIENT_CLAUDE_CLI: '/Users/me/my tools/claude', HOME: '/Users/me' } }]).readProcesses();
    expect(facts?.markers.claudeCli).toBe('/Users/me/my tools/claude');
  });

  it('gives no markers when macOS hides the environment of the process', async () => {
    const [facts] = await readerOf([{ pid: 42, command: '/usr/libexec/agent --x', env: 'hidden' }]).readProcesses();
    expect(facts?.pid).toBe(42);
    expect(facts?.markers).toEqual({ testServer: false });
  });

  it('skips a process that ends or changes its arguments between the two ps reads', async () => {
    const facts = await readerOf([
      { pid: 41, command: 'node a.js', endsBeforeSecondRead: true },
      { pid: 42, command: 'node b.js' },
      { pid: 43, command: 'node c.js', laterCommand: 'node d.js', env: { AI_CLIENT_SESSION_ID: 's-43' } },
    ]).readProcesses();
    expect(facts.map((entry) => entry.pid)).toEqual([42]);
  });

  it('gives the folder of lsof and the name of its package.json', async () => {
    const app = await tempDir('ai-client-mac-cwd-');
    dirs.push(app);
    await writeFile(path.join(app, 'package.json'), JSON.stringify({ name: 'ai-client', version: '1.0.0' }));
    const [facts] = await readerOf([{ pid: 42, cwd: app }]).readProcesses();
    expect(facts?.cwd).toBe(app);
    expect(facts?.cwdPackageName).toBe('ai-client');
  });

  it.each([
    ['no package.json', undefined],
    ['a package.json with no name', JSON.stringify({ version: '1.0.0' })],
  ])('gives the folder and no package name with %s', async (_, packageJson) => {
    const folder = await tempDir('ai-client-mac-cwd-');
    dirs.push(folder);
    if (packageJson !== undefined) await writeFile(path.join(folder, 'package.json'), packageJson);
    const [facts] = await readerOf([{ pid: 42, cwd: folder }]).readProcesses();
    expect(facts?.cwd).toBe(folder);
    expect(facts?.cwdPackageName).toBeUndefined();
  });

  it('gives no folder for a process that lsof does not report', async () => {
    const facts = await readerOf([{ pid: 42, cwd: '/Users/me/project' }, { pid: 43 }]).readProcesses();
    expect(byPid(facts, 42)?.cwd).toBe('/Users/me/project');
    expect(byPid(facts, 43)?.cwd).toBeUndefined();
  });

  it('gives the processes with no folder when lsof cannot start', async () => {
    const facts = await readerOf([{ pid: 42, cwd: '/Users/me/project' }], { lsof: true }).readProcesses();
    expect(facts.map((entry) => entry.pid)).toEqual([42]);
    expect(facts[0]?.cwd).toBeUndefined();
  });

  it('rejects when ps cannot start', async () => {
    await expect(readerOf([{ pid: 42 }], { ps: true }).readProcesses()).rejects.toThrow();
  });

  // spec MacProcessReader: it reads only when called, and runs only /bin/ps and /usr/sbin/lsof
  it('runs no tool until called, then only /bin/ps and /usr/sbin/lsof', async () => {
    const run = fakeTools([{ pid: 42, cwd: '/Users/me', listens: ['*:4001'] }]);
    const reader = new MacProcessReader({ uid: OWN_UID, run });
    expect(run).not.toHaveBeenCalled();
    await reader.readProcesses();
    await reader.readListeningPorts([42]);
    await reader.isRunning(42, String(START));
    expect(new Set(run.mock.calls.map(([file]) => file))).toEqual(new Set([PS, LSOF]));
  });
});

describe('MacProcessReader.readListeningPorts with fake tools', () => {
  // plan-macos_support/REQ-11: the port of a server row
  it('gives the IPv4 and IPv6 listening ports of each pid, sorted and once each', async () => {
    const ports = await readerOf([
      { pid: 42, listens: ['127.0.0.1:4001', '[::1]:3000', '*:3100', '127.0.0.1:3000'] },
      { pid: 43, listens: ['[::]:5555'] },
    ]).readListeningPorts([42, 43]);
    expect(ports.get(42)).toEqual([3000, 3100, 4001]);
    expect(ports.get(43)).toEqual([5555]);
  });

  it('gives no entry for a pid with no listening socket', async () => {
    const ports = await readerOf([{ pid: 42, listens: ['127.0.0.1:4001'] }, { pid: 43 }]).readListeningPorts([42, 43]);
    expect(ports.has(43)).toBe(false);
  });

  it('gives an empty map and runs no tool for no pids', async () => {
    const run = fakeTools([{ pid: 42, listens: ['127.0.0.1:4001'] }]);
    const ports = await new MacProcessReader({ uid: OWN_UID, run }).readListeningPorts([]);
    expect(ports.size).toBe(0);
    expect(run).not.toHaveBeenCalled();
  });

  it('gives an empty map when lsof cannot start', async () => {
    const ports = await readerOf([{ pid: 42, listens: ['127.0.0.1:4001'] }], { lsof: true }).readListeningPorts([42]);
    expect(ports.size).toBe(0);
  });
});

// plan-macos_support/REQ-12: Terminate checks that the PID still names the listed process run
describe('MacProcessReader.isRunning with fake tools', () => {
  it('is true for the same pid and start mark', async () => {
    expect(await readerOf([{ pid: 40, start: START }]).isRunning(40, String(START))).toBe(true);
  });

  it('is false when the pid now names another process run', async () => {
    expect(await readerOf([{ pid: 40, start: START + 5 }]).isRunning(40, String(START))).toBe(false);
  });

  it('is false when the pid no longer exists', async () => {
    expect(await readerOf([{ pid: 41, start: START }]).isRunning(40, String(START))).toBe(false);
  });

  it('is false for a zombie', async () => {
    expect(await readerOf([{ pid: 40, start: START, state: 'Z' }]).isRunning(40, String(START))).toBe(false);
  });

  it.each([0, -1, 1.5, Number.NaN])('is false for the invalid pid %s', async (pid) => {
    expect(await readerOf([{ pid: 40, start: START }]).isRunning(pid, String(START))).toBe(false);
  });

  it('is false when ps cannot start', async () => {
    expect(await readerOf([{ pid: 40, start: START }], { ps: true }).isRunning(40, String(START))).toBe(false);
  });
});

describe('runTool', () => {
  it('gives the standard output of the tool', async () => {
    expect(await runTool(process.execPath, ['-e', 'process.stdout.write("out")'])).toBe('out');
  });

  it('runs the tool with LC_ALL=en_US.UTF-8 and TZ=UTC0', async () => {
    const output = await runTool(process.execPath, ['-e', 'process.stdout.write(JSON.stringify([process.env.LC_ALL, process.env.TZ]))']);
    expect(JSON.parse(output)).toEqual(['en_US.UTF-8', 'UTC0']);
  });

  it('passes the arguments with no shell', async () => {
    expect(await runTool(process.execPath, ['-e', 'process.stdout.write(process.argv[1])', '$HOME; echo x'])).toBe('$HOME; echo x');
  });

  it('still gives the output when the tool exits with a non-zero code', async () => {
    expect(await runTool(process.execPath, ['-e', 'process.stdout.write("partial"); process.exitCode = 1'])).toBe('partial');
  });

  it('rejects when the tool cannot start', async () => {
    await expect(runTool('/nonexistent/ai-client-tool', [])).rejects.toThrow();
  });

  it.skipIf(onWindows)('rejects when the tool is stopped by a signal', async () => {
    await expect(runTool(process.execPath, ['-e', 'process.kill(process.pid, "SIGKILL")'])).rejects.toThrow();
  });
});

/** The start mark of a live pid as the spec defines it: `ps -o lstart` in UTC, whole epoch seconds. */
function startMarkOf(pid: number): string {
  const text = execFileSync(PS, ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C', TZ: 'UTC0' } });
  return String(Math.floor(Date.parse(`${text.trim()} UTC`) / 1000));
}

const IDLE = 'setInterval(()=>{},1000)';

async function listed(reader: MacProcessReader, pid: number, lastArg: string): Promise<ProcessFacts> {
  let found: ProcessFacts | undefined;
  const deadline = Date.now() + 8000;
  while (!found && Date.now() < deadline) {
    found = (await reader.readProcesses()).find((entry) => entry.pid === pid && entry.argv.at(-1) === lastArg);
    if (!found) await new Promise((resolve) => setTimeout(resolve, 50));
  }
  if (!found) throw new Error(`pid ${pid} is not listed with its arguments`);
  return found;
}

// The real ps and lsof exist only on macOS (plan-macos_support, "Linux-only tests" rule applied the other way round).
describe.runIf(process.platform === 'darwin')('MacProcessReader on the real macOS tools', () => {
  // plan-macos_support/REQ-10, REQ-11
  it('lists the own process with its parent, start mark, start time and folder', async () => {
    const own = byPid(await new MacProcessReader().readProcesses(), process.pid);
    const mark = startMarkOf(process.pid);
    expect(own).toMatchObject({ pid: process.pid, ppid: process.ppid, startTicks: mark, startedAt: Number(mark) * 1000 });
    expect(own?.cwd).toBe(await realpath(process.cwd()));
    expect(own?.cwdPackageName).toBe('ai-client');
  });

  it('reads the arguments, folder, package name and markers of a child started with them', async () => {
    const folder = await realpath(await tempDir('ai-client-mac-child-'));
    dirs.push(folder);
    await writeFile(path.join(folder, 'package.json'), JSON.stringify({ name: 'mac-fixture' }));
    const env = {
      ...process.env,
      AI_CLIENT_SESSION_ID: 'mac-1',
      AI_CLIENT_TEST_SERVER: '1',
      AI_CLIENT_LAUNCHER: '7:8',
      AI_CLIENT_CLAUDE_CLI: '/x/test-support/fake-claude.mjs',
    };
    const child = spawn(process.execPath, ['-e', IDLE, 'last-arg'], { cwd: folder, env, stdio: 'ignore' });
    children.push(child);
    await waitFor(() => child.pid !== undefined, 'the child starts');
    const facts = await listed(new MacProcessReader(), child.pid as number, 'last-arg');
    expect(facts).toMatchObject({ ppid: process.pid, argv: [process.execPath, '-e', IDLE, 'last-arg'], cwd: folder, cwdPackageName: 'mac-fixture' });
    expect(facts.startTicks).toBe(startMarkOf(child.pid as number));
    expect(facts.markers).toEqual({ sessionId: 'mac-1', testServer: true, launcher: { pid: 7, startTicks: '8' }, claudeCli: '/x/test-support/fake-claude.mjs' });
  });

  it('keeps the spaces of an executable path and splits the other arguments at spaces', async () => {
    const folder = await realpath(await tempDir('ai-client-mac-argv-'));
    dirs.push(folder);
    await mkdir(path.join(folder, 'dir with space'));
    const executable = path.join(folder, 'dir with space', 'my node');
    await symlink(process.execPath, executable);
    const child = spawn(executable, ['-e', 'setInterval(() => {}, 1000)', 'end'], { stdio: 'ignore' });
    children.push(child);
    await waitFor(() => child.pid !== undefined, 'the child starts');
    const facts = await listed(new MacProcessReader(), child.pid as number, 'end');
    expect(facts.argv).toEqual([executable, '-e', 'setInterval(()', '=>', '{},', '1000)', 'end']);
  });

  it('gives the IPv4 and IPv6 ports this process listens on, sorted and once each', async () => {
    const listen = (port: number, host: string) =>
      new Promise<number>((resolve, reject) => {
        const server = net.createServer();
        servers.push(server);
        server.once('error', reject);
        server.listen(port, host, () => resolve((server.address() as net.AddressInfo).port));
      });
    const first = await listen(0, '127.0.0.1');
    await listen(first, '::1');
    const second = await listen(0, '::1');
    const ports = await new MacProcessReader().readListeningPorts([process.pid]);
    expect(ports.get(process.pid)).toEqual([first, second].sort((a, b) => a - b));
  });

  // plan-macos_support/REQ-12
  it('isRunning is true for a live process with its own start mark, false with another mark', async () => {
    const reader = new MacProcessReader();
    const mark = startMarkOf(process.pid);
    expect(await reader.isRunning(process.pid, mark)).toBe(true);
    expect(await reader.isRunning(process.pid, String(Number(mark) - 1))).toBe(false);
  });

  it('isRunning is false once the process has ended', async () => {
    const child = spawn(process.execPath, ['-e', IDLE], { stdio: 'ignore' });
    children.push(child);
    await waitFor(() => child.pid !== undefined, 'the child starts');
    const mark = startMarkOf(child.pid as number);
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGKILL');
    await exited;
    expect(await new MacProcessReader().isRunning(child.pid as number, mark)).toBe(false);
  });

  it('isRunning is false for a zombie', async () => {
    const parent = spawn('/bin/sh', ['-c', 'sleep 0 & echo $!; exec sleep 30'], { stdio: ['ignore', 'pipe', 'ignore'] });
    children.push(parent);
    let output = '';
    parent.stdout?.on('data', (data) => (output += String(data)));
    await waitFor(() => /\d+\n/.test(output), 'the zombie pid is printed');
    const zombie = Number(output.trim());
    const stateOf = () => execFileSync(PS, ['-o', 'state=', '-p', String(zombie)], { encoding: 'utf8' }).trim();
    await waitFor(() => stateOf().startsWith('Z'), 'the child is a zombie');
    expect(await new MacProcessReader().isRunning(zombie, startMarkOf(zombie))).toBe(false);
  });
});
