import { describe, expect, it } from 'vitest';
import { classifyProcesses } from './process-kind.js';
import type { ProcessFacts } from './process-reader.js';
import { APP, fact } from './processes-test-support.js';

// Unit tests of the Windows rules of the ProcessKind spec, plan-windows_native/REQ-13.
const OWN = 1;
const NODE = 'C:\\Program Files\\nodejs\\node.exe';
const REPO = 'C:\\Users\\me\\ai-client';

const winServer = (pid: number, overrides: Partial<ProcessFacts> = {}) =>
  fact(pid, { argv: [NODE, '--import', 'tsx', 'src\\server\\main.ts'], cwd: REPO, cwdPackageName: APP, ...overrides });

const kindsOn = (platform: NodeJS.Platform, facts: ProcessFacts[]) => classifyProcesses(facts, { appName: APP, ownPid: OWN, platform });
const kindOf = (pid: number, facts: ProcessFacts[], platform: NodeJS.Platform = 'win32') => kindsOn(platform, facts).get(pid);

describe('plan-windows_native/REQ-13 ProcessKind on Windows', () => {
  it('a node.exe that runs src\\server\\main.ts from the app folder is an app server', () => {
    expect(kindOf(20, [winServer(20)])).toBe('app-server');
  });

  it('matches node.exe and the entry path in any letter case and with an absolute path', () => {
    const facts = [winServer(20, { argv: ['C:\\NODEJS\\NODE.EXE', 'C:\\Users\\me\\AI-Client\\SRC\\Server\\Main.TS'] })];
    expect(kindOf(20, facts)).toBe('app-server');
  });

  it('accepts a plain "node" program name and forward slashes', () => {
    expect(kindOf(20, [winServer(20, { argv: ['node', 'C:/Users/me/ai-client/src/server/main.ts'] })])).toBe('app-server');
  });

  it('does not list a node.exe whose argument only ends with the entry name, with no separator before it', () => {
    expect(kindOf(20, [winServer(20, { argv: [NODE, 'C:\\x\\mysrc\\server\\main.ts'] })])).toBeUndefined();
  });

  it('does not list a node.exe server run from another package', () => {
    expect(kindOf(20, [winServer(20, { cwdPackageName: 'other' })])).toBeUndefined();
  });

  it('does not list a program other than node that names the entry', () => {
    expect(kindOf(20, [winServer(20, { argv: ['C:\\tools\\deno.exe', 'src\\server\\main.ts'] })])).toBeUndefined();
  });

  it('a server with the test-server marker is a test server', () => {
    expect(kindOf(20, [winServer(20, { markers: { testServer: true } })])).toBe('test-server');
  });

  it('a server whose Claude CLI is the fake CLI with backslashes is a test server', () => {
    const markers = { testServer: false, claudeCli: `${REPO}\\test-support\\fake-claude.mjs` };
    expect(kindOf(20, [winServer(20, { markers })])).toBe('test-server');
  });

  it('a process with the fake CLI path in backslashes is a fake Claude', () => {
    expect(kindOf(30, [fact(30, { argv: [NODE, `${REPO}\\test-support\\fake-claude.mjs`] })])).toBe('fake-claude');
  });

  it('the current instance is an app server', () => {
    expect(kindOf(OWN, [winServer(OWN)])).toBe('app-server');
  });

  it('a launcher whose child is a server is not listed, the child is', () => {
    const launcher = winServer(20, { argv: [NODE, `${REPO}\\node_modules\\tsx\\dist\\cli.mjs`, 'src\\server\\main.ts'] });
    const child = winServer(21, { ppid: 20 });
    const kinds = kindsOn('win32', [launcher, child]);
    expect(kinds.get(20)).toBeUndefined();
    expect(kinds.get(21)).toBe('app-server');
  });

  it('electron.exe of the app in the test environment is a test server, in any letter case', () => {
    const electron = fact(40, { argv: [`${REPO}\\node_modules\\electron\\dist\\Electron.EXE`, '.'], cwdPackageName: APP, markers: { testServer: true } });
    expect(kindOf(40, [electron])).toBe('test-server');
  });

  it('electron.exe of the app without the test environment, or a helper with --type=, is not listed', () => {
    const plain = fact(40, { argv: ['C:\\x\\electron.exe', '.'], cwdPackageName: APP });
    const helper = fact(41, { argv: ['C:\\x\\electron.exe', '--type=renderer'], cwdPackageName: APP, markers: { testServer: true } });
    const kinds = kindsOn('win32', [plain, helper]);
    expect(kinds.get(40)).toBeUndefined();
    expect(kinds.get(41)).toBeUndefined();
  });
});

describe('the Linux rules stay the same (plan-windows_native/REQ-13)', () => {
  it('on Linux a backslash entry path does not name the server entry', () => {
    expect(kindOf(20, [winServer(20, { argv: ['/usr/bin/node', 'src\\server\\main.ts'] })], 'linux')).toBeUndefined();
  });

  it('on Linux the entry name is case-sensitive', () => {
    expect(kindOf(20, [winServer(20, { argv: ['/usr/bin/node', 'SRC/Server/Main.ts'] })], 'linux')).toBeUndefined();
  });

  it('on Linux electron.exe is not the Electron program', () => {
    const electron = fact(40, { argv: ['/opt/x/electron.exe', '.'], cwdPackageName: APP, markers: { testServer: true } });
    expect(kindOf(40, [electron], 'linux')).toBeUndefined();
  });
});
