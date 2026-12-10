import { stat } from 'node:fs/promises';
import { listWslDistributions, runWslExe, type WslDistribution, type WslRunner } from './wsl-distribution-list.js';

export interface WslClaudeFolder {
  distribution: string;
  claudeDir: string;
  procDir: string;
}

export interface WslCommandResult {
  stdout: string;
  exitCode: number;
}

export interface WslDistributionAccessOptions {
  list?: () => Promise<WslDistribution[]>;
  run?: WslRunner;
  /** Past this time a list in progress gives way to the previous list. */
  listLimitMs?: number;
  /** Calls within this time share one list. */
  listReuseMs?: number;
  /** Time limit of the start of a distribution. */
  startLimitMs?: number;
}

const DEFAULT_LIST_LIMIT_MS = 1000;
const DEFAULT_LIST_REUSE_MS = 1000;
const DEFAULT_START_LIMIT_MS = 60_000;
const START_POLL_MS = 250;

/** `\\wsl.localhost\<distribution>\...` path of a Linux path of a distribution. */
export function wslWindowsPath(distribution: string, linuxPath: string): string {
  return `\\\\wsl.localhost\\${distribution}${linuxPath.replace(/\/+/g, '\\').replace(/\\$/, '')}`;
}

/** `wsl.exe` arguments that run `command` (program and arguments) inside `distribution`, with no shell around it. */
export function wslExecArguments(distribution: string, command: readonly string[]): string[] {
  return ['--distribution', distribution, '--exec', ...command];
}

/** The value of `promise`, or `undefined` when it takes longer than `limitMs`. */
export function waitAtMost<T>(promise: Promise<T>, limitMs: number): Promise<T | undefined> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), limitMs);
    timer.unref();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export class WslDistributionAccess {
  readonly #list: () => Promise<WslDistribution[]>;
  readonly #run: WslRunner;
  readonly #listLimitMs: number;
  readonly #listReuseMs: number;
  readonly #startLimitMs: number;
  readonly #homes = new Map<string, string>();
  #lastList: WslDistribution[] = [];
  #pendingList: Promise<WslDistribution[]> | undefined;
  #listStartedAt = -Infinity;

  constructor(options: WslDistributionAccessOptions = {}) {
    this.#run = options.run ?? runWslExe;
    this.#list = options.list ?? (() => listWslDistributions(this.#run));
    this.#listLimitMs = options.listLimitMs ?? DEFAULT_LIST_LIMIT_MS;
    this.#listReuseMs = options.listReuseMs ?? DEFAULT_LIST_REUSE_MS;
    this.#startLimitMs = options.startLimitMs ?? DEFAULT_START_LIMIT_MS;
  }

  async distributions(): Promise<WslDistribution[]> {
    if (this.#pendingList === undefined && Date.now() - this.#listStartedAt >= this.#listReuseMs) {
      this.#listStartedAt = Date.now();
      this.#pendingList = this.#list()
        .then((list) => {
          this.#lastList = list;
          return list;
        })
        .catch(() => this.#lastList)
        .finally(() => {
          this.#pendingList = undefined;
        });
    }
    const pending = this.#pendingList;
    if (pending === undefined) return this.#lastList.map((item) => ({ ...item }));
    const list = (await waitAtMost(pending, this.#listLimitMs)) ?? this.#lastList;
    return list.map((item) => ({ ...item }));
  }

  async run(distribution: string, command: string[], options: { timeoutMs?: number } = {}): Promise<WslCommandResult> {
    const { stdout, exitCode } = await this.#run(wslExecArguments(distribution, command), options);
    return { stdout: stdout.toString('utf8'), exitCode };
  }

  /** Starts a distribution of the list; returns once the list gives it as running. Only on the user's choice. */
  async start(distribution: string): Promise<void> {
    const deadline = Date.now() + this.#startLimitMs;
    const known = (await this.#list()).find((item) => item.name === distribution);
    if (known === undefined) throw new Error(`Unknown distribution ${distribution}`);
    if (!known.running) {
      const { exitCode } = await this.run(distribution, ['true'], { timeoutMs: this.#startLimitMs });
      if (exitCode !== 0) throw new Error(`The distribution ${distribution} did not start`);
    }
    // The readers use the shared list: wait until it shows the distribution.
    while (!(await this.distributions()).some((item) => item.name === distribution && item.running)) {
      if (Date.now() >= deadline) throw new Error(`The distribution ${distribution} is not running`);
      await new Promise((resolve) => setTimeout(resolve, START_POLL_MS));
    }
  }

  async home(distribution: string): Promise<string> {
    const known = this.#homes.get(distribution);
    if (known !== undefined) return known;
    const { stdout, exitCode } = await this.run(distribution, ['sh', '-c', 'printf %s "$HOME"']);
    const home = stdout.trim();
    if (exitCode !== 0 || !home.startsWith('/')) throw new Error(`No home folder in the distribution ${distribution}`);
    this.#homes.set(distribution, home);
    return home;
  }

  async claudeDir(distribution: string): Promise<string> {
    return wslWindowsPath(distribution, `${await this.home(distribution)}/.claude`);
  }

  /** `true` when `linuxPath` is a folder of `distribution`: read through `\\wsl.localhost`, else asked with `test -d`. */
  async isFolder(distribution: string, linuxPath: string): Promise<boolean> {
    try {
      return (await stat(wslWindowsPath(distribution, linuxPath))).isDirectory();
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return false;
    }
    // \\wsl.localhost refuses some mounts, such as the Windows drives under /mnt.
    const result = await this.run(distribution, ['test', '-d', linuxPath]).catch(() => undefined);
    return result?.exitCode === 0;
  }

  async runningClaudeFolders(): Promise<WslClaudeFolder[]> {
    const running = (await this.distributions()).filter((item) => item.running);
    const folders = await Promise.all(
      running.map(async ({ name }) => {
        const claudeDir = await this.claudeDir(name).catch(() => undefined);
        return claudeDir === undefined ? undefined : { distribution: name, claudeDir, procDir: wslWindowsPath(name, '/proc') };
      }),
    );
    return folders.filter((folder): folder is WslClaudeFolder => folder !== undefined);
  }
}
