import { type ChildProcess, execFile, execFileSync, spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 4001;
const DEFAULT_READY_TIMEOUT_MS = 15_000;
const HEALTH_TIMEOUT_MS = 1_000;
const POLL_INTERVAL_MS = 100;
const OUTPUT_LINE_COUNT = 20;
const DEFAULT_KILL_TIMEOUT_MS = 10_000;
// The Windows-only route of the server's ServerShutdownRoute.
const SHUTDOWN_PATH = '/api/server/shutdown';
// Same name and `<pid>:<startTicks>` format as the server's process reader.
const LAUNCHER_VARIABLE = 'AI_CLIENT_LAUNCHER';

let startedServer: ChildProcess | undefined;
let startedOrigin = '';

export interface LaunchOptions {
  rootDir: string;
  logFile: string;
  port?: number;
  nodePath?: string;
  command?: readonly string[];
  readyTimeoutMs?: number;
  env?: NodeJS.ProcessEnv;
}

export type LaunchResult =
  | { status: 'ready'; origin: string; startedByApp: boolean }
  | { status: 'failed'; outputLines: string[] };

export function backendPort(env: NodeJS.ProcessEnv): number {
  return env.PORT ? Number(env.PORT) : DEFAULT_PORT;
}

export function backendOrigin(port: number): string {
  return `http://${HOST}:${port}`;
}

export async function isBackendRunning(origin: string): Promise<boolean> {
  try {
    const response = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    if (response.status !== 200) return false;
    const body: unknown = await response.json();
    return typeof body === 'object' && body !== null && (body as { status?: unknown }).status === 'ok';
  } catch {
    return false;
  }
}

function lastOutputLines(logFile: string): string[] {
  try {
    const lines = readFileSync(logFile, 'utf8').split('\n').filter((line) => line.trim() !== '');
    return lines.slice(-OUTPUT_LINE_COUNT);
  } catch {
    return [];
  }
}

// macOS has no /proc: the start time in epoch seconds, the start mark of the server's Mac process reader.
function macStartMark(): string | undefined {
  const lstart = execFileSync('/bin/ps', ['-o', 'lstart=', '-p', String(process.pid)], {
    encoding: 'utf8',
    env: { ...process.env, LC_ALL: 'C', TZ: 'UTC0' },
  });
  const ms = Date.parse(`${lstart.trim()} UTC`);
  return Number.isFinite(ms) ? String(Math.floor(ms / 1000)) : undefined;
}

// The creation time in epoch ms, read with the same query as the server's Windows process reader.
const WINDOWS_START_SCRIPT = (pid: number) => String.raw`
$p = Get-CimInstance Win32_Process -Filter "ProcessId=${pid}" -Property CreationDate
if ($p -and $p.CreationDate) { ([DateTimeOffset]$p.CreationDate).ToUnixTimeMilliseconds() }
`;

function windowsStartMark(): Promise<string | undefined> {
  const powershell = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = Buffer.from(WINDOWS_START_SCRIPT(process.pid), 'utf16le').toString('base64');
  return new Promise((resolve) => {
    execFile(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', script], { encoding: 'utf8', windowsHide: true }, (error, stdout) => {
      const mark = stdout.trim();
      resolve(!error && /^\d+$/.test(mark) ? mark : undefined);
    });
  });
}

async function launcherMarker(): Promise<Record<string, string>> {
  try {
    if (process.platform === 'win32') {
      const startMark = await windowsStartMark();
      return startMark ? { [LAUNCHER_VARIABLE]: `${process.pid}:${startMark}` } : {};
    }
    if (process.platform === 'darwin') {
      const startMark = macStartMark();
      return startMark ? { [LAUNCHER_VARIABLE]: `${process.pid}:${startMark}` } : {};
    }
    const stat = readFileSync(`/proc/${process.pid}/stat`, 'utf8');
    const startTicks = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
    return startTicks ? { [LAUNCHER_VARIABLE]: `${process.pid}:${startTicks}` } : {};
  } catch {
    return {};
  }
}

export async function launchBackend(options: LaunchOptions): Promise<LaunchResult> {
  const port = options.port ?? backendPort(process.env);
  const origin = backendOrigin(port);
  if (await isBackendRunning(origin)) return { status: 'ready', origin, startedByApp: false };

  const nodePath = options.nodePath ?? (process.env.AI_CLIENT_NODE || 'node');
  const [file, ...args] = options.command ?? [nodePath, '--import', 'tsx', 'src/server/main.ts'];
  if (file === undefined) throw new Error('launchBackend: empty command');
  const readyTimeoutMs = options.readyTimeoutMs ?? DEFAULT_READY_TIMEOUT_MS;
  const marker = await launcherMarker();

  mkdirSync(path.dirname(options.logFile), { recursive: true });
  const output = openSync(options.logFile, 'w');
  const child = spawn(file, args, {
    cwd: options.rootDir,
    env: { ...(options.env ?? process.env), NODE_ENV: 'production', PORT: String(port), ...marker },
    detached: true,
    windowsHide: true,
    stdio: ['ignore', output, output],
  });
  closeSync(output);
  child.unref();
  if (child.pid !== undefined) {
    startedServer = child;
    startedOrigin = origin;
    child.once('exit', () => {
      if (startedServer === child) startedServer = undefined;
    });
  }

  return new Promise<LaunchResult>((resolve) => {
    let settled = false;
    const fail = (reason: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ status: 'failed', outputLines: [...lastOutputLines(options.logFile), reason] });
    };
    const timer = setTimeout(() => {
      child.kill();
      fail(`Backend not ready within ${readyTimeoutMs / 1000} seconds.`);
    }, readyTimeoutMs);

    child.once('error', (error) => fail(error.message));
    child.once('exit', (code, signal) =>
      fail(code === null ? `Backend exited with signal ${signal}.` : `Backend exited with code ${code}.`),
    );

    void (async () => {
      while (!settled) {
        if (await isBackendRunning(origin)) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({ status: 'ready', origin, startedByApp: true });
          return;
        }
        await delay(POLL_INTERVAL_MS);
      }
    })();
  });
}

async function requestShutdown(origin: string): Promise<boolean> {
  try {
    const response = await fetch(`${origin}${SHUTDOWN_PATH}`, { method: 'POST', signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    return response.status === 202;
  } catch {
    return false;
  }
}

export async function stopStartedBackend(killTimeoutMs = DEFAULT_KILL_TIMEOUT_MS): Promise<void> {
  const child = startedServer;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
  if (process.platform === 'win32') {
    // SIGTERM ends a Node process at once on Windows, with no cleanup: the server gets the shutdown request.
    if (!(await requestShutdown(startedOrigin))) child.kill();
  } else {
    child.kill('SIGTERM');
  }
  const killTimer = setTimeout(() => child.kill('SIGKILL'), killTimeoutMs);
  await exited;
  clearTimeout(killTimer);
}
