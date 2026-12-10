// WslSessionLaunch: plan-windows_native/REQ-69, REQ-72, REQ-86.
// The scripts run here with the local POSIX shell (Linux, macOS); on Windows the real distribution runs them (wsl-hosted-session-real.test.ts).
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { hookSettingsOf } from '../sessions/hook-settings.js';
import {
  WSL_SESSION_ID_VARIABLE,
  buildWslHookSettings,
  wslHookCommand,
  wslHookSettingsPath,
  wslSessionLaunch,
  wslSignalCommand,
} from './wsl-session-launch.js';

const RELAY = '/tmp/ai-client-hosted-test';
const base = {
  distribution: 'Ubuntu',
  folder: '/home/me/demo',
  relayDir: RELAY,
  sessionId: 'c0ffee00-1111-2222-3333-444455556666',
  command: 'claude',
  claudeArgs: ['--settings', `${RELAY}/hook-settings.json`, '--session-id', 'abc'],
};

/** Reads back the words of a line of single-quoted shell words. */
function shellWords(line: string): string[] {
  const output = spawnSync('sh', ['-c', `for w in ${line}; do printf '%s\\0' "$w"; done`], { encoding: 'utf8' });
  return output.stdout.split('\0').slice(0, -1);
}

describe('wslSessionLaunch', () => {
  it('runs wsl.exe in the distribution and folder, with sh -c and the relay folder, session id and command line as arguments', () => {
    const launch = wslSessionLaunch(base);
    expect(launch.file).toBe('wsl.exe');
    expect(launch.args.slice(0, 7)).toEqual(['--distribution', 'Ubuntu', '--cd', '/home/me/demo', '--exec', 'sh', '-c']);
    expect(launch.args).toHaveLength(12);
    expect(launch.args.slice(8, 11)).toEqual(['sh', RELAY, base.sessionId]);
    expect(launch.args[11]!.startsWith('exec ')).toBe(true);
  });

  it('puts the client session id and the hook settings in the environment, and forwards them and COLORTERM with WSLENV', () => {
    const { env } = wslSessionLaunch(base);
    expect(WSL_SESSION_ID_VARIABLE).toBe('AI_CLIENT_WINDOWS_SESSION_ID');
    expect(env.AI_CLIENT_WINDOWS_SESSION_ID).toBe(base.sessionId);
    expect(JSON.parse(env.AI_CLIENT_WSL_HOOK_SETTINGS!)).toEqual(buildWslHookSettings(RELAY));
    expect(env.WSLENV!.split(':').sort()).toEqual(['AI_CLIENT_WINDOWS_SESSION_ID/u', 'AI_CLIENT_WSL_HOOK_SETTINGS/u', 'COLORTERM/u']);
  });

  it('keeps the WSLENV of the backend and adds only the names it does not hold yet', () => {
    const { env } = wslSessionLaunch({ ...base, wslenv: 'FOO/p:COLORTERM:AI_CLIENT_WINDOWS_SESSION_ID/u' });
    const entries = env.WSLENV!.split(':');
    expect(entries.slice(0, 3)).toEqual(['FOO/p', 'COLORTERM', 'AI_CLIENT_WINDOWS_SESSION_ID/u']);
    expect(entries.filter((entry) => entry.startsWith('COLORTERM'))).toHaveLength(1);
    expect(entries.filter((entry) => entry.startsWith('AI_CLIENT_WINDOWS_SESSION_ID'))).toHaveLength(1);
    expect(entries).toContain('AI_CLIENT_WSL_HOOK_SETTINGS/u');
  });

  it('never carries AI_CLIENT_SESSION_ID, the marker of the Linux app', () => {
    const launch = wslSessionLaunch(base);
    expect(Object.keys(launch.env)).not.toContain('AI_CLIENT_SESSION_ID');
    expect(launch.env.WSLENV).not.toMatch(/(^|:)AI_CLIENT_SESSION_ID(\/|:|$)/);
    expect(launch.args.join(' ')).not.toContain('AI_CLIENT_SESSION_ID');
  });

  it.runIf(process.platform !== 'win32')('quotes each word of the command line, so a shell reads it back unchanged', () => {
    const launch = wslSessionLaunch({ ...base, command: "/opt/my tools/claude's", claudeArgs: ['--x', 'a b', "it's", '$HOME', ''] });
    expect(shellWords(launch.args[11]!.slice('exec '.length))).toEqual(["/opt/my tools/claude's", '--x', 'a b', "it's", '$HOME', '']);
  });
});

describe('WSL hook settings', () => {
  it('keeps the settings file in the relay folder, outside every project and ~/.claude', () => {
    expect(wslHookSettingsPath(RELAY)).toBe(`${RELAY}/hook-settings.json`);
  });

  it('has the events and matchers of HookSettings, with the WSL hook command and a 10 s timeout', () => {
    expect(buildWslHookSettings(RELAY)).toEqual(hookSettingsOf({ type: 'command', command: wslHookCommand(RELAY), timeout: 10 }));
  });

  it('uses no tool but sh, date, cat and mv', () => {
    const command = wslHookCommand(RELAY);
    for (const tool of ['node', 'curl', 'wget', 'nc', 'python', 'perl', 'bash', 'socat']) expect(command).not.toMatch(new RegExp(`\\b${tool}\\b`));
  });
});

describe.runIf(process.platform !== 'win32')('the scripts, run by a POSIX shell', () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  function newRelay(): string {
    dir = mkdtempSync(path.join(os.tmpdir(), 'ai-client-wsl-launch-'));
    return dir;
  }

  function runHook(relayDir: string, input: string, sessionId?: string) {
    const env: NodeJS.ProcessEnv = { PATH: process.env.PATH };
    if (sessionId !== undefined) env.AI_CLIENT_WINDOWS_SESSION_ID = sessionId;
    return spawnSync('sh', ['-c', wslHookCommand(relayDir)], { input, env, encoding: 'utf8' });
  }

  it('the hook writes its input whole to events/<19-digit time>.<pid>.<session id>.event, prints nothing and exits 0', () => {
    const relayDir = newRelay();
    execFileSync('mkdir', ['-p', `${relayDir}/events`]);
    const input = JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: 'x' });
    const result = runHook(relayDir, input, 'sess-1');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('');
    const files = readdirSync(`${relayDir}/events`);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^\d{19}\.\d+\.sess-1\.event$/);
    expect(readFileSync(`${relayDir}/events/${files[0]}`, 'utf8')).toBe(input);
  });

  it('the hook names later events with a later time, so their names sort in the order they were written', () => {
    const relayDir = newRelay();
    execFileSync('mkdir', ['-p', `${relayDir}/events`]);
    runHook(relayDir, '{"hook_event_name":"A"}', 's');
    runHook(relayDir, '{"hook_event_name":"B"}', 's');
    const files = readdirSync(`${relayDir}/events`).sort();
    expect(files.map((file) => readFileSync(`${relayDir}/events/${file}`, 'utf8'))).toEqual(['{"hook_event_name":"A"}', '{"hook_event_name":"B"}']);
  });

  it('the hook without the session variable reads its input and writes nothing', () => {
    const relayDir = newRelay();
    execFileSync('mkdir', ['-p', `${relayDir}/events`]);
    const result = runHook(relayDir, '{"hook_event_name":"Stop"}');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(readdirSync(`${relayDir}/events`)).toEqual([]);
  });

  it('the hook exits 0 and prints nothing when it cannot write its event', () => {
    const relayDir = newRelay();
    const result = runHook(path.join(relayDir, 'missing'), '{"hook_event_name":"Stop"}', 's');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('');
  });

  it('the launch script writes the settings and its pid, drops the settings variable, and runs the command in the folder with that pid', () => {
    const relayDir = newRelay();
    const folder = path.join(relayDir, 'project');
    execFileSync('mkdir', ['-p', folder]);
    const fake = path.join(relayDir, 'fake-claude');
    writeFileSync(
      fake,
      [
        '#!/bin/sh',
        'echo "pid=$$"',
        'echo "cwd=$(pwd)"',
        'echo "session=$AI_CLIENT_WINDOWS_SESSION_ID"',
        'echo "settings-variable=${AI_CLIENT_WSL_HOOK_SETTINGS-unset}"',
        'echo "args=$*"',
        '',
      ].join('\n'),
    );
    chmodSync(fake, 0o755);
    const launch = wslSessionLaunch({ ...base, folder, relayDir, command: fake, claudeArgs: ['--settings', wslHookSettingsPath(relayDir), '--session-id', 'abc'] });
    const output = execFileSync(launch.args[5]!, launch.args.slice(6), {
      cwd: folder,
      env: { PATH: process.env.PATH, HOME: process.env.HOME, ...launch.env },
      encoding: 'utf8',
    });
    const fields = Object.fromEntries(output.trim().split('\n').map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
    expect(fields.cwd).toBe(folder);
    expect(fields.session).toBe(base.sessionId);
    expect(fields['settings-variable']).toBe('unset');
    expect(fields.args).toBe(`--settings ${relayDir}/hook-settings.json --session-id abc`);
    expect(readFileSync(`${relayDir}/pids/${base.sessionId}`, 'utf8').trim()).toBe(fields.pid);
    expect(JSON.parse(readFileSync(`${relayDir}/hook-settings.json`, 'utf8'))).toEqual(buildWslHookSettings(relayDir));
    expect(existsSync(`${relayDir}/events`)).toBe(true);
  });

  it('the signal command signals the pid of the pid file, and fails when the pid file is missing', async () => {
    const relayDir = newRelay();
    execFileSync('mkdir', ['-p', `${relayDir}/pids`]);
    const sleeper = spawn('sleep', ['30'], { stdio: 'ignore' });
    const exited = new Promise<NodeJS.Signals | null>((resolve) => sleeper.once('exit', (_code, signal) => resolve(signal)));
    try {
      writeFileSync(`${relayDir}/pids/s1`, `${sleeper.pid}\n`);
      const [file, ...args] = wslSignalCommand(relayDir, 's1', 'SIGTERM');
      expect(spawnSync(file!, args).status).toBe(0);
      expect(await exited).toBe('SIGTERM');
    } finally {
      sleeper.kill('SIGKILL');
    }

    const [missingFile, ...missingArgs] = wslSignalCommand(relayDir, 'no-such-session', 'SIGKILL');
    expect(spawnSync(missingFile!, missingArgs).status).not.toBe(0);
  });
});
