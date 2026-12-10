import path from 'node:path';
import { isWindowsDrivePath, windowsFolderForm } from '../folders/windows-folder-form.js';
import type { ExternalSessionCheck, RunningSessionFile } from '../history/external-session-check.js';
import type { SessionHistory } from '../history/session-history.js';
import type { SessionFavoriteStore } from '../sessions/session-favorite-store.js';
import type { SessionNameStore } from '../sessions/session-name-store.js';
import { labelOf } from '../sessions/session-state-tracker.js';

export interface ExternalSessionSummary {
  id: string;
  folder: string;
  label: string;
  state: 'working' | 'needs_input' | 'idle' | 'ended';
  lastActivity: string;
  external: true;
  resumable?: true;
  favorite?: true;
  environment?: string;
}

export type ExternalSessionChange =
  | { type: 'session'; session: ExternalSessionSummary }
  | { type: 'session-removed'; id: string };

export interface ExternalSessionScannerDependencies {
  check: Pick<ExternalSessionCheck, 'runningSessions'>;
  history: Pick<SessionHistory, 'get'>;
  hostedPids: () => Iterable<number>;
  /** Claude Code session ids that run in the client: an ended entry with one of them leaves the list. */
  hostedSessionIds?: () => ReadonlySet<string>;
  names?: Pick<SessionNameStore, 'get' | 'onChange'>;
  favorites?: Pick<SessionFavoriteStore, 'has' | 'onChange'>;
  /** Environment of the files of the local Claude Code folder, e.g. "Windows". Default: none. */
  environment?: string;
  intervalMs?: number;
  now?: () => Date;
}

const DEFAULT_INTERVAL_MS = 2000;

interface Entry {
  summary: ExternalSessionSummary;
  defaultLabel: string;
  labelFromMessage: boolean;
  firstSeen: string;
}

function sameSummary(a: ExternalSessionSummary, b: ExternalSessionSummary): boolean {
  return (
    a.folder === b.folder &&
    a.label === b.label &&
    a.state === b.state &&
    a.lastActivity === b.lastActivity &&
    a.resumable === b.resumable &&
    a.favorite === b.favorite &&
    a.environment === b.environment
  );
}

function stateOf(status: string | undefined): ExternalSessionSummary['state'] {
  if (status === 'busy') return 'working';
  return status === 'waiting' ? 'needs_input' : 'idle';
}

function interactiveFiles(files: RunningSessionFile[]): Map<string, RunningSessionFile & { cwd: string }> {
  const bySessionId = new Map<string, RunningSessionFile & { cwd: string }>();
  for (const file of files) {
    if (file.kind !== 'interactive' || typeof file.cwd !== 'string' || file.cwd === '') continue;
    const known = bySessionId.get(file.sessionId);
    if (!known || (file.updatedAt ?? -Infinity) > (known.updatedAt ?? -Infinity)) {
      bySessionId.set(file.sessionId, file as RunningSessionFile & { cwd: string });
    }
  }
  return bySessionId;
}

export class ExternalSessionScanner {
  readonly #deps: ExternalSessionScannerDependencies;
  readonly #intervalMs: number;
  readonly #now: () => Date;
  readonly #entries = new Map<string, Entry>();
  readonly #listeners = new Set<(change: ExternalSessionChange) => void>();
  #generation = 0;
  #running = false;
  #timer: NodeJS.Timeout | undefined;

  constructor(deps: ExternalSessionScannerDependencies) {
    this.#deps = deps;
    this.#intervalMs = deps.intervalMs ?? DEFAULT_INTERVAL_MS;
    this.#now = deps.now ?? (() => new Date());
    deps.names?.onChange((id) => {
      const entry = this.#entries.get(id);
      if (!entry) return;
      const label = this.#labelOf(id, entry.defaultLabel);
      if (label === entry.summary.label) return;
      entry.summary = { ...entry.summary, label };
      this.#notify({ type: 'session', session: { ...entry.summary } });
    });
    deps.favorites?.onChange((id, favorite) => {
      const entry = this.#entries.get(id);
      if (!entry || (entry.summary.favorite === true) === favorite) return;
      entry.summary = this.#withFavorite(entry.summary, favorite);
      this.#notify({ type: 'session', session: { ...entry.summary } });
    });
  }

  start(): void {
    if (this.#running) return;
    this.#running = true;
    void this.#loop(++this.#generation);
  }

  stop(): void {
    this.#running = false;
    this.#generation += 1;
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  async scan(): Promise<void> {
    let files: RunningSessionFile[];
    try {
      files = await this.#deps.check.runningSessions(this.#deps.hostedPids());
    } catch {
      return;
    }
    const hosted = this.#deps.hostedSessionIds?.() ?? new Set<string>();
    const found = interactiveFiles(files);
    // A distribution session that this client hosts has a file there, but it is not external.
    for (const [id, file] of found) if (file.distribution !== undefined && hosted.has(id)) found.delete(id);
    const scanTime = this.#now().toISOString();
    for (const [id, file] of found) {
      const known = this.#entries.get(id);
      const firstSeen = known?.firstSeen ?? scanTime;
      let defaultLabel = known?.labelFromMessage ? known.defaultLabel : '';
      let labelFromMessage = known?.labelFromMessage ?? false;
      if (!labelFromMessage) {
        const message = await this.#deps.history
          .get(id)
          .then((past) => labelOf(past?.firstUserMessage))
          .catch(() => '');
        labelFromMessage = message !== '';
        defaultLabel = message || path.basename(file.cwd) || file.cwd;
      }
      const summary: ExternalSessionSummary = {
        id,
        folder: isWindowsDrivePath(file.cwd) ? await windowsFolderForm(file.cwd) : file.cwd,
        label: this.#labelOf(id, defaultLabel),
        state: stateOf(file.status),
        lastActivity: typeof file.updatedAt === 'number' ? new Date(file.updatedAt).toISOString() : firstSeen,
        external: true,
      };
      const environment = file.distribution ?? this.#deps.environment;
      if (environment !== undefined) summary.environment = environment;
      if (this.#deps.favorites?.has(id)) summary.favorite = true;
      const current = this.#entries.get(id);
      this.#entries.set(id, { summary, defaultLabel, labelFromMessage, firstSeen });
      if (!current || !sameSummary(current.summary, summary)) this.#notify({ type: 'session', session: { ...summary } });
    }
    // A session whose terminal closed stays as ended until it is dismissed or runs in the client.
    for (const [id, entry] of [...this.#entries]) {
      if (found.has(id) || this.#entries.get(id) !== entry) continue;
      if (hosted.has(id)) {
        this.#entries.delete(id);
        this.#notify({ type: 'session-removed', id });
        continue;
      }
      if (entry.summary.state === 'ended') continue;
      const saved = await this.#deps.history
        .get(id)
        .then((past) => past !== undefined && past.folder !== null)
        .catch(() => false);
      if (this.#entries.get(id) !== entry) continue;
      entry.summary = { ...entry.summary, state: 'ended' };
      if (saved) entry.summary.resumable = true;
      this.#notify({ type: 'session', session: { ...entry.summary } });
    }
  }

  /** Removes an ended entry. `false` when the id is unknown or its session still runs. */
  dismiss(id: string): boolean {
    const entry = this.#entries.get(id);
    if (!entry || entry.summary.state !== 'ended') return false;
    this.#entries.delete(id);
    this.#notify({ type: 'session-removed', id });
    return true;
  }

  list(): ExternalSessionSummary[] {
    return [...this.#entries.values()].map((entry) => ({ ...entry.summary }));
  }

  get(id: string): ExternalSessionSummary | undefined {
    const entry = this.#entries.get(id);
    return entry && { ...entry.summary };
  }

  onChange(listener: (change: ExternalSessionChange) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async #loop(generation: number): Promise<void> {
    await this.scan();
    if (generation !== this.#generation) return;
    this.#timer = setTimeout(() => void this.#loop(generation), this.#intervalMs);
    this.#timer.unref();
  }

  #withFavorite(summary: ExternalSessionSummary, favorite: boolean): ExternalSessionSummary {
    const { favorite: _previous, ...rest } = summary;
    return favorite ? { ...rest, favorite: true } : rest;
  }

  #labelOf(id: string, defaultLabel: string): string {
    return this.#deps.names?.get(id) ?? defaultLabel;
  }

  #notify(change: ExternalSessionChange): void {
    for (const listener of this.#listeners) listener(change);
  }
}
