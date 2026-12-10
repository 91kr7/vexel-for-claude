import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { waitAtMost, type WslClaudeFolder, type WslDistributionAccess } from '../wsl/wsl-distribution-access.js';
import { defaultClaudeDir } from './session-history.js';

export interface ExternalSessionCheckOptions {
  claudeDir?: string;
  procDir?: string;
  /** The Claude Code folders of the running WSL distributions. Default: none. */
  wsl?: Pick<WslDistributionAccess, 'runningClaudeFolders'>;
  /** Past this time the read of one distribution gives way to its previous files. */
  wslReadLimitMs?: number;
}

export interface RunningSessionFile {
  pid: number;
  sessionId: string;
  cwd?: string;
  kind?: string;
  status?: string;
  updatedAt?: number;
  /** The WSL distribution of the file; absent for a file of the local Claude Code folder. */
  distribution?: string;
}

// Only <pid>.json: the <pid>.<hash>.key files in the same folder hold credentials.
const SESSION_FILE_PATTERN = /^(\d+)\.json$/;

function parseSessionFile(pid: number, text: string): RunningSessionFile | undefined {
  const data = JSON.parse(text) as Record<string, unknown>;
  if (typeof data?.sessionId !== 'string') return undefined;
  const file: RunningSessionFile = { pid, sessionId: data.sessionId };
  if (typeof data.cwd === 'string') file.cwd = data.cwd;
  if (typeof data.kind === 'string') file.kind = data.kind;
  if (typeof data.status === 'string') file.status = data.status;
  if (typeof data.updatedAt === 'number') file.updatedAt = data.updatedAt;
  return file;
}

// EPERM: the process exists but belongs to another user.
function processExists(pid: number): boolean {
  if (pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

interface DistributionRead {
  last: RunningSessionFile[];
  pending?: Promise<RunningSessionFile[]>;
}

const DEFAULT_WSL_READ_LIMIT_MS = 1000;

async function readSessionFiles(
  sessionsDir: string,
  isAlive: (pid: string) => Promise<boolean>,
  skip: (pid: number) => boolean,
): Promise<RunningSessionFile[]> {
  const names = await readdir(sessionsDir).catch(() => [] as string[]);
  const files = await Promise.all(
    names.map(async (name) => {
      const pid = SESSION_FILE_PATTERN.exec(name)?.[1];
      if (pid === undefined || skip(Number(pid))) return undefined;
      if (!(await isAlive(pid))) return undefined;
      return readFile(path.join(sessionsDir, name), { encoding: 'utf8', flag: 'r' })
        .then((text) => parseSessionFile(Number(pid), text))
        .catch(() => undefined);
    }),
  );
  return files.filter((file): file is RunningSessionFile => file !== undefined);
}

const procEntryExists = (procDir: string, pid: string): Promise<boolean> =>
  stat(path.join(procDir, pid)).then(
    () => true,
    () => false,
  );

export class ExternalSessionCheck {
  readonly #sessionsDir: string;
  // Undefined on macOS and Windows by default: they have no /proc, so the system is asked.
  readonly #procDir: string | undefined;
  readonly #wsl: ExternalSessionCheckOptions['wsl'];
  readonly #wslReadLimitMs: number;
  readonly #distributionReads = new Map<string, DistributionRead>();

  constructor(options: ExternalSessionCheckOptions = {}) {
    this.#sessionsDir = path.join(options.claudeDir ?? defaultClaudeDir(), 'sessions');
    this.#procDir = options.procDir ?? (process.platform === 'darwin' || process.platform === 'win32' ? undefined : '/proc');
    this.#wsl = options.wsl;
    this.#wslReadLimitMs = options.wslReadLimitMs ?? DEFAULT_WSL_READ_LIMIT_MS;
  }

  #isAlive(pid: string): Promise<boolean> {
    if (this.#procDir === undefined) return Promise.resolve(processExists(Number(pid)));
    return procEntryExists(this.#procDir, pid);
  }

  async runningSessionIds(hostedPids: Iterable<number>): Promise<Set<string>> {
    return new Set((await this.runningSessions(hostedPids)).map((file) => file.sessionId));
  }

  async runningSessions(hostedPids: Iterable<number>): Promise<RunningSessionFile[]> {
    const hosted = new Set(hostedPids);
    const [local, wsl] = await Promise.all([
      readSessionFiles(this.#sessionsDir, (pid) => this.#isAlive(pid), (pid) => hosted.has(pid)),
      this.#wslSessions(),
    ]);
    return [...local, ...wsl];
  }

  async #wslSessions(): Promise<RunningSessionFile[]> {
    if (this.#wsl === undefined) return [];
    const folders = await this.#wsl.runningClaudeFolders().catch(() => [] as WslClaudeFolder[]);
    const running = new Set(folders.map((folder) => folder.distribution));
    for (const name of this.#distributionReads.keys()) if (!running.has(name)) this.#distributionReads.delete(name);
    return (await Promise.all(folders.map((folder) => this.#distributionSessions(folder)))).flat();
  }

  // A slow distribution gives its previous files, so it never delays the others.
  async #distributionSessions(folder: WslClaudeFolder): Promise<RunningSessionFile[]> {
    let read = this.#distributionReads.get(folder.distribution);
    if (read === undefined) {
      read = { last: [] };
      this.#distributionReads.set(folder.distribution, read);
    }
    const current = read;
    // Pids of a distribution are its own: the hosted pids of Windows do not apply.
    current.pending ??= readSessionFiles(
      path.join(folder.claudeDir, 'sessions'),
      (pid) => procEntryExists(folder.procDir, pid),
      () => false,
    )
      .then((files) => {
        current.last = files.map((file) => ({ ...file, distribution: folder.distribution }));
        return current.last;
      })
      .finally(() => {
        current.pending = undefined;
      });
    return (await waitAtMost(current.pending, this.#wslReadLimitMs)) ?? current.last;
  }
}
