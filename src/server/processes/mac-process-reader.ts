import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseMarkers, type ProcessFacts } from './process-reader.js';

export type ToolRunner = (file: string, args: string[]) => Promise<string>;

export interface MacProcessReaderOptions {
  uid?: number;
  run?: ToolRunner;
}

const PS = '/bin/ps';
const LSOF = '/usr/sbin/lsof';
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const LSTART = String.raw`\w{3} \w{3} +\d{1,2} \d{2}:\d{2}:\d{2} \d{4}`;
const PROCESS_LINE = new RegExp(String.raw`^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(${LSTART})(?:\s+(.*))?$`);
const ARGS_LINE = /^\s*(\d+)(?:\s+(.*))?$/;
const STATE_LINE = new RegExp(String.raw`^\s*(\S+)\s+(${LSTART})\s*$`);
const ENV_ENTRY_START = / (?=[A-Za-z_][A-Za-z0-9_]*=)/;

export function runTool(file: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { encoding: 'utf8', maxBuffer: MAX_OUTPUT_BYTES, env: { ...process.env, LC_ALL: 'en_US.UTF-8', TZ: 'UTC0' } },
      (error, stdout) => {
        // A numeric code is the exit status: lsof exits 1 when one of the pids is gone.
        if (error && typeof error.code !== 'number') reject(error);
        else resolve(stdout);
      },
    );
  });
}

// `ps` prints lstart in UTC (TZ=UTC0); the desktop launcher builds its marker the same way.
function startMark(lstart: string): string | undefined {
  const ms = Date.parse(`${lstart} UTC`);
  return Number.isFinite(ms) ? String(Math.floor(ms / 1000)) : undefined;
}

function environOf(command: string, args: string): string | undefined {
  if (!command.startsWith(args)) return undefined;
  const rest = command.slice(args.length).trim();
  return rest.split(ENV_ENTRY_START).join('\0');
}

// `comm` is argv[0] as started, spaces kept; the argument line repeats it, so only the rest is split at spaces.
function splitArgs(args: string, executable: string | undefined): string[] {
  if (executable && (args === executable || args.startsWith(`${executable} `))) {
    const rest = args.slice(executable.length + 1);
    return rest === '' ? [executable] : [executable, ...rest.split(' ')];
  }
  return args === '' ? [] : args.split(' ');
}

function pidColumns(output: string): Map<number, string> {
  const columns = new Map<number, string>();
  for (const line of output.split('\n')) {
    const match = ARGS_LINE.exec(line);
    if (match?.[1] !== undefined) columns.set(Number(match[1]), match[2] ?? '');
  }
  return columns;
}

// Pairs of `p<pid>` and `n<name>` lines of `lsof -F n`.
function lsofNames(output: string): [number, string][] {
  const names: [number, string][] = [];
  let pid: number | undefined;
  for (const line of output.split('\n')) {
    if (line.startsWith('p')) pid = Number(line.slice(1));
    else if (line.startsWith('n') && pid !== undefined) names.push([pid, line.slice(1)]);
  }
  return names;
}

export class MacProcessReader {
  readonly #uid: number | undefined;
  readonly #run: ToolRunner;

  constructor(options: MacProcessReaderOptions = {}) {
    this.#uid = options.uid ?? process.getuid?.();
    this.#run = options.run ?? runTool;
  }

  async readProcesses(): Promise<ProcessFacts[]> {
    const [listing, argsListing, commListing, cwds] = await Promise.all([
      this.#run(PS, ['-A', '-ww', '-E', '-o', 'pid=,ppid=,uid=,state=,lstart=,command=']),
      this.#run(PS, ['-A', '-ww', '-o', 'pid=,command=']),
      this.#run(PS, ['-A', '-ww', '-o', 'pid=,comm=']),
      this.#readCwds(),
    ]);
    const argsByPid = pidColumns(argsListing);
    const executableByPid = pidColumns(commListing);
    const packageNames = new Map<string, Promise<string | undefined>>();
    const packageNameOf = (cwd: string) => {
      let name = packageNames.get(cwd);
      if (!name) {
        name = readFile(path.join(cwd, 'package.json'), 'utf8')
          .then((text) => {
            const value = (JSON.parse(text) as { name?: unknown } | null)?.name;
            return typeof value === 'string' ? value : undefined;
          })
          .catch(() => undefined);
        packageNames.set(cwd, name);
      }
      return name;
    };
    const facts = await Promise.all(
      listing.split('\n').map(async (line): Promise<ProcessFacts | undefined> => {
        const match = PROCESS_LINE.exec(line);
        if (!match) return undefined;
        const [, pidText, ppidText, uidText, , lstart = '', command = ''] = match;
        const pid = Number(pidText);
        if (this.#uid !== undefined && Number(uidText) !== this.#uid) return undefined;
        const args = argsByPid.get(pid);
        const mark = startMark(lstart);
        if (args === undefined || mark === undefined) return undefined;
        const environ = environOf(command, args);
        if (environ === undefined) return undefined;
        const fact: ProcessFacts = {
          pid,
          ppid: Number(ppidText),
          startTicks: mark,
          startedAt: Number(mark) * 1000,
          argv: splitArgs(args, executableByPid.get(pid)),
          markers: parseMarkers(environ),
        };
        const cwd = cwds.get(pid);
        if (cwd !== undefined) {
          fact.cwd = cwd;
          const packageName = await packageNameOf(cwd);
          if (packageName !== undefined) fact.cwdPackageName = packageName;
        }
        return fact;
      }),
    );
    return facts.filter((fact): fact is ProcessFacts => fact !== undefined);
  }

  async readListeningPorts(pids: Iterable<number>): Promise<Map<number, number[]>> {
    const wanted = new Set(pids);
    const ports = new Map<number, number[]>();
    if (wanted.size === 0) return ports;
    const output = await this.#run(LSOF, ['-a', '-p', [...wanted].join(','), '-iTCP', '-sTCP:LISTEN', '-n', '-P', '-w', '-Fn']).catch(
      () => '',
    );
    const found = new Map<number, Set<number>>();
    for (const [pid, name] of lsofNames(output)) {
      const port = Number(/:(\d+)$/.exec(name)?.[1]);
      if (!wanted.has(pid) || !Number.isInteger(port)) continue;
      found.set(pid, (found.get(pid) ?? new Set<number>()).add(port));
    }
    for (const [pid, set] of found) ports.set(pid, [...set].sort((a, b) => a - b));
    return ports;
  }

  async isRunning(pid: number, startTicks: string): Promise<boolean> {
    if (!Number.isInteger(pid) || pid < 1) return false;
    const output = await this.#run(PS, ['-o', 'state=,lstart=', '-p', String(pid)]).catch(() => '');
    const match = STATE_LINE.exec(output.trim());
    if (!match?.[1] || match[2] === undefined) return false;
    return startMark(match[2]) === startTicks && !match[1].startsWith('Z');
  }

  async #readCwds(): Promise<Map<number, string>> {
    const userFilter = this.#uid === undefined ? [] : ['-u', String(this.#uid)];
    const output = await this.#run(LSOF, ['-a', '-d', 'cwd', ...userFilter, '-n', '-P', '-w', '-Fn']).catch(() => '');
    return new Map(lsofNames(output));
  }
}
