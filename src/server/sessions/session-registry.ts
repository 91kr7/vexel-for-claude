import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, fstatSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import * as pty from 'node-pty';
import { isDistributionEnvironment } from '../wsl/wsl-path.js';
import { wslHookSettingsPath, wslSessionLaunch, wslSignalCommand } from '../wsl/wsl-session-launch.js';
import { TerminalMirror } from './terminal-mirror.js';

const DEFAULT_COMMAND = 'claude';
const INITIAL_COLS = 120;
const INITIAL_ROWS = 30;
const DEFAULT_STOP_TIMEOUT_MS = 5000;
const WINDOWS_COMMAND_EXTENSIONS = ['.exe', '.cmd'];
export const SESSION_ID_VARIABLE = 'AI_CLIENT_SESSION_ID';

export interface SessionViewer {
  send(data: string): void;
  end(): void;
}

export interface ResumeInfo {
  sessionId: string;
  firstUserMessage?: string | null;
}

export type WslSignal = 'SIGTERM' | 'SIGKILL';

/** How a session runs inside a WSL distribution. */
export interface WslSessionTarget {
  distribution: string;
  claudeSessionId?: string | undefined;
  spawnCwd: string;
  env: Record<string, string>;
  /** Sends the signal to Claude Code inside the distribution; `false` when it could not. */
  signal: (signal: WslSignal) => Promise<boolean>;
}

function openDescriptors(): Set<number> {
  const open = new Set<number>();
  for (const entry of readdirSync('/dev/fd')) {
    try {
      // The listing's own descriptor is already closed here.
      fstatSync(Number(entry));
      open.add(Number(entry));
    } catch {
      continue;
    }
  }
  return open;
}

function windowsExecutableOf(command: string): string {
  if (path.win32.extname(command) !== '' || /[\\/]/.test(command)) return command;
  for (const folder of (process.env.PATH ?? '').split(';')) {
    if (folder === '') continue;
    for (const extension of WINDOWS_COMMAND_EXTENSIONS) {
      const candidate = path.win32.join(folder, `${command}${extension}`);
      if (existsSync(candidate)) return candidate;
    }
  }
  return command;
}

// A .cmd file runs only through cmd.exe; /s keeps the quotes of the inner command line.
function spawnWindowsPty(command: string, args: string[], options: pty.IPtyForkOptions): pty.IPty {
  const executable = windowsExecutableOf(command);
  if (path.win32.extname(executable).toLowerCase() !== '.cmd') return pty.spawn(executable, args, options);
  const commandLine = [executable, ...args].map((part) => `"${part}"`).join(' ');
  return pty.spawn(process.env.ComSpec || 'cmd.exe', `/d /s /c "${commandLine}"`, options);
}

// node-pty 1.1.0 on macOS leaves a spare /dev/ptmx open at each spawn, a whole pty pair: close it.
function spawnPty(command: string, args: string[], options: pty.IPtyForkOptions): pty.IPty {
  if (process.platform === 'win32') return spawnWindowsPty(command, args, options);
  if (process.platform !== 'darwin') return pty.spawn(command, args, options);
  const before = openDescriptors();
  const terminal = pty.spawn(command, args, options);
  const master = (terminal as unknown as { fd?: unknown }).fd;
  if (typeof master !== 'number') return terminal;
  const ptyMajor = fstatSync(master).rdev >>> 24;
  for (const fd of openDescriptors()) {
    if (fd === master || before.has(fd)) continue;
    try {
      const stats = fstatSync(fd);
      if (stats.isCharacterDevice() && stats.rdev >>> 24 === ptyMajor) closeSync(fd);
    } catch {
      continue;
    }
  }
  return terminal;
}

function killWindowsProcess(pid: number): void {
  try {
    process.kill(pid);
  } catch {
    return;
  }
}

export class Session {
  readonly id: string;
  readonly cwd: string;
  readonly pid: number;
  readonly resumedFrom: ResumeInfo | undefined;
  /** The distribution of a hosted WSL session; `undefined` otherwise. */
  readonly environment: string | undefined;
  readonly claudeSessionId: string | undefined;
  readonly #wsl: WslSessionTarget | undefined;
  readonly #pty: pty.IPty;
  readonly #mirror: TerminalMirror;
  readonly #viewers = new Set<SessionViewer>();
  readonly #exitListeners = new Set<() => void>();
  readonly #stopTimeoutMs: number;
  #killTimer: NodeJS.Timeout | undefined;
  #exited = false;
  #exitCode: number | undefined;
  #signal: number | undefined;
  #stopRequested = false;

  constructor(
    id: string,
    cwd: string,
    command: string,
    args: string[],
    stopTimeoutMs = DEFAULT_STOP_TIMEOUT_MS,
    resumedFrom?: ResumeInfo,
    wsl?: WslSessionTarget,
  ) {
    this.id = id;
    this.cwd = cwd;
    this.resumedFrom = resumedFrom;
    this.environment = wsl?.distribution;
    this.claudeSessionId = wsl?.claudeSessionId;
    this.#wsl = wsl;
    this.#stopTimeoutMs = stopTimeoutMs;
    this.#mirror = new TerminalMirror(INITIAL_COLS, INITIAL_ROWS);
    this.#pty = spawnPty(command, args, {
      name: 'xterm-256color',
      cols: INITIAL_COLS,
      rows: INITIAL_ROWS,
      cwd: wsl?.spawnCwd ?? cwd,
      env: { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', [SESSION_ID_VARIABLE]: id, ...wsl?.env },
    });
    this.pid = this.#pty.pid;
    this.#pty.onData((data) => {
      this.#mirror.write(data);
      for (const viewer of this.#viewers) viewer.send(data);
    });
    this.#pty.onExit(({ exitCode, signal }) => {
      this.#exited = true;
      if (signal) this.#signal = signal;
      else this.#exitCode = exitCode;
      clearTimeout(this.#killTimer);
      for (const viewer of this.#viewers) viewer.end();
      this.#viewers.clear();
      for (const listener of this.#exitListeners) listener();
      this.#exitListeners.clear();
    });
  }

  onExit(listener: () => void): () => void {
    if (!this.#exited) this.#exitListeners.add(listener);
    return () => this.#exitListeners.delete(listener);
  }

  get exited(): boolean {
    return this.#exited;
  }

  get exitCode(): number | undefined {
    return this.#exitCode;
  }

  get signal(): number | undefined {
    return this.#signal;
  }

  get stopRequested(): boolean {
    return this.#stopRequested;
  }

  write(data: string): void {
    if (!this.#exited) this.#pty.write(data);
  }

  stop(): void {
    if (this.#exited || this.#killTimer) return;
    this.#stopRequested = true;
    if (this.#wsl !== undefined) {
      this.#signalWsl('SIGTERM');
      this.#killTimer = setTimeout(() => {
        if (!this.#exited) this.#signalWsl('SIGKILL');
      }, this.#stopTimeoutMs);
      return;
    }
    if (process.platform === 'win32') {
      // node-pty takes no signal on Windows: kill() ends the process and every process of its console.
      this.#pty.kill();
      this.#killTimer = setTimeout(() => {
        if (!this.#exited) killWindowsProcess(this.pid);
      }, this.#stopTimeoutMs);
      return;
    }
    this.#pty.kill('SIGTERM');
    this.#killTimer = setTimeout(() => {
      if (!this.#exited) this.#pty.kill('SIGKILL');
    }, this.#stopTimeoutMs);
  }

  // A signal that cannot reach the distribution ends the wsl.exe console instead.
  #signalWsl(signal: WslSignal): void {
    const fallback = () => {
      if (!this.#exited) this.#pty.kill();
    };
    this.#wsl?.signal(signal).then((sent) => {
      if (!sent) fallback();
    }, fallback);
  }

  resize(cols: number, rows: number): void {
    if (this.#exited) return;
    try {
      this.#pty.resize(cols, rows);
    } catch {
      // The pty can close before the exit event arrives (EBADF): the process has ended, so the resize has no effect.
      return;
    }
    this.#mirror.resize(cols, rows);
  }

  attach(viewer: SessionViewer): () => void {
    let detached = false;
    const pending: string[] = [];
    let ended = false;
    const buffering: SessionViewer = {
      send: (data) => pending.push(data),
      end: () => {
        ended = true;
      },
    };
    // Live output is buffered until the snapshot is sent, so nothing is lost or repeated.
    this.#viewers.add(buffering);
    void this.#mirror.snapshot().then((snapshot) => {
      this.#viewers.delete(buffering);
      if (detached) return;
      viewer.send(snapshot);
      for (const data of pending) viewer.send(data);
      if (ended || this.#exited) {
        viewer.end();
        return;
      }
      this.#viewers.add(viewer);
    });
    return () => {
      detached = true;
      this.#viewers.delete(buffering);
      this.#viewers.delete(viewer);
    };
  }
}

export interface SessionRegistryWslOptions {
  /** Linux folder of this backend inside each distribution. */
  relayDir: string;
  run: (distribution: string, command: string[]) => Promise<{ exitCode: number }>;
  relay?: { ensure(distribution: string): void };
  /** Claude Code command inside a distribution. Default: `AI_CLIENT_WSL_CLAUDE_CLI`, else `claude`. */
  command?: string;
}

export interface SessionRegistryOptions {
  command?: string;
  settingsPath?: string;
  stopTimeoutMs?: number;
  /** Set on a Windows backend: sessions can run in WSL distributions. */
  wsl?: SessionRegistryWslOptions;
}

export class SessionRegistry {
  readonly #command: string;
  readonly #args: string[];
  readonly #stopTimeoutMs: number | undefined;
  readonly #wsl: SessionRegistryWslOptions | undefined;
  readonly #sessions = new Map<string, Session>();
  readonly #startListeners = new Set<(session: Session) => void>();

  constructor(options: SessionRegistryOptions = {}) {
    this.#command = options.command ?? (process.env.AI_CLIENT_CLAUDE_CLI || DEFAULT_COMMAND);
    this.#args = options.settingsPath ? ['--settings', options.settingsPath] : [];
    this.#stopTimeoutMs = options.stopTimeoutMs;
    this.#wsl = options.wsl;
  }

  /** `environment` → a WSL distribution runs the session there, with `cwd` as its Linux folder. */
  start(cwd: string, resume?: ResumeInfo, environment?: string): Session {
    let session: Session;
    if (this.#wsl !== undefined && isDistributionEnvironment(environment)) {
      session = this.#startInDistribution(this.#wsl, environment, cwd, resume);
    } else {
      const args = resume ? [...this.#args, '--resume', resume.sessionId] : this.#args;
      session = new Session(randomUUID(), cwd, this.#command, args, this.#stopTimeoutMs, resume);
    }
    this.#sessions.set(session.id, session);
    for (const listener of this.#startListeners) listener(session);
    return session;
  }

  #startInDistribution(wsl: SessionRegistryWslOptions, distribution: string, folder: string, resume?: ResumeInfo): Session {
    const id = randomUUID();
    // A known Claude Code session id lets the scanner tell this session apart before its first hook event.
    const claudeSessionId = resume ? undefined : randomUUID();
    const claudeArgs = [
      '--settings',
      wslHookSettingsPath(wsl.relayDir),
      ...(resume ? ['--resume', resume.sessionId] : ['--session-id', claudeSessionId ?? '']),
    ];
    const launch = wslSessionLaunch({
      distribution,
      folder,
      relayDir: wsl.relayDir,
      sessionId: id,
      command: wsl.command ?? (process.env.AI_CLIENT_WSL_CLAUDE_CLI || DEFAULT_COMMAND),
      claudeArgs,
      wslenv: process.env.WSLENV,
    });
    const session = new Session(id, folder, launch.file, launch.args, this.#stopTimeoutMs, resume, {
      distribution,
      claudeSessionId,
      spawnCwd: homedir(),
      env: launch.env,
      signal: (signal) =>
        wsl.run(distribution, wslSignalCommand(wsl.relayDir, id, signal)).then((result) => result.exitCode === 0),
    });
    wsl.relay?.ensure(distribution);
    return session;
  }

  onSessionStart(listener: (session: Session) => void): () => void {
    this.#startListeners.add(listener);
    return () => this.#startListeners.delete(listener);
  }

  get(id: string): Session | undefined {
    return this.#sessions.get(id);
  }

  list(): Session[] {
    return [...this.#sessions.values()];
  }

  hostedPids(): number[] {
    return this.list()
      .filter((session) => !session.exited)
      .map((session) => session.pid);
  }
}
