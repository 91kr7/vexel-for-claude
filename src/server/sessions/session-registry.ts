import { randomUUID } from 'node:crypto';
import { closeSync, fstatSync, readdirSync } from 'node:fs';
import * as pty from 'node-pty';
import { type AnswerList, readAnswerList, showsAnswerList } from './answer-list.js';
import { TerminalMirror } from './terminal-mirror.js';

const DEFAULT_COMMAND = 'claude';
const INITIAL_COLS = 120;
const INITIAL_ROWS = 30;
const DEFAULT_STOP_TIMEOUT_MS = 5000;
const SCREEN_CHANGE_MS = 100;
export const SESSION_ID_VARIABLE = 'AI_CLIENT_SESSION_ID';

export interface SessionViewer {
  send(data: string): void;
  end(): void;
}

export interface ResumeInfo {
  sessionId: string;
  firstUserMessage?: string | null;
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

// node-pty 1.1.0 on macOS leaves a spare /dev/ptmx open at each spawn, a whole pty pair: close it.
function spawnPty(command: string, args: string[], options: pty.IPtyForkOptions): pty.IPty {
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

export class Session {
  readonly id: string;
  readonly cwd: string;
  readonly pid: number;
  readonly resumedFrom: ResumeInfo | undefined;
  readonly #pty: pty.IPty;
  readonly #mirror: TerminalMirror;
  readonly #viewers = new Set<SessionViewer>();
  readonly #exitListeners = new Set<() => void>();
  readonly #screenListeners = new Set<() => void>();
  readonly #stopTimeoutMs: number;
  #killTimer: NodeJS.Timeout | undefined;
  #screenTimer: NodeJS.Timeout | undefined;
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
  ) {
    this.id = id;
    this.cwd = cwd;
    this.resumedFrom = resumedFrom;
    this.#stopTimeoutMs = stopTimeoutMs;
    this.#mirror = new TerminalMirror(INITIAL_COLS, INITIAL_ROWS);
    this.#pty = spawnPty(command, args, {
      name: 'xterm-256color',
      cols: INITIAL_COLS,
      rows: INITIAL_ROWS,
      cwd,
      env: { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', [SESSION_ID_VARIABLE]: id },
    });
    this.pid = this.#pty.pid;
    this.#pty.onData((data) => {
      this.#mirror.write(data);
      for (const viewer of this.#viewers) viewer.send(data);
      this.#screenTimer ??= setTimeout(() => void this.#tellScreenChange(), SCREEN_CHANGE_MS);
    });
    this.#pty.onExit(({ exitCode, signal }) => {
      this.#exited = true;
      if (signal) this.#signal = signal;
      else this.#exitCode = exitCode;
      clearTimeout(this.#killTimer);
      clearTimeout(this.#screenTimer);
      this.#screenListeners.clear();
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

  /** After new output, once for close outputs, when the mirror holds them. */
  onScreenChange(listener: () => void): () => void {
    if (!this.#exited) this.#screenListeners.add(listener);
    return () => this.#screenListeners.delete(listener);
  }

  async #tellScreenChange(): Promise<void> {
    this.#screenTimer = undefined;
    await this.outputRead();
    for (const listener of this.#screenListeners) listener();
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

  /** As a terminal does: inside the paste marks when the CLI turned them on, with a carriage return for each line end. */
  paste(text: string): void {
    const data = text.replace(/\r?\n/g, '\r');
    this.write(this.#mirror.bracketedPaste ? `\x1b[200~${data}\x1b[201~` : data);
  }

  /** Resolves once the mirror holds all the output received so far. */
  outputRead(): Promise<void> {
    return this.#mirror.parsed();
  }

  showsAnswerList(): boolean {
    return showsAnswerList(this.#mirror.screen());
  }

  answerList(): AnswerList | undefined {
    return readAnswerList(this.#mirror.screen());
  }

  stop(): void {
    if (this.#exited || this.#killTimer) return;
    this.#stopRequested = true;
    this.#pty.kill('SIGTERM');
    this.#killTimer = setTimeout(() => {
      if (!this.#exited) this.#pty.kill('SIGKILL');
    }, this.#stopTimeoutMs);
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

export interface SessionRegistryOptions {
  command?: string;
  settingsPath?: string;
  stopTimeoutMs?: number;
}

export class SessionRegistry {
  readonly #command: string;
  readonly #args: string[];
  readonly #stopTimeoutMs: number | undefined;
  readonly #sessions = new Map<string, Session>();
  readonly #startListeners = new Set<(session: Session) => void>();

  constructor(options: SessionRegistryOptions = {}) {
    this.#command = options.command ?? (process.env.AI_CLIENT_CLAUDE_CLI || DEFAULT_COMMAND);
    this.#args = options.settingsPath ? ['--settings', options.settingsPath] : [];
    this.#stopTimeoutMs = options.stopTimeoutMs;
  }

  start(cwd: string, resume?: ResumeInfo): Session {
    const args = resume ? [...this.#args, '--resume', resume.sessionId] : this.#args;
    const session = new Session(randomUUID(), cwd, this.#command, args, this.#stopTimeoutMs, resume);
    this.#sessions.set(session.id, session);
    for (const listener of this.#startListeners) listener(session);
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
