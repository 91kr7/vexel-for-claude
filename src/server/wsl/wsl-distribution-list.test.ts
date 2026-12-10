// Unit tests of WslDistributionList (module wsl): plan-windows_native/REQ-59, REQ-66.
import { describe, expect, it } from 'vitest';
import { decodeWslOutput, listWslDistributions, type WslRunner } from './wsl-distribution-list.js';

const utf16 = (text: string) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]);

interface FakeAnswers {
  verbose: string | Error;
  running?: string | Error;
  verboseExit?: number;
  runningExit?: number;
}

/** A WslRunner that answers the two list commands and records every call. */
function fakeRunner(answers: FakeAnswers) {
  const calls: string[][] = [];
  const run: WslRunner = async (args) => {
    calls.push(args);
    const isRunning = args.includes('--running');
    const answer = isRunning ? (answers.running ?? '') : answers.verbose;
    if (answer instanceof Error) throw answer;
    return { stdout: utf16(answer), exitCode: (isRunning ? answers.runningExit : answers.verboseExit) ?? 0 };
  };
  return { run, calls };
}

const VERBOSE = [
  '  NAME                   STATE           VERSION',
  '* Ubuntu                 Running         2',
  '  Debian                 Stopped         2',
  '  Legacy                 Stopped         1',
  '  docker-desktop         Running         2',
  '  Docker-Desktop-Data    Stopped         2',
  '',
].join('\r\n');

describe('listWslDistributions', () => {
  it('lists the WSL 2 distributions in the order of --list --verbose, with the default and running marks', async () => {
    const { run } = fakeRunner({ verbose: VERBOSE, running: 'Ubuntu\r\ndocker-desktop\r\n' });
    expect(await listWslDistributions(run)).toEqual([
      { name: 'Ubuntu', running: true, default: true },
      { name: 'Debian', running: false, default: false },
    ]);
  });

  it('leaves out WSL 1 and the Docker Desktop distributions in any letter case', async () => {
    const { run } = fakeRunner({ verbose: VERBOSE, running: '' });
    const names = (await listWslDistributions(run)).map((d) => d.name);
    expect(names).not.toContain('Legacy');
    expect(names.map((n) => n.toLowerCase())).not.toContain('docker-desktop');
    expect(names.map((n) => n.toLowerCase())).not.toContain('docker-desktop-data');
  });

  it('takes the running mark from the running list, not from the translated state column', async () => {
    const translated = ['  NOME      STATO          VERSIONE', '* Ubuntu    In esecuzione  2', '  Debian    Arrestato      2'].join('\r\n');
    const { run } = fakeRunner({ verbose: translated, running: 'Debian\r\n' });
    expect(await listWslDistributions(run)).toEqual([
      { name: 'Ubuntu', running: false, default: true },
      { name: 'Debian', running: true, default: false },
    ]);
  });

  it('leaves out lines with fewer than three words', async () => {
    const { run } = fakeRunner({ verbose: 'NAME STATE VERSION\r\nUbuntu 2\r\nOnlyOne\r\n  Alpine   Running   2\r\n', running: 'Alpine' });
    expect(await listWslDistributions(run)).toEqual([{ name: 'Alpine', running: true, default: false }]);
  });

  // plan-windows_native/REQ-66
  it('gives an empty list when wsl.exe is not found', async () => {
    const missing = Object.assign(new Error('spawn wsl.exe ENOENT'), { code: 'ENOENT' });
    const { run } = fakeRunner({ verbose: missing, running: missing });
    expect(await listWslDistributions(run)).toEqual([]);
  });

  // plan-windows_native/REQ-66: WSL with no distribution, or no WSL feature, exits with a non-zero code
  it('gives an empty list when the verbose list exits with a non-zero code', async () => {
    const { run } = fakeRunner({ verbose: 'Windows Subsystem for Linux has no installed distributions.', verboseExit: 1, runningExit: 1 });
    expect(await listWslDistributions(run)).toEqual([]);
  });

  it('marks every distribution as not running when the running list exits with a non-zero code', async () => {
    const { run } = fakeRunner({ verbose: VERBOSE, running: 'There are no running distributions.', runningExit: 1 });
    expect(await listWslDistributions(run)).toEqual([
      { name: 'Ubuntu', running: false, default: true },
      { name: 'Debian', running: false, default: false },
    ]);
  });

  it('rejects when a list call rejects for another reason, such as its time limit', async () => {
    const { run } = fakeRunner({ verbose: Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' }) });
    await expect(listWslDistributions(run)).rejects.toThrow();
  });

  // plan-windows_native/REQ-59: only --list commands, which start no distribution
  it('runs only wsl.exe --list commands', async () => {
    const { run, calls } = fakeRunner({ verbose: VERBOSE, running: 'Ubuntu' });
    await listWslDistributions(run);
    expect(calls.length).toBeGreaterThan(0);
    for (const args of calls) {
      expect(args).toContain('--list');
      expect(args).not.toContain('--exec');
      expect(args).not.toContain('--distribution');
      expect(args).not.toContain('-d');
    }
  });
});

describe('decodeWslOutput', () => {
  it('reads UTF-16LE text when the buffer has a zero byte, without the byte order mark', () => {
    expect(decodeWslOutput(utf16('Ubuntu\r\n'))).toBe('Ubuntu\r\n');
  });

  it('reads UTF-8 text when the buffer has no zero byte', () => {
    expect(decodeWslOutput(Buffer.from('Ubuntu è\n', 'utf8'))).toBe('Ubuntu è\n');
  });

  it('removes a UTF-8 byte order mark', () => {
    expect(decodeWslOutput(Buffer.from('﻿Ubuntu', 'utf8'))).toBe('Ubuntu');
  });

  it('removes zero characters left in the text', () => {
    expect(decodeWslOutput(Buffer.from('Ubuntu\u0000\u0000', 'utf16le'))).toBe('Ubuntu');
  });
});
