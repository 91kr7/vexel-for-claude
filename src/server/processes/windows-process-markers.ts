import { unlinkSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseMarkers, type ProcessMarkers } from './process-reader.js';

export interface ProcessMarkerRecord {
  pid: number;
  writtenAt: number;
  cwd: string;
  markers: ProcessMarkers;
  /** The WSL distribution of a session that runs there. */
  environment?: string;
}

interface MarkedSession {
  id: string;
  pid: number;
  cwd: string;
  environment?: string | undefined;
  onExit(listener: () => void): unknown;
}

export interface RecordWindowsProcessesOptions {
  dir: string;
  registry: { onSessionStart(listener: (session: MarkedSession) => void): unknown };
  /** The server's environment as it started, launcher marker included. */
  ownEnvironment: NodeJS.ProcessEnv;
  ownPid?: number;
  ownCwd?: string;
  /** The environment the sessions inherit, read at each session start. */
  sessionEnvironment?: () => NodeJS.ProcessEnv;
  isAlive?: (pid: number) => boolean;
}

const SESSION_ID_VARIABLE = 'AI_CLIENT_SESSION_ID';
const RECORD_FILE = /^(\d+)\.json$/;

export function processMarkerDirOf(dataDir: string): string {
  return path.join(dataDir, 'processes');
}

export function markersOfEnvironment(env: NodeJS.ProcessEnv): ProcessMarkers {
  return parseMarkers(
    Object.entries(env)
      .filter(([, value]) => value !== undefined)
      .map(([name, value]) => `${name}=${value}`)
      .join('\0'),
  );
}

function isRecord(value: unknown): value is ProcessMarkerRecord {
  if (typeof value !== 'object' || value === null) return false;
  const { pid, writtenAt, cwd, markers, environment } = value as Partial<ProcessMarkerRecord>;
  return (
    Number.isInteger(pid) &&
    typeof writtenAt === 'number' &&
    Number.isFinite(writtenAt) &&
    typeof cwd === 'string' &&
    typeof markers === 'object' &&
    markers !== null &&
    typeof markers.testServer === 'boolean' &&
    (environment === undefined || typeof environment === 'string')
  );
}

export async function readProcessMarkerRecords(dir: string): Promise<ProcessMarkerRecord[]> {
  const entries = await readdir(dir).catch(() => [] as string[]);
  const records = await Promise.all(
    entries
      .filter((entry) => RECORD_FILE.test(entry))
      .map(async (entry) => {
        try {
          const value: unknown = JSON.parse(await readFile(path.join(dir, entry), 'utf8'));
          return isRecord(value) && `${value.pid}.json` === entry ? value : undefined;
        } catch {
          return undefined;
        }
      }),
  );
  return records.filter((record): record is ProcessMarkerRecord => record !== undefined);
}

function defaultIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as { code?: unknown }).code === 'EPERM';
  }
}

export async function recordWindowsProcesses(options: RecordWindowsProcessesOptions): Promise<void> {
  const { dir, registry, ownEnvironment } = options;
  const ownPid = options.ownPid ?? process.pid;
  const sessionEnvironment = options.sessionEnvironment ?? (() => process.env);
  const isAlive = options.isAlive ?? defaultIsAlive;
  const written = new Set<number>();
  const fileOf = (pid: number) => path.join(dir, `${pid}.json`);

  const write = async (pid: number, cwd: string, markers: ProcessMarkers, environment?: string) => {
    const record: ProcessMarkerRecord = { pid, writtenAt: Date.now(), cwd, markers, ...(environment !== undefined && { environment }) };
    const temporary = `${fileOf(pid)}.${ownPid}.tmp`;
    written.add(pid);
    try {
      await writeFile(temporary, JSON.stringify(record));
      await rename(temporary, fileOf(pid));
    } catch {
      await unlink(temporary).catch(() => undefined);
    }
  };
  const remove = async (pid: number) => {
    written.delete(pid);
    await unlink(fileOf(pid)).catch(() => undefined);
  };

  await mkdir(dir, { recursive: true }).catch(() => undefined);
  for (const record of await readProcessMarkerRecords(dir)) {
    if (record.pid !== ownPid && !isAlive(record.pid)) await unlink(fileOf(record.pid)).catch(() => undefined);
  }
  await write(ownPid, options.ownCwd ?? process.cwd(), markersOfEnvironment(ownEnvironment));

  registry.onSessionStart((session) => {
    const markers = markersOfEnvironment({ ...sessionEnvironment(), [SESSION_ID_VARIABLE]: session.id });
    const recorded = write(session.pid, session.cwd, markers, session.environment);
    session.onExit(() => void recorded.then(() => remove(session.pid)));
  });

  process.once('exit', () => {
    for (const pid of written) {
      try {
        unlinkSync(fileOf(pid));
      } catch {
        continue;
      }
    }
  });
}
