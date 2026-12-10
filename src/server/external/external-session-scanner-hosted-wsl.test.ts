// A hosted WSL session is never external: plan-windows_native/REQ-69.
import { describe, expect, it } from 'vitest';
import type { RunningSessionFile } from '../history/external-session-check.js';
import { SessionStateTracker } from '../sessions/session-state-tracker.js';
import { ExternalSessionScanner } from './external-session-scanner.js';

const NOW = new Date('2026-12-09T09:00:00.000Z');

const wslFile = (pid: number, sessionId: string): RunningSessionFile => ({
  pid,
  sessionId,
  cwd: '/home/me/demo',
  kind: 'interactive',
  status: 'busy',
  updatedAt: NOW.getTime(),
  distribution: 'Ubuntu',
});

function scannerOf(files: RunningSessionFile[], hosted: Set<string>) {
  return new ExternalSessionScanner({
    check: { runningSessions: async () => files.map((file) => ({ ...file })) },
    history: { get: async () => undefined },
    hostedPids: () => [],
    hostedSessionIds: () => hosted,
    environment: 'Windows',
    now: () => NOW,
  });
}

describe('ExternalSessionScanner and hosted WSL sessions', () => {
  it('leaves out a file of a distribution whose session id this app hosts, and keeps the other WSL files', async () => {
    const scanner = scannerOf([wslFile(100, 'hosted-cc'), wslFile(101, 'terminal-cc')], new Set(['hosted-cc']));
    await scanner.scan();
    expect(scanner.get('hosted-cc')).toBeUndefined();
    expect(scanner.get('terminal-cc')).toMatchObject({ external: true, environment: 'Ubuntu' });
  });

  it('the Claude Code session id given at the start of a hosted WSL session is in the hosted ids, so its file is never external', async () => {
    const tracker = new SessionStateTracker({ environment: 'Windows' });
    tracker.track({ id: 'client-1', cwd: '/home/me/demo', onExit: () => () => {}, environment: 'Ubuntu', claudeSessionId: 'cc-new' });
    expect(tracker.claudeSessionId('client-1')).toBe('cc-new');
    expect(tracker.get('client-1')?.environment).toBe('Ubuntu');
    const scanner = scannerOf([wslFile(200, 'cc-new')], tracker.liveClaudeSessionIds());
    await scanner.scan();
    expect(scanner.get('cc-new')).toBeUndefined();
  });

  it('a hosted WSL session started with a session id keeps it over the id of a resume', () => {
    const tracker = new SessionStateTracker();
    tracker.track({ id: 'client-2', cwd: '/srv', onExit: () => () => {}, environment: 'Ubuntu', claudeSessionId: 'given', resumedFrom: { sessionId: 'resumed' } });
    expect(tracker.claudeSessionId('client-2')).toBe('given');
  });

  it('a local session on a Windows backend has the environment "Windows"', () => {
    const tracker = new SessionStateTracker({ environment: 'Windows' });
    tracker.track({ id: 'client-3', cwd: 'C:\\work', onExit: () => () => {} });
    expect(tracker.get('client-3')?.environment).toBe('Windows');
  });
});
