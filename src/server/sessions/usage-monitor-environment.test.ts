// Usage of WSL sessions, plan-windows_native/REQ-82: the transcript of a hosted or external WSL session is read in the
// Claude Code folder of its distribution. Fake distribution folders: runs on every platform.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ExternalSessionChange, ExternalSessionSummary } from '../external/external-session-scanner.js';
import { TranscriptReader } from '../external/transcript-reader.js';
import { tempDir } from '../test-support.js';
import { SessionStateTracker } from './session-state-tracker.js';
import { UsageMonitor } from './usage-monitor.js';

class FakeScanner {
  readonly sessions = new Map<string, ExternalSessionSummary>();
  readonly #listeners = new Set<(change: ExternalSessionChange) => void>();

  list(): ExternalSessionSummary[] {
    return [...this.sessions.values()];
  }

  onChange(listener: (change: ExternalSessionChange) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  put(session: ExternalSessionSummary): void {
    this.sessions.set(session.id, session);
    for (const listener of this.#listeners) listener({ type: 'session', session });
  }
}

const response = (key: string, input: number) =>
  `${JSON.stringify({
    type: 'assistant',
    uuid: `line-${key}`,
    isSidechain: false,
    message: { id: `msg_${key}`, model: 'claude-haiku-5-5', usage: { input_tokens: input, output_tokens: 7, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } },
  })}\n`;

async function writeTranscript(claudeDir: string, folder: string, id: string, text: string): Promise<void> {
  const file = path.join(claudeDir, 'projects', folder.replace(/[^A-Za-z0-9]/g, '-'), `${id}.jsonl`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text);
}

const dirs: string[] = [];
let localClaudeDir: string;
let ubuntuClaudeDir: string;
let reader: TranscriptReader;
let monitor: UsageMonitor | undefined;

beforeEach(async () => {
  localClaudeDir = await tempDir('ai-client-usage-env-local-');
  const ubuntuRoot = await tempDir('ai-client-usage-env-ubuntu-');
  dirs.push(localClaudeDir, ubuntuRoot);
  ubuntuClaudeDir = path.join(ubuntuRoot, 'home', 'me', '.claude');
  await mkdir(ubuntuClaudeDir, { recursive: true });
  reader = new TranscriptReader({
    claudeDir: localClaudeDir,
    wsl: { runningClaudeFolders: async () => [{ distribution: 'Ubuntu', claudeDir: ubuntuClaudeDir, procDir: path.join(ubuntuRoot, 'proc') }] },
  });
});

afterEach(async () => {
  monitor?.stop();
  monitor = undefined;
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe('UsageMonitor with WSL sessions', () => {
  it('a hosted WSL session gets the usage of its transcript in its distribution, not of the local folder', async () => {
    const tracker = new SessionStateTracker();
    tracker.track({ id: 'hosted-wsl', cwd: '/home/me/demo', environment: 'Ubuntu', onExit: () => undefined });
    tracker.applyHookEvent('hosted-wsl', { hook_event_name: 'UserPromptSubmit', prompt: 'Run the tests', session_id: 'claude-wsl-1' });
    await writeTranscript(ubuntuClaudeDir, '/home/me/demo', 'claude-wsl-1', response('u1', 1000));
    await writeTranscript(localClaudeDir, '/home/me/demo', 'claude-wsl-1', response('l1', 5));
    monitor = new UsageMonitor({ tracker, scanner: new FakeScanner(), reader });
    await monitor.poll();
    expect(monitor.get('hosted-wsl')?.tokens).toEqual({ input: 1000, output: 7, cacheWrite: 0, cacheRead: 0 });
    expect(monitor.get('hosted-wsl')?.cost).toEqual({ usd: expect.any(Number), incomplete: false });
  });

  it('an external WSL session gets the usage of its transcript in the distribution of its summary', async () => {
    const id = '0a1b2c3d-0000-4000-8000-000000000001';
    const scanner = new FakeScanner();
    scanner.put({ id, folder: '/home/me/demo', label: 'external', state: 'idle', lastActivity: '2026-12-09T09:00:00.000Z', external: true, environment: 'Ubuntu' });
    await writeTranscript(ubuntuClaudeDir, '/home/me/demo', id, response('e1', 2000));
    await writeTranscript(localClaudeDir, '/home/me/demo', id, response('e2', 3));
    monitor = new UsageMonitor({ tracker: new SessionStateTracker(), scanner, reader });
    await monitor.poll();
    expect(monitor.get(id)?.tokens).toEqual({ input: 2000, output: 7, cacheWrite: 0, cacheRead: 0 });
  });

  it('a Windows session keeps reading the local folder', async () => {
    const tracker = new SessionStateTracker();
    tracker.track({ id: 'hosted-win', cwd: 'C:\\work\\demo', environment: 'Windows', onExit: () => undefined });
    tracker.applyHookEvent('hosted-win', { hook_event_name: 'UserPromptSubmit', prompt: 'Run the tests', session_id: 'claude-win-1' });
    await writeTranscript(localClaudeDir, 'C:\\work\\demo', 'claude-win-1', response('w1', 400));
    monitor = new UsageMonitor({ tracker, scanner: new FakeScanner(), reader });
    await monitor.poll();
    expect(monitor.get('hosted-win')?.tokens).toEqual({ input: 400, output: 7, cacheWrite: 0, cacheRead: 0 });
  });
});
