// Tests of plan-macos_support, batch desktop-launch: LoginShellEnvironment spec (REQ-23, REQ-24).
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { readLoginShellEnvironment } from './login-shell-environment.js';

// Linux and macOS only: a login shell (sh, bash); login-shell-environment-windows.test.ts covers Windows.
const onWindows = process.platform === 'win32';

let tmp: string;
const pidFiles: string[] = [];

beforeAll(async () => {
  tmp = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-login-shell-test-')));
});

afterEach(async () => {
  for (const file of pidFiles.splice(0)) for (const pid of await readPids(file)) if (isAlive(pid)) process.kill(pid, 'SIGKILL');
});

afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function readPids(file: string): Promise<number[]> {
  try {
    return (await readFile(file, 'utf8')).split(/\s+/).filter(Boolean).map(Number);
  } catch {
    return [];
  }
}

async function waitFor(condition: () => boolean, timeoutMs: number): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (condition()) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return condition();
}

/** A fake shell: it runs `body` as its start files would, then runs its last argument (the `-c` command) with /bin/sh. */
async function fakeShell(body: string): Promise<string> {
  const file = path.join(tmp, `shell-${Math.random().toString(36).slice(2)}`);
  await writeFile(file, `#!/bin/sh\n${body}\nfor last; do :; done\nexec /bin/sh -c "$last"\n`);
  await chmod(file, 0o755);
  return file;
}

const baseEnv = (): NodeJS.ProcessEnv => ({ PATH: '/usr/bin:/bin', HOME: tmp, VEXEL_BASE_ONLY: 'base', VEXEL_SHARED: 'from base' });

describe('readLoginShellEnvironment', () => {
  // LoginShellEnvironment spec: the shell runs as a login and interactive shell
  it.skipIf(onWindows)('runs the shell with -l -i -c', async () => {
    const args = path.join(tmp, 'args');
    const shell = await fakeShell(`printf '%s\\n' "$@" > '${args}'`);
    await readLoginShellEnvironment({ env: baseEnv(), shell });
    const lines = (await readFile(args, 'utf8')).split('\n');
    expect(lines.slice(0, 3)).toEqual(['-l', '-i', '-c']);
  });

  // plan-macos_support/REQ-23: the shell's variables win, a name only in env stays
  it.skipIf(onWindows)('gives env with the variables of the shell on top', async () => {
    const shell = await fakeShell(`unset VEXEL_BASE_ONLY\nexport VEXEL_SHARED='from shell'\nexport VEXEL_FROM_SHELL=tools\nexport PATH="/opt/vexel-tools:$PATH"`);
    const result = await readLoginShellEnvironment({ env: baseEnv(), shell });
    expect(result.VEXEL_SHARED).toBe('from shell');
    expect(result.VEXEL_FROM_SHELL).toBe('tools');
    expect(result.VEXEL_BASE_ONLY).toBe('base');
    expect(result.PATH).toBe('/opt/vexel-tools:/usr/bin:/bin');
  });

  // LoginShellEnvironment spec: values keep any character, newlines included
  it.skipIf(onWindows)('keeps values with newlines, equals signs, quotes and tabs', async () => {
    const value = 'line one\nVEXEL_FAKE=line two\t"quoted" \'single\' $x é';
    const shell = await fakeShell(`VEXEL_MULTI='line one\nVEXEL_FAKE=line two\t"quoted" '"'"'single'"'"' $x é'\nexport VEXEL_MULTI`);
    const result = await readLoginShellEnvironment({ env: baseEnv(), shell });
    expect(result.VEXEL_MULTI).toBe(value);
    expect(result.VEXEL_FAKE).toBeUndefined();
  });

  // LoginShellEnvironment spec: output of the start files does not change the result
  it.skipIf(onWindows)('ignores what the start files print', async () => {
    const shell = await fakeShell(`echo 'Welcome!'\necho 'VEXEL_PRINTED=yes'\nprintf 'VEXEL_NUL=yes\\0' \necho 'warning' >&2\nexport VEXEL_FROM_SHELL=tools`);
    const result = await readLoginShellEnvironment({ env: baseEnv(), shell });
    expect(result.VEXEL_FROM_SHELL).toBe('tools');
    expect(result.VEXEL_PRINTED).toBeUndefined();
    expect(result.VEXEL_NUL).toBeUndefined();
  });

  // LoginShellEnvironment spec: PWD, OLDPWD, SHLVL and _ of the probe shell are not taken
  it.skipIf(onWindows)('keeps PWD, OLDPWD, SHLVL and _ of env', async () => {
    const shell = await fakeShell(`cd /\nexport OLDPWD=/probe-old SHLVL=9 VEXEL_FROM_SHELL=tools`);
    const env = { ...baseEnv(), PWD: '/base-pwd', OLDPWD: '/base-old', SHLVL: '1', _: '/base/underscore' };
    const result = await readLoginShellEnvironment({ env, shell });
    expect(result.VEXEL_FROM_SHELL).toBe('tools');
    expect([result.PWD, result.OLDPWD, result.SHLVL, result._]).toEqual(['/base-pwd', '/base-old', '1', '/base/underscore']);
  });

  // LoginShellEnvironment spec: the probe shell's PWD, OLDPWD, SHLVL and _ do not appear when env has none
  it.skipIf(onWindows)('adds no PWD, OLDPWD, SHLVL or _ when env has none', async () => {
    const shell = await fakeShell(`cd /\nexport OLDPWD=/probe-old SHLVL=9 VEXEL_FROM_SHELL=tools`);
    const result = await readLoginShellEnvironment({ env: baseEnv(), shell });
    expect(result.VEXEL_FROM_SHELL).toBe('tools');
    expect([result.PWD, result.OLDPWD, result.SHLVL, result._]).toEqual([undefined, undefined, undefined, undefined]);
  });

  // LoginShellEnvironment spec: the shell defaults to env.SHELL
  it.skipIf(onWindows)('runs env.SHELL when no shell is given', async () => {
    const shell = await fakeShell('export VEXEL_FROM_SHELL=tools');
    const result = await readLoginShellEnvironment({ env: { ...baseEnv(), SHELL: shell } });
    expect(result.VEXEL_FROM_SHELL).toBe('tools');
  });

  // LoginShellEnvironment spec: the shell gets no input
  it.skipIf(onWindows)('gives the shell no input', async () => {
    const shell = await fakeShell('cat > /dev/null\nexport VEXEL_FROM_SHELL=tools');
    const result = await readLoginShellEnvironment({ env: baseEnv(), shell, timeoutMs: 2000 });
    expect(result.VEXEL_FROM_SHELL).toBe('tools');
  });

  // LoginShellEnvironment spec: a shell that cannot start keeps env unchanged
  it('gives env unchanged when the shell cannot start', async () => {
    const env = baseEnv();
    expect(await readLoginShellEnvironment({ env, shell: path.join(tmp, 'missing-shell') })).toEqual(baseEnv());
  });

  // LoginShellEnvironment spec: a shell that exits without its variables keeps env unchanged
  it.each([
    ['fails', 'export VEXEL_FROM_SHELL=tools\nexit 3'],
    ['exits with 0 without running the command', 'export VEXEL_FROM_SHELL=tools\nexit 0'],
  ])('gives env unchanged when the shell %s', async (_label, body) => {
    const shell = await fakeShell(body);
    expect(await readLoginShellEnvironment({ env: baseEnv(), shell })).toEqual(baseEnv());
  });

  // plan-macos_support/REQ-24: on timeout env stays and the shell and its process group are killed
  it.skipIf(onWindows)('gives env unchanged after timeoutMs and kills the shell and its process group', async () => {
    const pids = path.join(tmp, 'timeout-pids');
    pidFiles.push(pids);
    const shell = await fakeShell(`/bin/sleep 30 &\necho $$ $! > '${pids}'\nwait\nexport VEXEL_FROM_SHELL=tools`);
    const start = Date.now();
    const result = await readLoginShellEnvironment({ env: baseEnv(), shell, timeoutMs: 500 });
    expect(Date.now() - start).toBeLessThan(3000);
    expect(result).toEqual(baseEnv());
    const started = await readPids(pids);
    expect(started).toHaveLength(2);
    expect(await waitFor(() => started.every((pid) => !isAlive(pid)), 3000), `still alive: ${started.filter(isAlive).join(' ')}`).toBe(true);
  });

  // plan-macos_support/REQ-24: the default limit is 3 seconds
  it.skipIf(onWindows)('gives env unchanged after about 3 seconds by default', async () => {
    const pids = path.join(tmp, 'default-timeout-pids');
    pidFiles.push(pids);
    const shell = await fakeShell(`/bin/sleep 30 &\necho $$ $! > '${pids}'\nwait`);
    const start = Date.now();
    const result = await readLoginShellEnvironment({ env: baseEnv(), shell });
    const elapsed = Date.now() - start;
    expect(result).toEqual(baseEnv());
    expect(elapsed).toBeGreaterThanOrEqual(2900);
    expect(elapsed).toBeLessThan(6000);
  }, 15_000);

  // plan-macos_support/REQ-23: a real login shell gives the PATH its start files set
  it.skipIf(onWindows)('reads the PATH that a bash login profile sets', async () => {
    const home = path.join(tmp, 'bash-home');
    await mkdir(home);
    await writeFile(path.join(home, '.bash_profile'), 'echo "Hello from the profile"\nexport PATH="/opt/vexel-profile-tools:$PATH"\nexport VEXEL_PROFILE=loaded\n');
    const env = { PATH: '/usr/bin:/bin', HOME: home, SHELL: '/bin/bash' };
    const result = await readLoginShellEnvironment({ env });
    expect(result.VEXEL_PROFILE).toBe('loaded');
    expect(result.PATH?.split(':')[0]).toBe('/opt/vexel-profile-tools');
    expect(result.HOME).toBe(home);
  });
});
