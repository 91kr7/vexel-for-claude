---
module: wsl
component: WslSessionLaunch
type: backend function
---

# WslSessionLaunch

**Purpose** → the `wsl.exe` command line that runs Claude Code in a distribution folder, and the WSL hook settings of that session: hooks that need only the POSIX shell tools of the distribution.

## Contract

Relay folder → `<relayDir>`, a Linux folder of the backend inside the distribution (e.g. `/tmp/ai-client-hosted-<uuid>`). It holds `hook-settings.json`, `events/` and `pids/`.

- `WSL_SESSION_ID_VARIABLE` → `AI_CLIENT_WINDOWS_SESSION_ID`: the client session id inside the distribution.
- `wslSessionLaunch({ distribution, folder, relayDir, sessionId, command, claudeArgs, wslenv? }) → { file, args, env }`
  - `file` → `wsl.exe`.
  - `args` → `--distribution <distribution> --cd <folder> --exec sh -c <launch script> sh <relayDir> <sessionId> <command line>`.
  - `env` → the variables to add to the backend environment:
    - `AI_CLIENT_WINDOWS_SESSION_ID=<sessionId>`;
    - `AI_CLIENT_WSL_HOOK_SETTINGS=<JSON of buildWslHookSettings(relayDir)>`;
    - `WSLENV` → `wslenv` plus `AI_CLIENT_WINDOWS_SESSION_ID/u`, `AI_CLIENT_WSL_HOOK_SETTINGS/u` and `COLORTERM/u`, each only when `wslenv` does not name it yet.
  - `<command line>` → `exec` followed by `command` and `claudeArgs`, each word in single quotes.
  - the launch script, inside the distribution:
    1. creates `<relayDir>/events` and `<relayDir>/pids` (umask `077`), and writes the hook settings to `<relayDir>/hook-settings.json` (a whole file: written aside, then renamed);
    2. removes `AI_CLIENT_WSL_HOOK_SETTINGS` from the environment;
    3. writes its pid to `<relayDir>/pids/<sessionId>`;
    4. runs the login shell of the user (from the user database; `/bin/sh` when it is missing) with `-l -c <command line>`.
  - so Claude Code runs in `folder`, with the login environment of the user (as a WSL terminal), and its pid is the pid in the pid file.
- `wslHookCommand(relayDir) → string` → the hook command:
  - `AI_CLIENT_WINDOWS_SESSION_ID` set → writes stdin (the hook input) to `<relayDir>/events/<time>.<pid>.<session id>.event`, where `<time>` is the time in nanoseconds (19 digits; seconds followed by nine zeros where `date` gives no nanoseconds). The file appears whole: written aside under a hidden name, then renamed.
  - variable not set → reads stdin and writes nothing.
  - prints nothing and always exits `0`.
  - uses only `sh`, `date`, `cat` and `mv`.
- `buildWslHookSettings(relayDir) → object` → `hookSettingsOf` (HookSettings, module sessions) with `{ type: "command", command: wslHookCommand(relayDir), timeout: 10 }`: the same events and matchers as HookSettings.
- `wslHookSettingsPath(relayDir) → string` → `<relayDir>/hook-settings.json`.
- `wslSignalCommand(relayDir, sessionId, signal) → string[]` → a command for `WslDistributionAccess.run` that sends `signal` (`SIGTERM` or `SIGKILL`) to the pid of `<relayDir>/pids/<sessionId>`. It exits with a code other than `0` when the pid file is missing or the signal cannot be sent.

## Rules and invariants

- No program in the distribution connects to Windows: events are files that WslHookRelay reads.
- The session carries no `AI_CLIENT_SESSION_ID` inside the distribution: the Linux app under WSL never takes it for one of its own sessions.
- The hook settings live outside every project and outside `~/.claude`.

## Dependencies

- HookSettings (module sessions)

## Requirements served

- `plan-windows_native/REQ-69`, `plan-windows_native/REQ-72`, `plan-windows_native/REQ-86`
