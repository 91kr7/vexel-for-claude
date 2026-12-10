// Tests of plan-windows_native, batch desktop-launch: BackendLauncher on Windows (REQ-19, REQ-20, REQ-22).
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WindowsProcessReader } from '../server/processes/windows-process-reader.js';

type Launcher = typeof import('./backend-launcher.js');

const node = process.execPath;
let tmp: string;
let launcher: Launcher;
const pids: number[] = [];

beforeAll(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'ai-client-launcher-windows-test-'));
});

// A fresh module per test: the launcher remembers the server it started.
beforeEach(async () => {
  vi.resetModules();
  launcher = await import('./backend-launcher.js');
});

afterEach(() => {
  for (const pid of pids.splice(0)) if (isAlive(pid)) process.kill(pid, 'SIGKILL');
});

afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function freePort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as net.AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function waitFor(condition: () => boolean | Promise<boolean>, timeoutMs: number): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await condition()) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return condition();
}

const logFile = () => path.join(tmp, `backend-${Math.random().toString(36).slice(2)}.log`);

async function pidInLog(log: string): Promise<number> {
  let match: RegExpExecArray | null = null;
  await waitFor(async () => (match = /^pid (\d+)$/m.exec(await readFile(log, 'utf8').catch(() => ''))) !== null, 5000);
  if (!match) throw new Error('no pid in log');
  const pid = Number((match as RegExpExecArray)[1]);
  pids.push(pid);
  return pid;
}

/** A fake server: health check on PORT, and `onShutdown` as the handler of POST /api/server/shutdown. */
const fakeServer = (onShutdown: string, extra = '') => [
  node,
  '-e',
  `const http = require('node:http');
   console.log('pid ' + process.pid);
   console.log('launcher ' + process.env.AI_CLIENT_LAUNCHER);
   http.createServer((q, s) => {
     if (q.method === 'POST' && q.url === '/api/server/shutdown') { console.log('got shutdown'); ${onShutdown}; return; }
     if (q.url !== '/api/health') return s.writeHead(404).end();
     s.writeHead(200, { 'content-type': 'application/json' }).end('{"status":"ok"}');
   }).listen(Number(process.env.PORT), '127.0.0.1');
   ${extra}`,
];

describe.skipIf(process.platform !== 'win32')('BackendLauncher on Windows', () => {
  // plan-app_processes/REQ-19 on Windows: the marker carries the start mark WindowsProcessReader reads
  it('starts the command with AI_CLIENT_LAUNCHER=<pid>:<creation ms> of the launching process', async () => {
    const log = logFile();
    const result = await launcher.launchBackend({ rootDir: tmp, logFile: log, port: await freePort(), command: fakeServer('s.writeHead(202).end()') });
    await pidInLog(log);
    expect(result).toMatchObject({ status: 'ready', startedByApp: true });
    const match = /^launcher (\d+):(\d+)$/m.exec(await readFile(log, 'utf8'));
    expect(match?.[1]).toBe(String(process.pid));
    expect(await new WindowsProcessReader({ markerDir: tmp }).isRunning(process.pid, match![2]!)).toBe(true);
  }, 30_000);

  // plan-windows_native/REQ-19: the started server shows no console window
  it('starts the server with no visible window', async () => {
    const log = logFile();
    await launcher.launchBackend({ rootDir: tmp, logFile: log, port: await freePort(), command: fakeServer('s.writeHead(202).end()') });
    const pid = await pidInLog(log);
    const script = `
$ids = @(${pid}) + @(Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid}" | ForEach-Object { $_.ProcessId })
@($ids | ForEach-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue } | Where-Object { $_.MainWindowHandle -ne 0 }).Count`;
    const { stdout } = await promisify(execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], {
      encoding: 'utf8',
      windowsHide: true,
    });
    expect(stdout.trim()).toBe('0');
  }, 30_000);

  // plan-windows_native/REQ-20 and REQ-22: quit stops only the server the app started, through its shutdown request
  it('stopStartedBackend sends the shutdown request and resolves once the server has exited', async () => {
    const log = logFile();
    await launcher.launchBackend({
      rootDir: tmp,
      logFile: log,
      port: await freePort(),
      command: fakeServer('s.writeHead(202).end(); setTimeout(() => { console.log("exiting"); process.exit(0); }, 700)'),
    });
    const pid = await pidInLog(log);
    await launcher.stopStartedBackend(20_000);
    expect(isAlive(pid)).toBe(false);
    const text = await readFile(log, 'utf8');
    expect(text).toContain('got shutdown');
    expect(text).toContain('exiting');
  }, 30_000);

  it('ends the process at once when the shutdown request is not answered 202', async () => {
    const log = logFile();
    await launcher.launchBackend({ rootDir: tmp, logFile: log, port: await freePort(), command: fakeServer('s.writeHead(404).end()') });
    const pid = await pidInLog(log);
    const start = Date.now();
    await launcher.stopStartedBackend(20_000);
    expect(isAlive(pid)).toBe(false);
    expect(Date.now() - start).toBeLessThan(10_000);
    expect(await readFile(log, 'utf8')).toContain('got shutdown');
  }, 30_000);

  it('ends the process at once when the shutdown request gets no answer within 1 second', async () => {
    const log = logFile();
    await launcher.launchBackend({ rootDir: tmp, logFile: log, port: await freePort(), command: fakeServer('/* never answers */') });
    const pid = await pidInLog(log);
    const start = Date.now();
    await launcher.stopStartedBackend(20_000);
    const elapsed = Date.now() - start;
    expect(isAlive(pid)).toBe(false);
    expect(elapsed).toBeGreaterThanOrEqual(900);
    expect(elapsed).toBeLessThan(10_000);
  }, 30_000);

  it('ends the process after killTimeoutMs when the server accepted the shutdown but still runs', async () => {
    const log = logFile();
    await launcher.launchBackend({ rootDir: tmp, logFile: log, port: await freePort(), command: fakeServer('s.writeHead(202).end()') });
    const pid = await pidInLog(log);
    const start = Date.now();
    await launcher.stopStartedBackend(2000);
    const elapsed = Date.now() - start;
    expect(isAlive(pid)).toBe(false);
    expect(elapsed).toBeGreaterThanOrEqual(1900);
    expect(elapsed).toBeLessThan(15_000);
  }, 30_000);

  it('ends a server that is still starting', async () => {
    const log = logFile();
    const launch = launcher.launchBackend({
      rootDir: tmp,
      logFile: log,
      port: await freePort(),
      readyTimeoutMs: 20_000,
      command: [node, '-e', 'console.log("pid " + process.pid); setTimeout(() => {}, 60_000);'],
    });
    const pid = await pidInLog(log);
    const start = Date.now();
    await launcher.stopStartedBackend(20_000);
    expect(isAlive(pid)).toBe(false);
    expect(Date.now() - start).toBeLessThan(10_000);
    await Promise.race([launch, new Promise((resolve) => setTimeout(resolve, 5000))]);
  }, 30_000);
});
