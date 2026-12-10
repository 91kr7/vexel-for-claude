// WslHookRelay: plan-windows_native/REQ-69, REQ-86.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type RelayProcess, WslHookRelay } from './wsl-hook-relay.js';

class FakeRelay extends EventEmitter implements RelayProcess {
  readonly stdout = new PassThrough();
  killed = false;
  constructor(readonly args: string[]) {
    super();
  }
  kill(): void {
    this.killed = true;
  }
  /** Ends the process as if `wsl.exe` closed. */
  end(): void {
    this.emit('close');
  }
}

function setup(options: { keepAlive?: (distribution: string) => Promise<boolean>; restartDelayMs?: number } = {}) {
  const processes: FakeRelay[] = [];
  const delivered: [string, unknown][] = [];
  const relay = new WslHookRelay({
    relayDir: '/tmp/ai-client-hosted-x',
    deliver: (sessionId, event) => delivered.push([sessionId, event]),
    spawn: (args) => {
      const process = new FakeRelay(args);
      processes.push(process);
      return process;
    },
    ...options,
  });
  return { relay, processes, delivered };
}

const frame = (name: string, body: string) => `${name} ${Buffer.byteLength(body)}\n${body}`;
const event = (name: string) => JSON.stringify({ hook_event_name: name, session_id: 'cc' });
const tick = () => new Promise((resolve) => setImmediate(resolve));

afterEach(() => {
  vi.useRealTimers();
});

describe('WslHookRelay', () => {
  it('ensure starts one wsl.exe relay of the distribution with sh -c and the relay folder', () => {
    const { relay, processes } = setup();
    expect(relay.isRunning('Ubuntu')).toBe(false);
    relay.ensure('Ubuntu');
    expect(processes).toHaveLength(1);
    const args = processes[0]!.args;
    expect(args.slice(0, 5)).toEqual(['--distribution', 'Ubuntu', '--exec', 'sh', '-c']);
    expect(args.slice(6)).toEqual(['sh', '/tmp/ai-client-hosted-x']);
    expect(relay.isRunning('Ubuntu')).toBe(true);
  });

  it('ensure starts nothing while the relay of that distribution runs, and one relay per distribution', () => {
    const { relay, processes } = setup();
    relay.ensure('Ubuntu');
    relay.ensure('Ubuntu');
    relay.ensure('Debian');
    expect(processes.map((process) => process.args[1])).toEqual(['Ubuntu', 'Debian']);
  });

  it('delivers each framed event to its session, in order', async () => {
    const { relay, processes, delivered } = setup();
    relay.ensure('Ubuntu');
    processes[0]!.stdout.write(frame('1700000000000000001.42.sess-a.event', event('UserPromptSubmit')) + frame('1700000000000000002.43.sess-b.event', event('Stop')));
    await tick();
    expect(delivered).toEqual([
      ['sess-a', { hook_event_name: 'UserPromptSubmit', session_id: 'cc' }],
      ['sess-b', { hook_event_name: 'Stop', session_id: 'cc' }],
    ]);
  });

  it('waits for the rest of a frame split across chunks, also inside a multi-byte character', async () => {
    const { relay, processes, delivered } = setup();
    relay.ensure('Ubuntu');
    const body = JSON.stringify({ hook_event_name: 'Notification', message: 'caffè ✓' });
    const bytes = Buffer.from(frame('1700000000000000001.1.s.event', body));
    const cut = bytes.indexOf(Buffer.from('✓')) + 1;
    processes[0]!.stdout.write(bytes.subarray(0, 10));
    await tick();
    processes[0]!.stdout.write(bytes.subarray(10, cut));
    await tick();
    expect(delivered).toEqual([]);
    processes[0]!.stdout.write(bytes.subarray(cut));
    await tick();
    expect(delivered).toEqual([['s', JSON.parse(body)]]);
  });

  it('skips empty lines, malformed lines, other file names and bodies that are not hook events, and goes on', async () => {
    const { relay, processes, delivered } = setup();
    relay.ensure('Ubuntu');
    processes[0]!.stdout.write(
      [
        '\n',
        'garbage line\n',
        frame('notes.txt', event('Stop')),
        frame('1700000000000000001.1.s.event', 'not json'),
        frame('1700000000000000001.1.s.event', JSON.stringify({ other: 1 })),
        frame('1700000000000000001.1.s.event', JSON.stringify({ hook_event_name: 5 })),
        '\n',
        frame('1700000000000000002.1.good.event', event('Stop')),
      ].join(''),
    );
    await tick();
    expect(delivered).toEqual([['good', { hook_event_name: 'Stop', session_id: 'cc' }]]);
  });

  it('a relay that ends asks keepAlive after the delay, and starts again when it answers true', async () => {
    vi.useFakeTimers();
    const keepAlive = vi.fn(async () => true);
    const { relay, processes } = setup({ keepAlive, restartDelayMs: 500 });
    relay.ensure('Ubuntu');
    processes[0]!.end();
    expect(relay.isRunning('Ubuntu')).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(keepAlive).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(keepAlive).toHaveBeenCalledWith('Ubuntu');
    expect(processes).toHaveLength(2);
    expect(processes[1]!.args[1]).toBe('Ubuntu');
  });

  it('a relay that ends starts no new one when keepAlive answers false', async () => {
    vi.useFakeTimers();
    const keepAlive = vi.fn(async () => false);
    const { relay, processes } = setup({ keepAlive, restartDelayMs: 100 });
    relay.ensure('Ubuntu');
    processes[0]!.emit('error');
    await vi.advanceTimersByTimeAsync(1000);
    expect(keepAlive).toHaveBeenCalledWith('Ubuntu');
    expect(processes).toHaveLength(1);
    expect(relay.isRunning('Ubuntu')).toBe(false);
  });

  it('by default a relay that ends is not started again', async () => {
    vi.useFakeTimers();
    const { relay, processes } = setup();
    relay.ensure('Ubuntu');
    processes[0]!.end();
    await vi.advanceTimersByTimeAsync(5000);
    expect(processes).toHaveLength(1);
  });

  it('stop ends every relay process, and no relay starts later, not even by keepAlive', async () => {
    vi.useFakeTimers();
    const keepAlive = vi.fn(async () => true);
    const { relay, processes } = setup({ keepAlive, restartDelayMs: 100 });
    relay.ensure('Ubuntu');
    relay.ensure('Debian');
    relay.stop();
    expect(processes.every((process) => process.killed)).toBe(true);
    for (const process of processes) process.end();
    await vi.advanceTimersByTimeAsync(1000);
    relay.ensure('Ubuntu');
    expect(processes).toHaveLength(2);
    expect(relay.isRunning('Ubuntu')).toBe(false);
  });
});

describe.runIf(process.platform !== 'win32')('the relay script, run by a POSIX shell', () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it('prints each event file as "<name> <bytes>" and its content, oldest name first, and removes it', async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'ai-client-wsl-relay-'));
    const relayDir = dir;
    const delivered: [string, unknown][] = [];
    const relay = new WslHookRelay({
      relayDir,
      deliver: (sessionId, hookEvent) => delivered.push([sessionId, hookEvent]),
      // Runs the relay script locally: `sh -c <script> sh <relayDir>` are the arguments after `--exec`.
      spawn: (args) => {
        return spawn(args[3]!, args.slice(4), { stdio: ['pipe', 'pipe', 'ignore'] });
      },
    });
    try {
      spawnSync('mkdir', ['-p', `${relayDir}/events`]);
      writeFileSync(`${relayDir}/events/1700000000000000002.10.second.event`, event('Stop'));
      writeFileSync(`${relayDir}/events/1700000000000000001.10.first.event`, JSON.stringify({ hook_event_name: 'UserPromptSubmit', text: 'à' }));
      relay.ensure('Local');
      const deadline = Date.now() + 10_000;
      while (delivered.length < 2 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      expect(delivered).toEqual([
        ['first', { hook_event_name: 'UserPromptSubmit', text: 'à' }],
        ['second', { hook_event_name: 'Stop', session_id: 'cc' }],
      ]);
      expect(readdirSync(`${relayDir}/events`)).toEqual([]);
    } finally {
      relay.stop();
    }
  });
});
