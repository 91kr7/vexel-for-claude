import { describe, expect, it, vi } from 'vitest';

const execFile = vi.hoisted(() =>
  vi.fn((_file: string, _args: string[], _options: { windowsHide?: boolean }, done: (error: null, stdout: string, stderr: string) => void) => done(null, '', '')),
);
vi.mock('node:child_process', () => ({ execFile }));

const { GitRunner } = await import('./git-runner.js');

describe('GitRunner, console window', () => {
  it.each([
    ['on the machine of the server', undefined],
    ['in a distribution', 'Ubuntu'],
  ])('hides the console window of git %s', async (_name, distribution) => {
    execFile.mockClear();
    await new GitRunner('git', { distribution }).run('folder', ['status']);
    expect(execFile.mock.calls.map((call) => call[2].windowsHide)).toEqual([true]);
  });
});
