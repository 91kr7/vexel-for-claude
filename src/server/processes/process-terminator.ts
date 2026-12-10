import { classifyProcesses } from './process-kind.js';
import type { ProcessReader } from './process-reader.js';
import { SERVER_SHUTDOWN_PATH } from '../server-shutdown-route.js';

export type TerminateOutcome = 'ended' | 'gone' | 'running' | 'not_allowed';

export interface TerminateResult {
  outcome: TerminateOutcome;
  /** Runs once the answer is sent: the current instance signals itself only then. */
  afterAnswer?: () => void;
}

interface HostedSession {
  pid: number;
  exited: boolean;
  stop(): void;
  onExit(listener: () => void): () => unknown;
}

export interface ProcessTerminatorDeps {
  reader: Pick<ProcessReader, 'readProcesses' | 'isRunning'> & Partial<Pick<ProcessReader, 'readListeningPorts'>>;
  registry: { list(): HostedSession[] };
  ownPid: number;
  appName: string;
  signal?: (pid: number, signal: NodeJS.Signals) => void;
  /** Windows only: asks the server on the port to stop; `true` when it accepted. */
  requestShutdown?: (port: number) => Promise<boolean>;
  platform?: NodeJS.Platform;
  endTimeoutMs?: number;
  sessionEndTimeoutMs?: number;
  pollMs?: number;
}

const DEFAULT_END_TIMEOUT_MS = 5000;
// Session.stop() sends SIGKILL after 5 s: the wait covers it.
const DEFAULT_SESSION_END_TIMEOUT_MS = 7000;
const DEFAULT_POLL_MS = 100;
const SHUTDOWN_REQUEST_TIMEOUT_MS = 3000;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestShutdownOnPort(port: number): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}${SERVER_SHUTDOWN_PATH}`, {
      method: 'POST',
      signal: AbortSignal.timeout(SHUTDOWN_REQUEST_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function errorCode(error: unknown): unknown {
  return typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
}

export class ProcessTerminator {
  readonly #deps: ProcessTerminatorDeps;
  readonly #signal: (pid: number, signal: NodeJS.Signals) => void;
  readonly #requestShutdown: (port: number) => Promise<boolean>;
  readonly #onWindows: boolean;

  constructor(deps: ProcessTerminatorDeps) {
    this.#deps = deps;
    this.#signal = deps.signal ?? ((pid, signal) => process.kill(pid, signal));
    this.#requestShutdown = deps.requestShutdown ?? requestShutdownOnPort;
    this.#onWindows = (deps.platform ?? process.platform) === 'win32';
  }

  async terminate(pid: number, startedAt: number): Promise<TerminateResult> {
    const { reader, ownPid, appName } = this.#deps;
    if (!Number.isInteger(pid) || pid < 1) return { outcome: 'gone' };
    const facts = await reader.readProcesses();
    const fact = facts.find((candidate) => candidate.pid === pid);
    const kind = fact?.startedAt === startedAt ? classifyProcesses(facts, { appName, ownPid }).get(pid) : undefined;
    if (fact === undefined || kind === undefined) return { outcome: 'gone' };
    // On Windows SIGTERM ends a server at once, with no cleanup: a server listening on a port gets the shutdown request.
    const serverPort = this.#onWindows && (kind === 'app-server' || kind === 'test-server') ? await this.#portOf(pid) : undefined;
    if (pid === ownPid) {
      if (serverPort === undefined) return { outcome: 'ended', afterAnswer: () => this.#signal(ownPid, 'SIGTERM') };
      return {
        outcome: 'ended',
        afterAnswer: () =>
          void this.#requestShutdown(serverPort).then((accepted) => {
            if (!accepted) this.#signal(ownPid, 'SIGTERM');
          }),
      };
    }
    const session = this.#deps.registry.list().find((candidate) => candidate.pid === pid && !candidate.exited);
    if (session) return { outcome: await this.#stopSession(session) };
    if (serverPort !== undefined && (await this.#requestShutdown(serverPort))) return { outcome: await this.#waitForEnd(pid, fact.startTicks) };
    return { outcome: await this.#signalAndWait(pid, fact.startTicks) };
  }

  async #portOf(pid: number): Promise<number | undefined> {
    const ports = await this.#deps.reader.readListeningPorts?.([pid]).catch(() => undefined);
    return ports?.get(pid)?.[0];
  }

  async #stopSession(session: HostedSession): Promise<TerminateOutcome> {
    let unsubscribe = () => {};
    let timer: NodeJS.Timeout | undefined;
    await new Promise<void>((resolve) => {
      unsubscribe = session.onExit(resolve);
      timer = setTimeout(resolve, this.#deps.sessionEndTimeoutMs ?? DEFAULT_SESSION_END_TIMEOUT_MS);
      session.stop();
    });
    unsubscribe();
    clearTimeout(timer);
    return session.exited ? 'ended' : 'running';
  }

  async #signalAndWait(pid: number, startTicks: string): Promise<TerminateOutcome> {
    try {
      this.#signal(pid, 'SIGTERM');
    } catch (error) {
      const code = errorCode(error);
      if (code === 'EPERM') return 'not_allowed';
      if (code === 'ESRCH') return 'ended';
      throw error;
    }
    return this.#waitForEnd(pid, startTicks);
  }

  async #waitForEnd(pid: number, startTicks: string): Promise<TerminateOutcome> {
    const deadline = Date.now() + (this.#deps.endTimeoutMs ?? DEFAULT_END_TIMEOUT_MS);
    const pollMs = this.#deps.pollMs ?? DEFAULT_POLL_MS;
    while (await this.#deps.reader.isRunning(pid, startTicks)) {
      if (Date.now() >= deadline) return 'running';
      await delay(pollMs);
    }
    return 'ended';
  }
}
