---
module: sessions
component: SessionRegistry
type: backend service
---

# SessionRegistry

**Purpose** → starts Claude Code CLI sessions in pseudo-terminals and keeps every session the client hosts, by id.

## Contract

- `new SessionRegistry(options?)`
  - `options.command` → the CLI executable. Default: the environment variable `AI_CLIENT_CLAUDE_CLI`, or `claude` when the variable is not set or empty.
  - `options.settingsPath` → a Claude Code settings file (HookSettings). Default: none.
  - `options.stopTimeoutMs` → how long `Session.stop()` waits before the forced end (`SIGKILL`; on Windows, the end of the process by its pid). Default: 5000.
  - `options.wsl` → set on a Windows backend: `{ relayDir, run(distribution, command), relay?, command? }`. Sessions can then run in WSL distributions. Default: none.
    - `command` → Claude Code inside a distribution. Default: the variable `AI_CLIENT_WSL_CLAUDE_CLI`, or `claude`.
- `start(cwd, resume?, environment?) → Session` → spawns the CLI in a pty, with `cwd` as working directory.
  - `environment` → a distribution name (`isDistributionEnvironment`, WslPath) and `options.wsl` set → a hosted WSL session (below). Else, absent or `"Windows"` → the local session described here.
  - `resume` → `{ sessionId, firstUserMessage? }`: the past Claude Code session to resume.
  - arguments: `--settings <settingsPath>` when `settingsPath` is set, then `--resume <sessionId>` when `resume` is given. Nothing else. Never a permission flag.
  - environment: the server environment, plus `TERM=xterm-256color`, `COLORTERM=truecolor` and `AI_CLIENT_SESSION_ID=<session id>`.
  - initial size: 120 columns, 30 rows.
  - on Windows the pty is a ConPTY, and the command is found as a terminal finds it:
    - a command with an extension or a path → used as given;
    - else the first `PATH` folder, in order, that has `<command>.exe` or `<command>.cmd` (`.exe` first in the same folder); none → the command as given;
    - a `.cmd` file runs through `cmd.exe` (`ComSpec`), with the same arguments;
    - `pid` is the process of the found command, or of `cmd.exe` for a `.cmd` file.
  - the session gets a new unique id (UUID).
  - hosted WSL session → the pty runs the `wsl.exe` command line of `wslSessionLaunch` (WslSessionLaunch, module wsl), with `cwd` as the Linux folder:
    - Claude Code arguments: `--settings <relayDir>/hook-settings.json`, then `--resume <sessionId>` when `resume` is given, else `--session-id <new UUID>`;
    - the pty working directory is the home folder of the Windows user; its environment adds the `env` of the launch;
    - calls `relay.ensure(<distribution>)`.
  - calls every `onSessionStart` listener with the session before it returns.
- `onSessionStart(listener) → unsubscribe` → `listener(session)` for each session started later.
- `get(id) → Session | undefined` → the session with that id, also after its process ended.
- `list() → Session[]` → every session started, in start order, ended ones included.
- `hostedPids() → number[]` → the `pid` of every session whose process has not ended.

`Session`:

- `id`, `cwd` → read only.
- `pid` → the process id of the CLI.
- `resumedFrom` → the `resume` given to `start`, or `undefined`.
- `environment` → the distribution of a hosted WSL session; `undefined` for a local session.
- `claudeSessionId` → the `--session-id` given to a new hosted WSL session; `undefined` otherwise.
- `cwd` of a hosted WSL session → its Linux folder. `pid` → the `wsl.exe` process.
- `exited` → `true` once the process ended.
- `exitCode` → the exit code, once the process exited by itself. `undefined` while it runs, and when a signal ended it.
- `signal` → the number of the signal that ended the process (e.g. `9` for `SIGKILL`). `undefined` while it runs, and when it exited by itself.
- `stopRequested` → `true` once `stop()` was called while the process was running. Else `false`. It never goes back to `false`.
- `onExit(listener) → unsubscribe` → `listener()` once, when the process ends. `exitCode` and `signal` are already set when it runs. A listener added after the end is never called.
- `write(data)` → sends the data to the pty as typed input. No effect after the process ended.
- `stop()` → sends `SIGTERM` to the process. If the process is still alive after `stopTimeoutMs`, sends `SIGKILL`.
  - on Windows (no signals) → ends the process and every process of its console at once. If the process is still alive after `stopTimeoutMs`, ends it by its pid. `signal` stays `undefined`; `stopRequested` tells the stop apart.
  - hosted WSL session → sends `SIGTERM` to Claude Code inside the distribution (`wslSignalCommand` through `run`), then `SIGKILL` if it is still alive after `stopTimeoutMs`, as on Linux. A signal that cannot be sent (failed run or exit code other than `0`) → ends the `wsl.exe` console instead.
  - no effect after the process ended, or while a previous `stop()` is still waiting.
  - the end of the process follows the normal path: `exited`, `onExit` listeners, viewers' `end()`.
- `resize(cols, rows)` → resizes the pty and its mirror. No effect after the process ended, also when the pty is already closed before the exit event (it never throws).
- `attach(viewer) → detach()` → connects a viewer `{ send(data), end() }`.
  - the first `send` carries the snapshot of the mirror (TerminalMirror)
  - after it, every new pty output reaches `send`, in order, with nothing lost or repeated between snapshot and live output
  - after the process ended, `end()` is called once
  - attaching to an ended session → `send(snapshot)`, then `end()`
  - `detach()` → the viewer gets nothing more. The process keeps running.

## Rules and invariants

- A session's process stops only when it exits by itself, when `stop()` is called, or when the server stops. Viewers never stop it.
- A session holds one pty while its process runs, and none once it ended. On Linux and on macOS, many starts and stops never use up the system's ptys.
- Only `write` sends input to the pty. The registry never writes to it on its own.
- Every pty output goes to the session mirror, also when no viewer is attached.
- Several viewers can attach to the same session. Each gets the full sequence.

## Dependencies

- TerminalMirror
- WslPath, WslSessionLaunch, WslHookRelay (module wsl)

## Requirements served

- `plan-claude_sessions_client/REQ-1`, `plan-claude_sessions_client/REQ-6`, `plan-claude_sessions_client/REQ-7`, `plan-claude_sessions_client/REQ-10`, `plan-claude_sessions_client/REQ-14`, `plan-claude_sessions_client/REQ-23`, `plan-claude_sessions_client/REQ-25`, `plan-claude_sessions_client/REQ-26`, `plan-claude_sessions_client/REQ-29`
- `plan-session_notifications/REQ-21`, `plan-session_notifications/REQ-22`, `plan-session_notifications/REQ-23`
- `plan-macos_support/REQ-3`
- `plan-windows_native/REQ-3`, `plan-windows_native/REQ-69`, `plan-windows_native/REQ-70`, `plan-windows_native/REQ-72`
