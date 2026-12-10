// plan-windows_native/REQ-3: hosted sessions in a ConPTY on Windows.
import { execFileSync } from 'node:child_process';
import { copyFile, link, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FAKE_CLI, RecordingViewer, renderLines, tempDir, waitFor } from '../test-support.js';
import { type Session, SessionRegistry } from './session-registry.js';

const started: Session[] = [];
const savedPath = process.env.PATH;
let workDir: string;
let cmdOnly: string;
let both: string;
let exeOnly: string;
// A real settings file in a folder whose name has a space: the fake CLI reads it.
let settingsPath: string;

/** The image name of a running process, or undefined when no process has that pid. */
function imageOf(pid: number): string | undefined {
  const row = execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' }).trim();
  const match = /^"([^"]+)","(\d+)"/.exec(row);
  return match && Number(match[2]) === pid ? match[1]?.toLowerCase() : undefined;
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** A .cmd file that runs the fake CLI with node, as the npm shim of Claude Code runs its CLI. */
const writeFakeCmd = (dir: string, name: string) =>
  writeFile(path.join(dir, `${name}.cmd`), `@echo SID:%AI_CLIENT_SESSION_ID%\r\n@node "${FAKE_CLI}" %*\r\n`);

/** An .exe that is not the fake CLI: node.exe, which opens its REPL with no arguments. */
async function writeNodeExe(dir: string, name: string): Promise<void> {
  const target = path.join(dir, `${name}.exe`);
  await link(process.execPath, target).catch(() => copyFile(process.execPath, target));
}

function start(registry: SessionRegistry, resume?: { sessionId: string }): Session {
  const session = registry.start(workDir, resume);
  started.push(session);
  return session;
}

async function screenOf(session: Session, until: string): Promise<{ viewer: RecordingViewer; text: () => Promise<string> }> {
  const viewer = new RecordingViewer();
  session.attach(viewer);
  const text = async () => (await renderLines(viewer.text)).join('\n');
  const deadline = Date.now() + 15_000;
  while (!(await text()).includes(until)) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${until}; screen:\n${await text()}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return { viewer, text };
}

async function stopAndWait(session: Session): Promise<void> {
  if (session.exited) return;
  session.stop();
  await waitFor(() => session.exited, 'session end', 15_000);
}

describe.runIf(process.platform === 'win32')('SessionRegistry on Windows', () => {
  beforeAll(async () => {
    workDir = await tempDir('ai-client-work-');
    const bins = await tempDir('ai-client-bins-');
    cmdOnly = path.join(bins, 'cmd-only');
    both = path.join(bins, 'both');
    exeOnly = path.join(bins, 'exe-only');
    for (const dir of [cmdOnly, both, exeOnly]) await mkdir(dir);
    await writeFakeCmd(cmdOnly, 'fakeclaude');
    await writeFakeCmd(both, 'fakeclaude');
    await writeNodeExe(both, 'fakeclaude');
    await writeNodeExe(exeOnly, 'fakeclaude');
    const settingsDir = path.join(bins, 'hook dir');
    await mkdir(settingsDir);
    settingsPath = path.join(settingsDir, 's.json');
    await writeFile(settingsPath, JSON.stringify({ hooks: {} }));
  }, 60_000);

  afterEach(() => {
    process.env.PATH = savedPath;
  });

  afterAll(async () => {
    process.env.PATH = savedPath;
    for (const session of started) await stopAndWait(session).catch(() => undefined);
  }, 60_000);

  it('finds <command>.cmd on the PATH and runs it through cmd.exe with the same arguments', async () => {
    process.env.PATH = `${cmdOnly};${savedPath}`;
    const session = start(new SessionRegistry({ command: 'fakeclaude', settingsPath }), { sessionId: 'abc' });
    const screen = await screenOf(session, 'READY');
    const text = await screen.text();
    expect(text).toContain(`CWD:${workDir}`);
    // A row of 120 columns may wrap the arguments.
    expect(text.replaceAll('\n', '')).toContain(`ARGS:${JSON.stringify(['--settings', settingsPath, '--resume', 'abc'])}`);
    expect(text).toContain('TERM:xterm-256color');
    expect(text).toContain('COLORTERM:truecolor');
    expect(text).toContain('SIZE:120x30');
    expect(imageOf(session.pid)).toBe('cmd.exe');
  }, 30_000);

  it('takes the .exe before the .cmd of the same PATH folder', async () => {
    process.env.PATH = `${both};${savedPath}`;
    const session = start(new SessionRegistry({ command: 'fakeclaude' }));
    await screenOf(session, 'Welcome to Node.js');
    expect(imageOf(session.pid)).toBe('fakeclaude.exe');
  }, 30_000);

  it('takes the first PATH folder that has the command, whatever its extension', async () => {
    process.env.PATH = `${cmdOnly};${exeOnly};${savedPath}`;
    const session = start(new SessionRegistry({ command: 'fakeclaude' }));
    await screenOf(session, 'FAKE-CLI');
    expect(imageOf(session.pid)).toBe('cmd.exe');
  }, 30_000);

  it('uses a command given with its path and extension as it is', async () => {
    process.env.PATH = `${exeOnly};${savedPath}`;
    const session = start(new SessionRegistry({ command: path.join(cmdOnly, 'fakeclaude.cmd') }));
    await screenOf(session, 'FAKE-CLI');
    expect(imageOf(session.pid)).toBe('cmd.exe');
  }, 30_000);

  it('the CLI gets the server environment and the session id', async () => {
    process.env.PATH = `${cmdOnly};${savedPath}`;
    process.env.FAKE_CLI_MARK = 'server-env';
    try {
      const session = start(new SessionRegistry({ command: 'fakeclaude' }));
      const text = await (await screenOf(session, 'READY')).text();
      expect(text).toContain('MARK:server-env');
      expect(text).toContain(`SID:${session.id}`);
    } finally {
      delete process.env.FAKE_CLI_MARK;
    }
  }, 30_000);

  it('stop() ends the process and the processes of its console, with no signal and stopRequested set', async () => {
    process.env.PATH = `${cmdOnly};${savedPath}`;
    const session = start(new SessionRegistry({ command: 'fakeclaude', stopTimeoutMs: 5000 }));
    const screen = await screenOf(session, 'READY');
    session.write('/pid\r');
    let cliPid = 0;
    await waitFor(() => {
      cliPid = Number(/PID:(\d+)/.exec(screen.viewer.text)?.[1] ?? 0);
      return cliPid > 0;
    }, 'pid of the fake CLI', 10_000);
    let exits = 0;
    session.onExit(() => (exits += 1));
    const stoppedAt = Date.now();
    session.stop();
    await waitFor(() => session.exited, 'session end', 15_000);
    expect(Date.now() - stoppedAt).toBeLessThan(5000);
    expect(exits).toBe(1);
    expect(screen.viewer.ended).toBe(1);
    expect(session.signal).toBeUndefined();
    expect(session.stopRequested).toBe(true);
    await waitFor(() => !alive(cliPid), 'end of the CLI process in the console', 10_000);
    expect(alive(session.pid)).toBe(false);
  }, 40_000);

  it('a stopped session leaves hostedPids, and stop() after the end has no effect', async () => {
    process.env.PATH = `${cmdOnly};${savedPath}`;
    const registry = new SessionRegistry({ command: 'fakeclaude' });
    const session = start(registry);
    await screenOf(session, 'READY');
    expect(registry.hostedPids()).toEqual([session.pid]);
    await stopAndWait(session);
    expect(registry.hostedPids()).toEqual([]);
    expect(() => session.stop()).not.toThrow();
    expect(registry.get(session.id)).toBe(session);
  }, 30_000);
});
