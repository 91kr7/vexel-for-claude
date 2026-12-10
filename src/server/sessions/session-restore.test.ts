// Tests of SessionRestore, from its spec. The tracker is the real one: a session that ends leaves the open ones as in the app.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { delay, tempDir, waitFor } from '../test-support.js';
import { WINDOWS_ENVIRONMENT } from '../wsl/wsl-path.js';
import { SessionRestore } from './session-restore.js';
import { SessionStateTracker } from './session-state-tracker.js';

const SHORT_DELAY_MS = 50;
const NEVER_MS = 600_000;

interface Item {
  id: string;
  distribution?: string;
}

let root: string;
let dataDir: string;
let tracker: SessionStateTracker;
const exits = new Map<string, () => void>();
const loaded: SessionRestore[] = [];

beforeEach(async () => {
  root = await tempDir('ai-client-session-restore-');
  dataDir = path.join(root, 'data');
  tracker = new SessionStateTracker();
});

afterEach(async () => {
  for (const restore of loaded.splice(0)) await restore.stop();
  exits.clear();
  await rm(root, { recursive: true, force: true });
});

const file = () => path.join(dataDir, 'session-restore.json');
const saved = async () => JSON.parse(await readFile(file(), 'utf8')) as unknown;
const none = () => Promise.resolve(new Set<string>());
/** Content of the file; a plain id stands for a session with no distribution. */
const state = (enabled: boolean, startDistributions: boolean, ...sessions: (string | Item)[]) => ({
  enabled,
  startDistributions,
  sessions: sessions.map((item) => (typeof item === 'string' ? { id: item } : item)),
});
const on = (...sessions: (string | Item)[]) => state(true, false, ...sessions);

/** A hosted session of the Claude Code session `claudeSessionId`. */
function open(claudeSessionId: string, environment?: string): void {
  tracker.track({
    id: `client-${claudeSessionId}`,
    cwd: `/projects/${claudeSessionId}`,
    claudeSessionId,
    environment,
    onExit: (listener) => void exits.set(claudeSessionId, listener),
  });
}

const end = (claudeSessionId: string) => exits.get(claudeSessionId)?.();

async function write(content: unknown): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  await writeFile(file(), typeof content === 'string' ? content : JSON.stringify(content));
}

async function load(saveDelayMs = SHORT_DELAY_MS): Promise<SessionRestore> {
  const restore = await SessionRestore.load({ dataDir, tracker, saveDelayMs });
  loaded.push(restore);
  return restore;
}

/** Loads and ends the restore, so that the open sessions are recorded. */
async function started(saveDelayMs = SHORT_DELAY_MS): Promise<SessionRestore> {
  const restore = await load(saveDelayMs);
  await restore.restore({ runningElsewhere: none, resume: async (id) => open(id) });
  return restore;
}

async function waitForSaved(expected: unknown): Promise<void> {
  await vi.waitFor(async () => expect(await saved()).toEqual(expected), { timeout: 8000, interval: 20 });
}

/** A resume held open until `finish`, with the ids it was asked for. */
function heldResume() {
  const held = {
    asked: [] as string[],
    finish: () => {},
    resume: (id: string) => {
      held.asked.push(id);
      return new Promise<void>((resolve) => (held.finish = resolve));
    },
  };
  return held;
}

describe('SessionRestore load', () => {
  it('has both choices off with no file, resumes nothing and writes nothing', async () => {
    const resume = vi.fn(async () => undefined);
    const restore = await load();
    expect(restore.choices).toEqual({ enabled: false, startDistributions: false });
    await restore.restore({ runningElsewhere: none, resume });
    expect(resume).not.toHaveBeenCalled();
    await expect(readdir(dataDir)).rejects.toThrow();
  });

  it.each([
    ['not JSON', '{ "enabled": true'],
    ['empty', ''],
    ['null', 'null'],
    ['an array', '[]'],
    ['a string', '"enabled"'],
    ['non-boolean choices', { enabled: 'true', startDistributions: 1, sessions: [{ id: 'a' }] }],
  ])('has both choices off with an invalid file (%s), resumes nothing and leaves the file as it is', async (_case, content) => {
    await write(content);
    const before = await readFile(file(), 'utf8');
    const resume = vi.fn(async () => undefined);
    const restore = await load();
    expect(restore.choices).toEqual({ enabled: false, startDistributions: false });
    await restore.restore({ runningElsewhere: none, resume });
    expect(resume).not.toHaveBeenCalled();
    expect(await readFile(file(), 'utf8')).toBe(before);
  });

  it.each([
    [true, true],
    [true, false],
    [false, true],
  ])('reads the saved choices (enabled %s, startDistributions %s)', async (enabled, startDistributions) => {
    await write(state(enabled, startDistributions));
    expect((await load()).choices).toEqual({ enabled, startDistributions });
  });

  it.each([['a'], [[1, null, 'a', {}, { id: 2 }]]])('with no usable saved session (%j) restores nothing and does not fail', async (sessions) => {
    await write({ enabled: true, startDistributions: true, sessions });
    const resume = vi.fn(async () => undefined);
    await (await load()).restore({ runningElsewhere: none, resume });
    expect(resume).not.toHaveBeenCalled();
  });

  it('gives a copy of the choices', async () => {
    const restore = await load();
    restore.choices.enabled = true;
    expect(restore.choices.enabled).toBe(false);
  });
});

describe('SessionRestore choose', () => {
  it('turned on saves the sessions open now, and leaves only its own file', async () => {
    const restore = await started(NEVER_MS);
    open('a');
    open('b');
    await restore.choose({ enabled: true });
    expect(restore.choices).toEqual({ enabled: true, startDistributions: false });
    expect(await saved()).toEqual(on('a', 'b'));
    expect(await readdir(dataDir)).toEqual(['session-restore.json']);
  });

  it('turned off clears the saved sessions and keeps startDistributions; later changes and the stop save none', async () => {
    const restore = await started();
    open('a');
    await restore.choose({ enabled: true, startDistributions: true });
    expect(await saved()).toEqual(state(true, true, 'a'));
    await restore.choose({ enabled: false });
    expect(restore.choices).toEqual({ enabled: false, startDistributions: true });
    expect(await saved()).toEqual(state(false, true));
    open('b');
    await delay(SHORT_DELAY_MS * 4);
    await restore.stop();
    expect(await saved()).toEqual(state(false, true));
  });

  it('startDistributions alone keeps the other choice and the saved sessions', async () => {
    const restore = await started();
    open('a');
    await restore.choose({ enabled: true });
    await restore.choose({ startDistributions: true });
    expect(await saved()).toEqual(state(true, true, 'a'));
    await restore.choose({ startDistributions: false });
    expect(await saved()).toEqual(on('a'));
  });

  it('with no change writes nothing', async () => {
    const restore = await started();
    await restore.choose({ enabled: false });
    await restore.choose({ startDistributions: false });
    await restore.choose({});
    await expect(readdir(dataDir)).rejects.toThrow();
  });

  it('is read again by the next start', async () => {
    const restore = await started();
    await restore.choose({ enabled: true, startDistributions: true });
    expect((await load()).choices).toEqual({ enabled: true, startDistributions: true });
  });

  // "Resolves once saved": a save that failed left nothing saved, so the retry of the user must save.
  it('rejects when the save fails, and choosing the same again saves it', async () => {
    const restore = await started(NEVER_MS);
    await writeFile(dataDir, 'a file where the data folder goes');
    await expect(restore.choose({ enabled: true })).rejects.toThrow();
    await rm(dataDir);
    await restore.choose({ enabled: true });
    expect(await saved()).toEqual(on());
  });
});

describe('SessionRestore saving while the option is on', () => {
  it('saves a session opened after the change', async () => {
    await write(on());
    await started();
    open('a');
    await waitForSaved(on('a'));
    open('b');
    await waitForSaved(on('a', 'b'));
  });

  it('saves the Claude Code session id that the first hook event brings', async () => {
    await write(on());
    await started();
    tracker.track({ id: 'client-1', cwd: '/projects/demo', onExit: () => undefined });
    tracker.applyHookEvent('client-1', { hook_event_name: 'SessionStart', session_id: 'claude-1' });
    await waitForSaved(on('claude-1'));
  });

  it('drops a session that ended or that the user terminated', async () => {
    await write(on());
    await started();
    open('a');
    open('b');
    await waitForSaved(on('a', 'b'));
    end('a');
    await waitForSaved(on('b'));
  });

  it('saves the distribution of a WSL session, and none for a session of Windows', async () => {
    tracker = new SessionStateTracker({ environment: WINDOWS_ENVIRONMENT });
    await write(on());
    await started();
    open('windows');
    open('wsl', 'Ubuntu');
    await waitForSaved(on('windows', { id: 'wsl', distribution: 'Ubuntu' }));
  });

  // A crash loses at most the delay: changes that keep coming do not put the save off.
  it('saves during changes that never stop', async () => {
    await write(on());
    await started(500);
    let count = 0;
    await vi.waitFor(
      async () => {
        open(`s${(count += 1)}`);
        expect(JSON.stringify(await saved())).toContain('"s1"');
      },
      { timeout: 8000, interval: 20 },
    );
  });

  it('writes nothing while the option is off', async () => {
    await started();
    open('a');
    await delay(SHORT_DELAY_MS * 4);
    await expect(readdir(dataDir)).rejects.toThrow();
  });
});

describe('SessionRestore stop', () => {
  it('saves at once the sessions open now, and keeps them when they end after it', async () => {
    await write(on());
    const restore = await started(NEVER_MS);
    open('a');
    open('b', 'Ubuntu');
    open('c');
    end('c');
    await restore.stop();
    const kept = on('a', { id: 'b', distribution: 'Ubuntu' });
    expect(await saved()).toEqual(kept);
    end('a');
    end('b');
    open('d');
    await restore.stop();
    expect(await saved()).toEqual(kept);
  });

  it('ignores the sessions that end after it, also once the save delay is over', async () => {
    await write(on());
    const restore = await started();
    open('a');
    await waitForSaved(on('a'));
    await restore.stop();
    end('a');
    await delay(SHORT_DELAY_MS * 4);
    expect(await saved()).toEqual(on('a'));
  });

  it('during the restore keeps the saved sessions as they were and resumes no more', async () => {
    const before = on('a', { id: 'b', distribution: 'Ubuntu' }, 'c');
    await write(before);
    const restore = await load();
    const held = heldResume();
    const restoring = restore.restore({ runningElsewhere: none, resume: held.resume });
    await waitFor(() => held.asked.length === 1, 'first resume');
    await restore.stop();
    open('a');
    held.finish();
    await restoring;
    end('a');
    await delay(SHORT_DELAY_MS * 4);
    expect(held.asked).toEqual(['a']);
    expect(await saved()).toEqual(before);
  });

  it('during the start of a distribution resumes no session and keeps the saved ones', async () => {
    const before = state(true, true, { id: 'a', distribution: 'Ubuntu' });
    await write(before);
    const restore = await load();
    let begin = () => {};
    const startDistribution = vi.fn(() => new Promise<void>((resolve) => (begin = resolve)));
    const resume = vi.fn(async () => undefined);
    const restoring = restore.restore({ runningElsewhere: none, startDistribution, resume });
    await waitFor(() => startDistribution.mock.calls.length === 1, 'start of the distribution');
    await restore.stop();
    begin();
    await restoring;
    expect(resume).not.toHaveBeenCalled();
    expect(await saved()).toEqual(before);
  });

  it('before the restore begins resumes nothing and keeps the saved sessions', async () => {
    await write(on('a'));
    const restore = await load();
    const resume = vi.fn(async () => undefined);
    await restore.stop();
    await restore.restore({ runningElsewhere: none, resume });
    expect(resume).not.toHaveBeenCalled();
    expect(await saved()).toEqual(on('a'));
  });
});

describe('SessionRestore restore', () => {
  it('resumes the saved sessions in their order, one after the other', async () => {
    await write(on('c', 'a', 'b'));
    const restore = await load();
    const held = heldResume();
    const restoring = restore.restore({ runningElsewhere: none, resume: held.resume });
    for (const asked of [['c'], ['c', 'a'], ['c', 'a', 'b']]) {
      await waitFor(() => held.asked.length >= asked.length, `resume of ${asked.at(-1)}`);
      await delay(30);
      expect(held.asked).toEqual(asked);
      held.finish();
    }
    await restoring;
  });

  it('skips a session that runs outside the app, and one already live', async () => {
    await write(on('a', 'elsewhere', 'live', 'b'));
    open('live');
    const restore = await load();
    const resume = vi.fn(async (_id: string) => undefined);
    await restore.restore({ runningElsewhere: async () => new Set(['elsewhere']), resume });
    expect(resume.mock.calls.map(([id]) => id)).toEqual(['a', 'b']);
  });

  it('a resume that fails reports its session and does not block the next; the failed one leaves the saved sessions', async () => {
    await write(on('a', 'bad', 'b'));
    const restore = await load();
    const failure = new Error('no such session');
    const onError = vi.fn();
    await restore.restore({
      runningElsewhere: none,
      resume: async (id) => {
        if (id === 'bad') throw failure;
        open(id);
      },
      onError,
    });
    expect(onError.mock.calls).toEqual([['bad', failure]]);
    await waitForSaved(on('a', 'b'));
  });

  it('never fails: with no onError, and when the running sessions cannot be read', async () => {
    await write(on('a', 'b'));
    const restore = await load();
    const resume = vi.fn(async (_id: string) => Promise.reject(new Error('no')));
    await expect(restore.restore({ runningElsewhere: () => Promise.reject(new Error('unreadable')), resume })).resolves.toBeUndefined();
    expect(resume).toHaveBeenCalledTimes(2);
  });

  it('turned off meanwhile, resumes no more and keeps none saved', async () => {
    await write(on('a', 'b'));
    const restore = await load();
    const held = heldResume();
    const restoring = restore.restore({ runningElsewhere: none, resume: held.resume });
    await waitFor(() => held.asked.length === 1, 'first resume');
    await restore.choose({ enabled: false });
    held.finish();
    await restoring;
    expect(held.asked).toEqual(['a']);
    expect(await saved()).toEqual(state(false, false));
  });

  it('records the open sessions only once it ended', async () => {
    await write(on('a', 'b'));
    const restore = await load();
    const held = heldResume();
    const restoring = restore.restore({ runningElsewhere: none, resume: held.resume });
    await waitFor(() => held.asked.length === 1, 'first resume');
    open('a');
    open('new');
    await delay(SHORT_DELAY_MS * 4);
    expect(await saved()).toEqual(on('a', 'b'));
    held.finish();
    await waitFor(() => held.asked.length === 2, 'second resume');
    open('b');
    held.finish();
    await restoring;
    await waitForSaved(on('a', 'new', 'b'));
  });

  it('the sessions resumed by one start are restored by the next one', async () => {
    await write(on('a', 'b'));
    await (await started()).stop();
    tracker = new SessionStateTracker();
    const resume = vi.fn(async (_id: string) => undefined);
    await (await load()).restore({ runningElsewhere: none, resume });
    expect(resume.mock.calls.map(([id]) => id)).toEqual(['a', 'b']);
  });
});

describe('SessionRestore restore of WSL sessions', () => {
  const MIXED: (string | Item)[] = [
    'windows',
    { id: 'u1', distribution: 'Ubuntu' },
    { id: 'd1', distribution: 'Debian' },
    { id: 'u2', distribution: 'Ubuntu' },
  ];

  /** Runs the restore and gives its steps in order. */
  async function steps(content: unknown, startFails = false, elsewhere: string[] = []) {
    await write(content);
    const restore = await load();
    const log: string[] = [];
    const onError = vi.fn((subject: string, _error: unknown) => void log.push(`error ${subject}`));
    const failure = new Error('did not start');
    await restore.restore({
      runningElsewhere: async () => new Set(elsewhere),
      startDistribution: async (distribution) => {
        log.push(`start ${distribution}`);
        await delay(10);
        if (startFails) throw failure;
        log.push(`started ${distribution}`);
      },
      resume: async (id) => void log.push(`resume ${id}`),
      onError,
    });
    return { log, onError, failure };
  }

  it('with startDistributions off no start is ever asked, and each resume is tried', async () => {
    expect((await steps(state(true, false, ...MIXED))).log).toEqual(['resume windows', 'resume u1', 'resume d1', 'resume u2']);
  });

  it('with startDistributions on each distribution starts once, before the resume of its first session', async () => {
    expect((await steps(state(true, true, ...MIXED))).log).toEqual([
      'resume windows',
      'start Ubuntu',
      'started Ubuntu',
      'resume u1',
      'start Debian',
      'started Debian',
      'resume d1',
      'resume u2',
    ]);
  });

  it('a start that fails calls onError with the distribution, and the resumes are tried all the same', async () => {
    const { log, onError, failure } = await steps(state(true, true, ...MIXED), true);
    expect(log).toEqual(['resume windows', 'start Ubuntu', 'error Ubuntu', 'resume u1', 'start Debian', 'error Debian', 'resume d1', 'resume u2']);
    expect(onError.mock.calls).toEqual([
      ['Ubuntu', failure],
      ['Debian', failure],
    ]);
  });

  it('starts no distribution with the restore off', async () => {
    expect((await steps(state(false, true, ...MIXED))).log).toEqual([]);
  });

  it('starts no distribution for a session that is skipped', async () => {
    expect((await steps(state(true, true, { id: 'u1', distribution: 'Ubuntu' }), false, ['u1'])).log).toEqual([]);
  });

  it('with startDistributions on and no way to start one, resumes all the same', async () => {
    await write(state(true, true, { id: 'u1', distribution: 'Ubuntu' }));
    const resume = vi.fn(async (_id: string) => undefined);
    await (await load()).restore({ runningElsewhere: none, resume });
    expect(resume).toHaveBeenCalledWith('u1');
  });
});
