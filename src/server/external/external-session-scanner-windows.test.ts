// plan-windows_native/REQ-4, REQ-9: the folder of an external session goes through the Windows folder form.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RunningSessionFile } from '../history/external-session-check.js';
import { ExternalSessionScanner } from './external-session-scanner.js';

const SCAN_TIME = new Date('2026-12-09T09:00:00.000Z');
const scanners: ExternalSessionScanner[] = [];

function scannerOf(files: RunningSessionFile[]): ExternalSessionScanner {
  const scanner = new ExternalSessionScanner({
    check: { runningSessions: vi.fn(async () => files.map((file) => ({ ...file }))) } as never,
    history: { get: vi.fn(async () => undefined) } as never,
    hostedPids: () => [],
    hostedSessionIds: () => new Set<string>(),
    now: () => SCAN_TIME,
  });
  scanners.push(scanner);
  return scanner;
}

const file = (pid: number, sessionId: string, cwd: string): RunningSessionFile => ({
  pid,
  sessionId,
  cwd,
  kind: 'interactive',
  status: 'idle',
  updatedAt: SCAN_TIME.getTime(),
});

afterEach(() => {
  for (const scanner of scanners.splice(0)) scanner.stop();
});

describe('ExternalSessionScanner folders', () => {
  it('a Windows cwd gives the folder in its Windows form', async () => {
    const scanner = scannerOf([file(101, 'win', 'q:/ai-client-missing/Demo/')]);
    await scanner.scan();
    expect(scanner.get('win')?.folder).toBe('Q:\\ai-client-missing\\Demo');
  });

  it('a Linux cwd stays unchanged', async () => {
    const scanner = scannerOf([file(102, 'linux', '/home/dev/x')]);
    await scanner.scan();
    expect(scanner.get('linux')?.folder).toBe('/home/dev/x');
  });
});
