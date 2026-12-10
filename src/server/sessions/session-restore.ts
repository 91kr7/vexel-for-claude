import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isDistributionEnvironment } from '../wsl/wsl-path.js';
import type { SessionStateTracker } from './session-state-tracker.js';

const RESTORE_FILE = 'session-restore.json';
const DEFAULT_SAVE_DELAY_MS = 2000;

export interface SessionRestoreOptions {
  dataDir: string;
  tracker: Pick<SessionStateTracker, 'list' | 'claudeSessionId' | 'onChange'>;
  /** Wait before a change of the open sessions is saved. */
  saveDelayMs?: number;
}

export interface SessionRestoreChoices {
  enabled: boolean;
  /** Windows only: a stopped WSL distribution starts when one of its sessions is to be restored. */
  startDistributions: boolean;
}

export interface SavedSession {
  /** Claude Code session id. */
  id: string;
  /** WSL distribution of the session; absent for a session of the machine of the server. */
  distribution?: string;
}

interface SavedState extends SessionRestoreChoices {
  sessions: SavedSession[];
}

export interface RestoreSteps {
  /** Claude Code session ids that run outside the app: they are not restored. */
  runningElsewhere: () => Promise<ReadonlySet<string>>;
  /** Starts a distribution that may be stopped. Called only with the `startDistributions` choice on. */
  startDistribution?: (distribution: string) => Promise<unknown>;
  resume: (claudeSessionId: string) => Promise<unknown>;
  onError?: (subject: string, error: unknown) => void;
}

function savedSessionsOf(value: unknown): SavedSession[] {
  if (!Array.isArray(value)) return [];
  const sessions = new Map<string, SavedSession>();
  for (const item of value as unknown[]) {
    if (typeof item !== 'object' || item === null) continue;
    const { id, distribution } = item as Partial<Record<keyof SavedSession, unknown>>;
    if (typeof id !== 'string' || id === '' || sessions.has(id)) continue;
    sessions.set(id, typeof distribution === 'string' && distribution !== '' ? { id, distribution } : { id });
  }
  return [...sessions.values()];
}

async function readState(file: string): Promise<SavedState> {
  try {
    const saved = JSON.parse(await readFile(file, 'utf8')) as Partial<Record<keyof SavedState, unknown>> | null;
    return {
      enabled: saved?.enabled === true,
      startDistributions: saved?.startDistributions === true,
      sessions: savedSessionsOf(saved?.sessions),
    };
  } catch {
    // A missing or unreadable file means that the user never turned the option on.
    return { enabled: false, startDistributions: false, sessions: [] };
  }
}

export class SessionRestore {
  readonly #file: string;
  readonly #tracker: SessionRestoreOptions['tracker'];
  readonly #saveDelayMs: number;
  #choices: SessionRestoreChoices;
  #sessions: SavedSession[];
  // Until the restore ends, the open sessions are not yet the ones to save.
  #recording = false;
  #stopped = false;
  // The file does not hold the current state yet: the next chance saves it again.
  #unsaved = false;
  #timer: NodeJS.Timeout | undefined;
  #saving: Promise<void> = Promise.resolve();

  private constructor(file: string, saved: SavedState, options: SessionRestoreOptions) {
    this.#file = file;
    this.#tracker = options.tracker;
    this.#saveDelayMs = options.saveDelayMs ?? DEFAULT_SAVE_DELAY_MS;
    this.#choices = { enabled: saved.enabled, startDistributions: saved.startDistributions };
    this.#sessions = saved.sessions;
    this.#tracker.onChange(() => this.#saveLater());
  }

  static async load(options: SessionRestoreOptions): Promise<SessionRestore> {
    const file = path.join(options.dataDir, RESTORE_FILE);
    return new SessionRestore(file, await readState(file), options);
  }

  get choices(): SessionRestoreChoices {
    return { ...this.#choices };
  }

  async choose(change: Partial<SessionRestoreChoices>): Promise<void> {
    const next = { ...this.#choices, ...change };
    const same = next.enabled === this.#choices.enabled && next.startDistributions === this.#choices.startDistributions;
    if (same && !this.#unsaved) return;
    this.#choices = next;
    if (!next.enabled) this.#sessions = [];
    this.#record();
    await this.#save();
  }

  /** Resumes the sessions saved by the previous run, one after the other. It never fails. */
  async restore(steps: RestoreSteps): Promise<void> {
    const saved = [...this.#sessions];
    if (saved.length > 0) {
      const elsewhere = await steps.runningElsewhere().catch(() => new Set<string>());
      const asked = new Set<string>();
      for (const { id, distribution } of saved) {
        if (this.#restoreEnded()) break;
        if (elsewhere.has(id) || this.#open().some((session) => session.id === id)) continue;
        if (distribution !== undefined && this.#choices.startDistributions && !asked.has(distribution)) {
          asked.add(distribution);
          await steps.startDistribution?.(distribution).catch((error: unknown) => steps.onError?.(distribution, error));
          if (this.#restoreEnded()) break;
        }
        try {
          await steps.resume(id);
        } catch (error) {
          steps.onError?.(id, error);
        }
      }
    }
    if (this.#stopped) return;
    this.#recording = true;
    this.#saveLater();
  }

  /** Saves the sessions open now. Call it before the sessions are stopped: later changes are ignored. */
  async stop(): Promise<void> {
    if (this.#stopped) return;
    const changed = this.#record() || this.#unsaved;
    this.#stopped = true;
    clearTimeout(this.#timer);
    this.#timer = undefined;
    if (changed) await this.#save().catch(() => undefined);
    else await this.#saving.catch(() => undefined);
  }

  #restoreEnded(): boolean {
    return this.#stopped || !this.#choices.enabled;
  }

  #open(): SavedSession[] {
    const open = new Map<string, SavedSession>();
    for (const { id: hostedId, state, environment } of this.#tracker.list()) {
      const id = this.#tracker.claudeSessionId(hostedId);
      if (state === 'ended' || id === undefined) continue;
      open.set(id, isDistributionEnvironment(environment) ? { id, distribution: environment } : { id });
    }
    return [...open.values()];
  }

  #record(): boolean {
    if (!this.#recording || this.#restoreEnded()) return false;
    const open = this.#open();
    if (JSON.stringify(open) === JSON.stringify(this.#sessions)) return false;
    this.#sessions = open;
    return true;
  }

  // The delay also covers a Windows sign-out, which can end the sessions shortly before the server.
  #saveLater(): void {
    if (!this.#recording || this.#restoreEnded() || this.#timer !== undefined) return;
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      if (this.#record() || this.#unsaved) void this.#save().catch(() => undefined);
    }, this.#saveDelayMs);
    this.#timer.unref();
  }

  #save(): Promise<void> {
    const text = `${JSON.stringify({ ...this.#choices, sessions: this.#sessions }, null, 2)}\n`;
    this.#unsaved = true;
    const write = async () => {
      await mkdir(path.dirname(this.#file), { recursive: true });
      const temporary = `${this.#file}.${process.pid}.tmp`;
      await writeFile(temporary, text);
      await rename(temporary, this.#file);
      // A save asked meanwhile has a newer state to write.
      if (this.#saving === saving) this.#unsaved = false;
    };
    const saving = this.#saving.catch(() => undefined).then(write);
    this.#saving = saving;
    return saving;
  }
}
