import path from 'node:path';
import type { ProcessFacts } from './process-reader.js';

export type ProcessKind = 'app-server' | 'test-server' | 'fake-claude' | 'claude-session';

export interface ClassifyOptions {
  appName: string;
  ownPid: number;
  platform?: NodeJS.Platform;
}

const FAKE_CLI = 'test-support/fake-claude.mjs';
const SERVER_ENTRY = 'src/server/main.ts';
const MAC_ELECTRON_EXECUTABLE = 'Electron.app/Contents/MacOS/Electron';

// The relative path itself, or a path that ends with it. On Windows also with backslashes and in any case.
function namesPath(value: string, relativePath: string, platform: NodeJS.Platform): boolean {
  if (platform !== 'win32') return value === relativePath || value.endsWith(`/${relativePath}`);
  const unixLike = value.replaceAll('\\', '/').toLowerCase();
  return unixLike === relativePath || unixLike.endsWith(`/${relativePath}`);
}

const baseName = (argv: string[], platform: NodeJS.Platform) =>
  platform === 'win32' ? path.win32.basename(argv[0] ?? '').toLowerCase() : path.basename(argv[0] ?? '');

function runsServer(fact: ProcessFacts, appName: string, platform: NodeJS.Platform): boolean {
  const executables = platform === 'win32' ? ['node.exe', 'node'] : ['node', 'nodejs'];
  return (
    executables.includes(baseName(fact.argv, platform)) &&
    fact.argv.slice(1).some((arg) => namesPath(arg, SERVER_ENTRY, platform)) &&
    fact.cwdPackageName === appName
  );
}

function runsElectron(argv: string[], platform: NodeJS.Platform): boolean {
  if (platform === 'win32') return ['electron.exe', 'electron'].includes(baseName(argv, platform));
  if (baseName(argv, platform) === 'electron') return true;
  const executable = argv[0] ?? '';
  return platform === 'darwin' && (executable === MAC_ELECTRON_EXECUTABLE || executable.endsWith(`/${MAC_ELECTRON_EXECUTABLE}`));
}

function isAppElectron(fact: ProcessFacts, appName: string, platform: NodeJS.Platform): boolean {
  return runsElectron(fact.argv, platform) && !fact.argv.some((arg) => arg.startsWith('--type=')) && fact.cwdPackageName === appName;
}

function hasTestEnvironment(fact: ProcessFacts, platform: NodeJS.Platform): boolean {
  return fact.markers.testServer || (fact.markers.claudeCli !== undefined && namesPath(fact.markers.claudeCli, FAKE_CLI, platform));
}

export function classifyProcesses(facts: ProcessFacts[], { appName, ownPid, platform = process.platform }: ClassifyOptions): Map<number, ProcessKind> {
  const byPid = new Map(facts.map((fact) => [fact.pid, fact]));
  const servers = facts.filter((fact) => runsServer(fact, appName, platform));
  const launchersOfServers = new Set(servers.map((server) => server.ppid).filter((ppid) => servers.some((s) => s.pid === ppid)));
  const kinds = new Map<number, ProcessKind>();
  for (const fact of facts) {
    const serverKind: ProcessKind = hasTestEnvironment(fact, platform) ? 'test-server' : 'app-server';
    if (fact.argv.some((arg) => namesPath(arg, FAKE_CLI, platform))) kinds.set(fact.pid, 'fake-claude');
    else if (fact.pid === ownPid) kinds.set(fact.pid, serverKind);
    else if (runsServer(fact, appName, platform)) {
      if (!launchersOfServers.has(fact.pid)) kinds.set(fact.pid, serverKind);
    } else if (isAppElectron(fact, appName, platform)) {
      if (hasTestEnvironment(fact, platform)) kinds.set(fact.pid, 'test-server');
    } else if (fact.markers.sessionId !== undefined && byPid.get(fact.ppid)?.markers.sessionId !== fact.markers.sessionId) {
      kinds.set(fact.pid, 'claude-session');
    }
  }
  return kinds;
}
