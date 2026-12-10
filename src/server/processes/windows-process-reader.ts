import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ProcessFacts } from './process-reader.js';
import { readProcessMarkerRecords } from './windows-process-markers.js';

export type WindowsToolRunner = (file: string, args: string[]) => Promise<string>;

export interface WindowsProcessReaderOptions {
  markerDir: string;
  run?: WindowsToolRunner;
}

interface ListedProcess {
  pid: number;
  ppid: number;
  start: number;
  command: string;
}

const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const systemRoot = () => process.env.SystemRoot || 'C:\\Windows';
const powershellPath = () => path.win32.join(systemRoot(), 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const netstatPath = () => path.win32.join(systemRoot(), 'System32', 'netstat.exe');

// The owner check opens each process token: a CIM owner query per process takes seconds.
const LIST_SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Security.Principal;
public static class AiClientProcessOwner {
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  [DllImport("advapi32.dll")] static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
  static readonly SecurityIdentifier Me = WindowsIdentity.GetCurrent().User;
  public static bool IsMine(uint pid) {
    IntPtr process = OpenProcess(0x1000, false, pid);
    if (process == IntPtr.Zero) return false;
    try {
      IntPtr token;
      if (!OpenProcessToken(process, 0x0008, out token)) return false;
      try { using (var identity = new WindowsIdentity(token)) { return Me.Equals(identity.User); } }
      finally { CloseHandle(token); }
    } finally { CloseHandle(process); }
  }
}
'@
$rows = foreach ($p in Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate,CommandLine) {
  if ($p.CreationDate -and [AiClientProcessOwner]::IsMine([uint32]$p.ProcessId)) {
    [pscustomobject]@{ pid = [long]$p.ProcessId; ppid = [long]$p.ParentProcessId; start = ([DateTimeOffset]$p.CreationDate).ToUnixTimeMilliseconds(); command = [string]$p.CommandLine }
  }
}
ConvertTo-Json -InputObject @($rows) -Compress
`;

const startScript = (pid: number) => String.raw`
$p = Get-CimInstance Win32_Process -Filter "ProcessId=${pid}" -Property CreationDate
if ($p -and $p.CreationDate) { ([DateTimeOffset]$p.CreationDate).ToUnixTimeMilliseconds() }
`;

const encoded = (script: string) => Buffer.from(script, 'utf16le').toString('base64');
const powershellArgs = (script: string) => ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded(script)];

export function runWindowsTool(file: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { encoding: 'utf8', maxBuffer: MAX_OUTPUT_BYTES, windowsHide: true }, (error, stdout) => {
      if (error && typeof error.code !== 'number') reject(error);
      else resolve(stdout);
    });
  });
}

/** Splits a Windows command line as CommandLineToArgvW does. */
export function splitWindowsCommandLine(commandLine: string): string[] {
  const args: string[] = [];
  let index = 0;
  const text = commandLine.trimStart();
  if (text === '') return args;
  // The program name ends at the next quote, or at the first blank outside quotes: backslashes are plain there.
  if (text.startsWith('"')) {
    const end = text.indexOf('"', 1);
    args.push(end < 0 ? text.slice(1) : text.slice(1, end));
    index = end < 0 ? text.length : end + 1;
  } else {
    const end = text.search(/[ \t]/);
    args.push(end < 0 ? text : text.slice(0, end));
    index = end < 0 ? text.length : end;
  }
  let current: string | undefined;
  let quoted = false;
  while (index < text.length) {
    const char = text[index] ?? '';
    if ((char === ' ' || char === '\t') && !quoted) {
      if (current !== undefined) args.push(current);
      current = undefined;
      index += 1;
    } else if (char === '\\') {
      let count = 0;
      while (text[index] === '\\') {
        count += 1;
        index += 1;
      }
      if (text[index] === '"') {
        current = (current ?? '') + '\\'.repeat(Math.floor(count / 2));
        if (count % 2 === 1) {
          current += '"';
          index += 1;
        }
      } else {
        current = (current ?? '') + '\\'.repeat(count);
      }
    } else if (char === '"') {
      current ??= '';
      if (quoted && text[index + 1] === '"') {
        current += '"';
        index += 2;
      } else {
        quoted = !quoted;
        index += 1;
      }
    } else {
      current = (current ?? '') + char;
      index += 1;
    }
  }
  if (current !== undefined) args.push(current);
  return args;
}

function parseListing(output: string): ListedProcess[] {
  let value: unknown;
  try {
    value = JSON.parse(output.trim() || '[]');
  } catch {
    return [];
  }
  const rows = Array.isArray(value) ? value : [value];
  return rows.filter((row): row is ListedProcess => {
    if (typeof row !== 'object' || row === null) return false;
    const { pid, ppid, start, command } = row as Partial<ListedProcess>;
    return Number.isInteger(pid) && Number.isInteger(ppid) && Number.isInteger(start) && (typeof command === 'string' || command === null);
  });
}

function listeningPortOf(localAddress: string): number | undefined {
  const port = Number(/:(\d+)$/.exec(localAddress)?.[1]);
  return Number.isInteger(port) ? port : undefined;
}

export class WindowsProcessReader {
  readonly #markerDir: string;
  readonly #run: WindowsToolRunner;

  constructor(options: WindowsProcessReaderOptions) {
    this.#markerDir = options.markerDir;
    this.#run = options.run ?? runWindowsTool;
  }

  async readProcesses(): Promise<ProcessFacts[]> {
    const [listing, records] = await Promise.all([
      this.#run(powershellPath(), powershellArgs(LIST_SCRIPT)),
      readProcessMarkerRecords(this.#markerDir),
    ]);
    const recordByPid = new Map(records.map((record) => [record.pid, record]));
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
    return Promise.all(
      parseListing(listing).map(async ({ pid, ppid, start, command }) => {
        const fact: ProcessFacts = {
          pid,
          ppid,
          startTicks: String(start),
          startedAt: start,
          argv: splitWindowsCommandLine(command ?? ''),
          markers: { testServer: false },
        };
        // A record written before this process started belongs to an ended process with the same pid.
        const record = recordByPid.get(pid);
        if (record && start <= record.writtenAt) {
          fact.markers = record.markers;
          fact.cwd = record.cwd;
          if (record.environment !== undefined) fact.environment = record.environment;
          const packageName = await packageNameOf(record.cwd);
          if (packageName !== undefined) fact.cwdPackageName = packageName;
        }
        return fact;
      }),
    );
  }

  async readListeningPorts(pids: Iterable<number>): Promise<Map<number, number[]>> {
    const wanted = new Set(pids);
    const ports = new Map<number, number[]>();
    if (wanted.size === 0) return ports;
    const output = await this.#run(netstatPath(), ['-a', '-n', '-o', '-p', 'TCP']).catch(() => '');
    const output6 = await this.#run(netstatPath(), ['-a', '-n', '-o', '-p', 'TCPv6']).catch(() => '');
    const found = new Map<number, Set<number>>();
    for (const line of `${output}\n${output6}`.split(/\r?\n/)) {
      const fields = line.trim().split(/\s+/);
      // Listening rows have foreign port 0; the state word is localized, so it is not read.
      if (fields[0] !== 'TCP' || fields.length < 5) continue;
      const pid = Number(fields[fields.length - 1]);
      const port = listeningPortOf(fields[1] ?? '');
      if (!wanted.has(pid) || port === undefined || listeningPortOf(fields[2] ?? '') !== 0) continue;
      found.set(pid, (found.get(pid) ?? new Set<number>()).add(port));
    }
    for (const [pid, set] of found) ports.set(pid, [...set].sort((a, b) => a - b));
    return ports;
  }

  async isRunning(pid: number, startTicks: string): Promise<boolean> {
    if (!Number.isInteger(pid) || pid < 1) return false;
    const output = await this.#run(powershellPath(), powershellArgs(startScript(pid))).catch(() => '');
    return output.trim() !== '' && output.trim() === startTicks;
  }
}
