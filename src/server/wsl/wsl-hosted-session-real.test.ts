// plan-windows_native/REQ-68, REQ-69, REQ-70, REQ-73, REQ-76 against the real running default distribution, on Windows only.
// Claude Code is a sh fake in a fixture folder under /tmp of the distribution; ~/.claude is never touched and no
// stopped distribution is started.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Session, SessionRegistry } from '../sessions/session-registry.js';
import { waitFor } from '../test-support.js';
import { WslHookRelay } from './wsl-hook-relay.js';
import { distributionPathOf } from './wsl-path.js';
import { buildWslHookSettings, wslHookCommand } from './wsl-session-launch.js';
import { type WslFixture, createWslFixture, runningDistributions } from './wsl-test-support.js';

const runningAtStart = runningDistributions();
const distribution = runningAtStart[0];

describe.runIf(distribution !== undefined)('hosted WSL sessions in a real running distribution', () => {
  const d = distribution!;
  let fixture: WslFixture;
  let relayDir: string;
  let relay: WslHookRelay;
  const delivered: [string, { hook_event_name: string }][] = [];
  const sessions: Session[] = [];

  const registry = (command: string, stopTimeoutMs = 3000) =>
    new SessionRegistry({
      stopTimeoutMs,
      wsl: { relayDir, run: (name, argv) => fixture.access.run(name, argv), relay, command },
    });

  async function end(session: Session) {
    if (!session.exited) session.stop();
    await waitFor(() => session.exited, 'session end', 20_000);
  }

  beforeAll(async () => {
    fixture = await createWslFixture(d);
    relayDir = `${fixture.root}/relay`;
    relay = new WslHookRelay({ relayDir, deliver: (sessionId, event) => delivered.push([sessionId, event]) });
  }, 60_000);

  afterAll(async () => {
    for (const session of sessions) await end(session).catch(() => undefined);
    relay?.stop();
    await fixture?.remove();
    expect(runningDistributions()).toEqual(runningAtStart);
  }, 60_000);

  // plan-windows_native/REQ-76
  it('gives the same path as wslpath -u inside the distribution', async () => {
    const windowsPaths = ['C:\\Users\\me\\My Docs\\plan.md', 'C:\\Windows', 'c:/data/x y.txt', `\\\\wsl.localhost\\${d}\\home\\me\\a.txt`];
    for (const windowsPath of windowsPaths) {
      const real = await fixture.access.run(d, ['wslpath', '-u', windowsPath]);
      expect(real.exitCode, windowsPath).toBe(0);
      expect(distributionPathOf(windowsPath, d), windowsPath).toBe(real.stdout.trim());
    }
  }, 60_000);

  // plan-windows_native/REQ-68: the folder check of a distribution, Windows drives included
  it('checks folders of the distribution: its own folders and the Windows drives under /mnt', async () => {
    expect(await fixture.access.isFolder(d, fixture.project)).toBe(true);
    expect(await fixture.access.isFolder(d, '/mnt/c')).toBe(true);
    expect(await fixture.access.isFolder(d, `${fixture.root}/fake-claude`)).toBe(false);
    expect(await fixture.access.isFolder(d, `${fixture.root}/missing`)).toBe(false);
  }, 60_000);

  // plan-windows_native/REQ-69, REQ-86
  it('runs Claude Code in the folder through the login shell of the user, with the WSL hook settings and no Linux app marker; its hooks reach the backend', async () => {
    const session = registry(fixture.fakeClaude).start(fixture.project, undefined, d);
    sessions.push(session);
    expect(session.environment).toBe(d);
    expect(session.cwd).toBe(fixture.project);
    expect(session.claudeSessionId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

    const report = await fixture.report(session.id);
    expect(report.cwd).toBe(fixture.project);
    expect(report.session).toBe(session.id);
    expect(report.marker).toBe('unset');
    expect(report.settingsvar).toBe('unset');
    expect(report.args).toBe(`--settings ${relayDir}/hook-settings.json --session-id ${session.claudeSessionId}`);
    expect((await fixture.access.run(d, ['cat', `${relayDir}/pids/${session.id}`])).stdout.trim()).toBe(report.pid);
    expect(JSON.parse((await fixture.access.run(d, ['cat', `${relayDir}/hook-settings.json`])).stdout)).toEqual(buildWslHookSettings(relayDir));

    // The PATH of a login shell of the user (as in a WSL terminal), leaving out the Windows folders WSL appends.
    const loginPath = (await fixture.access.run(d, ['sh', '-c', 'exec "$(getent passwd "$(id -un)" | cut -d: -f7)" -l -c \'printf %s "$PATH"\''])).stdout;
    const fakePath = new Set(report.path!.split(':'));
    for (const entry of loginPath.split(':').filter((folder) => folder !== '' && !folder.startsWith('/mnt/'))) expect(fakePath, entry).toContain(entry);

    await fixture.sendPrompt(session.id, wslHookCommand(relayDir));
    await waitFor(() => delivered.some(([id, event]) => id === session.id && event.hook_event_name === 'UserPromptSubmit'), 'UserPromptSubmit relayed', 20_000);
    await fixture.sendStop(session.id);
    await waitFor(() => delivered.some(([id, event]) => id === session.id && event.hook_event_name === 'Stop'), 'Stop relayed', 20_000);
    expect(delivered.filter(([id]) => id === session.id).map(([, event]) => event.hook_event_name)).toEqual(['UserPromptSubmit', 'Stop']);
    expect(relay.isRunning(d)).toBe(true);

    // plan-windows_native/REQ-70: stop sends SIGTERM to Claude Code inside the distribution
    session.stop();
    await waitFor(() => session.exited, 'session end', 20_000);
    expect(session.stopRequested).toBe(true);
    expect(await fixture.termCount(session.id)).toBe(1);
    expect(await fixture.isAlive(report.pid!)).toBe(false);
  }, 90_000);

  // plan-windows_native/REQ-70
  it('ends a Claude Code that ignores SIGTERM with SIGKILL after the stop timeout', async () => {
    const session = registry(fixture.stubbornClaude, 2000).start(fixture.project, undefined, d);
    sessions.push(session);
    const report = await fixture.report(session.id);
    expect(await fixture.isAlive(report.pid!)).toBe(true);
    const stoppedAt = Date.now();
    session.stop();
    await waitFor(() => session.exited, 'session end', 30_000);
    expect(Date.now() - stoppedAt).toBeGreaterThanOrEqual(1500);
    expect(await fixture.isAlive(report.pid!)).toBe(false);
  }, 90_000);

  // plan-windows_native/REQ-70
  it('ends the session through its console when the signal cannot be sent', async () => {
    const session = registry(fixture.stubbornClaude, 2000).start(fixture.project, undefined, d);
    sessions.push(session);
    await fixture.report(session.id);
    await fixture.access.run(d, ['rm', '-f', `${relayDir}/pids/${session.id}`]);
    session.stop();
    await waitFor(() => session.exited, 'session end', 30_000);
    expect(session.exited).toBe(true);
  }, 90_000);

  // plan-windows_native/REQ-69, REQ-73
  it('resumes a past session of the distribution inside it, with --resume and no new session id', async () => {
    const session = registry(fixture.fakeClaude).start(fixture.project, { sessionId: 'terminal-session-1', firstUserMessage: 'hello' }, d);
    sessions.push(session);
    const report = await fixture.report(session.id);
    expect(report.args).toBe(`--settings ${relayDir}/hook-settings.json --resume terminal-session-1`);
    expect(report.cwd).toBe(fixture.project);
    expect(session.claudeSessionId).toBeUndefined();
    await end(session);
  }, 90_000);
});
