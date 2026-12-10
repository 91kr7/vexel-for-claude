import { hookSettingsOf } from '../sessions/hook-settings.js';

export const WSL_SESSION_ID_VARIABLE = 'AI_CLIENT_WINDOWS_SESSION_ID';
const HOOK_SETTINGS_VARIABLE = 'AI_CLIENT_WSL_HOOK_SETTINGS';
const HOOK_TIMEOUT_SECONDS = 10;

export interface WslSessionLaunchOptions {
  distribution: string;
  /** Linux path of the session folder. */
  folder: string;
  /** Linux folder of this backend inside the distribution: hook settings, events and pid files. */
  relayDir: string;
  sessionId: string;
  command: string;
  claudeArgs: string[];
  /** The `WSLENV` of the backend, if any. */
  wslenv?: string | undefined;
}

export interface WslSessionLaunch {
  file: string;
  args: string[];
  env: Record<string, string>;
}

// Single quotes read the same in sh, bash, zsh and fish.
function shellWord(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

/** The hook command of a hosted WSL session: it needs only the POSIX tools of the distribution. */
export function wslHookCommand(relayDir: string): string {
  return [
    `{ d=${shellWord(relayDir)}; s="$${WSL_SESSION_ID_VARIABLE}"; t=$(date +%s%N);`,
    `case "$t" in ''|*[!0-9]*) t="$(date +%s)000000000";; esac; n="$t.$$.$s";`,
    `if [ -n "$s" ]; then cat > "$d/events/.$n.tmp" && mv "$d/events/.$n.tmp" "$d/events/$n.event"; else cat > /dev/null; fi;`,
    `} > /dev/null 2>&1; exit 0`,
  ].join(' ');
}

export function buildWslHookSettings(relayDir: string): object {
  return hookSettingsOf({ type: 'command', command: wslHookCommand(relayDir), timeout: HOOK_TIMEOUT_SECONDS });
}

export function wslHookSettingsPath(relayDir: string): string {
  return `${relayDir}/hook-settings.json`;
}

function wslPidFile(relayDir: string, sessionId: string): string {
  return `${relayDir}/pids/${sessionId}`;
}

// $$ is the pid of Claude Code: the login shell and the command both run with exec.
const LAUNCH_SCRIPT = [
  'umask 077; d="$1";',
  `mkdir -p "$d/events" "$d/pids" && printf '%s\\n' "$${HOOK_SETTINGS_VARIABLE}" > "$d/.settings.$$" && mv -f "$d/.settings.$$" "$d/hook-settings.json";`,
  `unset ${HOOK_SETTINGS_VARIABLE}; echo $$ > "$d/pids/$2";`,
  's=$(getent passwd "$(id -un)" | cut -d: -f7); [ -x "$s" ] || s=/bin/sh; exec "$s" -l -c "$3"',
].join(' ');

function withWslenv(wslenv: string | undefined, names: string[]): string {
  const known = (wslenv ?? '').split(':').filter((entry) => entry !== '');
  const knownNames = new Set(known.map((entry) => entry.split('/')[0]));
  return [...known, ...names.filter((name) => !knownNames.has(name)).map((name) => `${name}/u`)].join(':');
}

/** The `wsl.exe` command line and environment that run Claude Code in a distribution folder, through the user's login shell. */
export function wslSessionLaunch(options: WslSessionLaunchOptions): WslSessionLaunch {
  const commandLine = `exec ${[options.command, ...options.claudeArgs].map(shellWord).join(' ')}`;
  return {
    file: 'wsl.exe',
    args: [
      '--distribution',
      options.distribution,
      '--cd',
      options.folder,
      '--exec',
      'sh',
      '-c',
      LAUNCH_SCRIPT,
      'sh',
      options.relayDir,
      options.sessionId,
      commandLine,
    ],
    env: {
      WSLENV: withWslenv(options.wslenv, [WSL_SESSION_ID_VARIABLE, HOOK_SETTINGS_VARIABLE, 'COLORTERM']),
      [WSL_SESSION_ID_VARIABLE]: options.sessionId,
      [HOOK_SETTINGS_VARIABLE]: JSON.stringify(buildWslHookSettings(options.relayDir)),
    },
  };
}

/** The command, for `WslDistributionAccess.run`, that sends `signal` to the Claude Code process of a hosted WSL session. */
export function wslSignalCommand(relayDir: string, sessionId: string, signal: 'SIGTERM' | 'SIGKILL'): string[] {
  return ['sh', '-c', 'p=$(cat "$1") && kill -s "$2" "$p"', 'sh', wslPidFile(relayDir, sessionId), signal.slice(3)];
}
