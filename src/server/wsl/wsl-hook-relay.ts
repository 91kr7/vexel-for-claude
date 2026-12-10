import { spawn } from 'node:child_process';
import type { Readable } from 'node:stream';
import type { HookEvent } from '../sessions/session-state-tracker.js';

export interface RelayProcess {
  readonly stdout: Readable | null;
  on(event: 'close' | 'error', listener: () => void): unknown;
  kill(): unknown;
}

export interface WslHookRelayOptions {
  /** Linux folder of the hook events inside each distribution (`<relayDir>/events`). */
  relayDir: string;
  deliver: (sessionId: string, event: HookEvent) => void;
  /** Starts `wsl.exe` with these arguments. Default: a hidden `wsl.exe` process. */
  spawn?: (args: string[]) => RelayProcess;
  /** Asked after a relay ends: `true` starts it again. Default: never. */
  keepAlive?: (distribution: string) => Promise<boolean>;
  restartDelayMs?: number;
}

const DEFAULT_RESTART_DELAY_MS = 1000;
const EVENT_FILE = /^\d+\.\d+\.([0-9A-Za-z-]+)\.event$/;
const FRAME_HEADER = /^(\S+) (\d+)$/;

// Prints "<file> <bytes>" and the file for each event, oldest first; an empty line now and then ends it once the reader is gone.
const RELAY_SCRIPT = [
  'export LC_ALL=C; umask 077; mkdir -p "$1/events" && cd "$1/events" || exit 1; i=0;',
  'while :; do for f in *.event; do [ -f "$f" ] || continue;',
  `printf '%s %s\\n' "$f" "$(wc -c < "$f" | tr -d ' ')"; cat "$f"; rm -f "$f"; done;`,
  'i=$((i+1)); if [ "$i" -ge 20 ]; then i=0; echo; fi; sleep 0.25 2>/dev/null || sleep 1; done',
].join(' ');

const spawnWslExe = (args: string[]): RelayProcess =>
  spawn('wsl.exe', args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });

function isHookEvent(value: unknown): value is HookEvent {
  return typeof value === 'object' && value !== null && typeof (value as Record<string, unknown>).hook_event_name === 'string';
}

export class WslHookRelay {
  readonly #relayDir: string;
  readonly #deliver: WslHookRelayOptions['deliver'];
  readonly #spawn: (args: string[]) => RelayProcess;
  readonly #keepAlive: (distribution: string) => Promise<boolean>;
  readonly #restartDelayMs: number;
  readonly #relays = new Map<string, RelayProcess>();
  #stopped = false;

  constructor(options: WslHookRelayOptions) {
    this.#relayDir = options.relayDir;
    this.#deliver = options.deliver;
    this.#spawn = options.spawn ?? spawnWslExe;
    this.#keepAlive = options.keepAlive ?? (() => Promise.resolve(false));
    this.#restartDelayMs = options.restartDelayMs ?? DEFAULT_RESTART_DELAY_MS;
  }

  /** Starts the relay of `distribution` unless it runs. */
  ensure(distribution: string): void {
    if (this.#stopped || this.#relays.has(distribution)) return;
    const relay = this.#spawn(['--distribution', distribution, '--exec', 'sh', '-c', RELAY_SCRIPT, 'sh', this.#relayDir]);
    this.#relays.set(distribution, relay);
    let pending: Buffer = Buffer.alloc(0);
    relay.stdout?.on('data', (chunk: Buffer) => {
      pending = this.#readFrames(Buffer.concat([pending, chunk]));
    });
    const ended = () => {
      if (this.#relays.get(distribution) !== relay) return;
      this.#relays.delete(distribution);
      if (!this.#stopped) this.#restartLater(distribution);
    };
    relay.on('error', ended);
    relay.on('close', ended);
  }

  isRunning(distribution: string): boolean {
    return this.#relays.has(distribution);
  }

  stop(): void {
    this.#stopped = true;
    for (const relay of this.#relays.values()) relay.kill();
    this.#relays.clear();
  }

  #restartLater(distribution: string): void {
    const timer = setTimeout(() => {
      this.#keepAlive(distribution).then(
        (keep) => {
          if (keep) this.ensure(distribution);
        },
        () => undefined,
      );
    }, this.#restartDelayMs);
    timer.unref();
  }

  #readFrames(buffer: Buffer): Buffer {
    let rest = buffer;
    for (;;) {
      const lineEnd = rest.indexOf(0x0a);
      if (lineEnd < 0) return rest;
      const header = FRAME_HEADER.exec(rest.subarray(0, lineEnd).toString('utf8').trim());
      if (header?.[1] === undefined || header[2] === undefined) {
        rest = rest.subarray(lineEnd + 1);
        continue;
      }
      const end = lineEnd + 1 + Number(header[2]);
      if (rest.length < end) return rest;
      this.#deliverFile(header[1], rest.subarray(lineEnd + 1, end));
      rest = rest.subarray(end);
    }
  }

  #deliverFile(name: string, body: Buffer): void {
    const sessionId = EVENT_FILE.exec(name)?.[1];
    if (sessionId === undefined) return;
    let event: unknown;
    try {
      event = JSON.parse(body.toString('utf8'));
    } catch {
      return;
    }
    if (isHookEvent(event)) this.#deliver(sessionId, event);
  }
}
