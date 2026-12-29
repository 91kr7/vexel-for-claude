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
  - `options.stopTimeoutMs` → how long `Session.stop()` waits before `SIGKILL`. Default: 5000.
- `start(cwd, resume?) → Session` → spawns the CLI in a pty, with `cwd` as working directory.
  - `resume` → `{ sessionId, firstUserMessage? }`: the past Claude Code session to resume.
  - arguments: `--settings <settingsPath>` when `settingsPath` is set, then `--resume <sessionId>` when `resume` is given. Nothing else. Never a permission flag.
  - environment: the server environment, plus `TERM=xterm-256color`, `COLORTERM=truecolor` and `AI_CLIENT_SESSION_ID=<session id>`.
  - initial size: 120 columns, 30 rows.
  - the session gets a new unique id (UUID).
  - calls every `onSessionStart` listener with the session before it returns.
- `onSessionStart(listener) → unsubscribe` → `listener(session)` for each session started later.
- `get(id) → Session | undefined` → the session with that id, also after its process ended.
- `list() → Session[]` → every session started, in start order, ended ones included.
- `hostedPids() → number[]` → the `pid` of every session whose process has not ended.

`Session`:

- `id`, `cwd` → read only.
- `pid` → the process id of the CLI.
- `resumedFrom` → the `resume` given to `start`, or `undefined`.
- `exited` → `true` once the process ended.
- `exitCode` → the exit code, once the process exited by itself. `undefined` while it runs, and when a signal ended it.
- `signal` → the number of the signal that ended the process (e.g. `9` for `SIGKILL`). `undefined` while it runs, and when it exited by itself.
- `stopRequested` → `true` once `stop()` was called while the process was running. Else `false`. It never goes back to `false`.
- `onExit(listener) → unsubscribe` → `listener()` once, when the process ends. `exitCode` and `signal` are already set when it runs. A listener added after the end is never called.
- `onScreenChange(listener) → unsubscribe` → `listener()` after new output, once the mirror holds it. Outputs within 100 ms give one call. A session with no output gives none, and an ended one neither.
- `write(data)` → sends the data to the pty as typed input. No effect after the process ended.
- `paste(text)` → sends the text as a terminal pastes it: a carriage return for each line end, inside the bracketed paste marks when the CLI turned them on. No Enter is added.
- `outputRead() → Promise<void>` → resolves once the mirror holds all the output received so far.
- `answerList() → { text, options } | undefined` → readAnswerList on the visible rows of the mirror.
- `showsAnswerList() → boolean` → showsAnswerList on the visible rows of the mirror.
- `stop()` → sends `SIGTERM` to the process. If the process is still alive after `stopTimeoutMs`, sends `SIGKILL`.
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
- Only `write` and `paste` send input to the pty. The registry never writes to it on its own.
- Every pty output goes to the session mirror, also when no viewer is attached.
- Several viewers can attach to the same session. Each gets the full sequence.

## Dependencies

- showsAnswerList, readAnswerList
- TerminalMirror

## Requirements served

- `plan-claude_sessions_client/REQ-1`, `plan-claude_sessions_client/REQ-6`, `plan-claude_sessions_client/REQ-7`, `plan-claude_sessions_client/REQ-10`, `plan-claude_sessions_client/REQ-14`, `plan-claude_sessions_client/REQ-23`, `plan-claude_sessions_client/REQ-25`, `plan-claude_sessions_client/REQ-26`, `plan-claude_sessions_client/REQ-29`
- `plan-session_notifications/REQ-21`, `plan-session_notifications/REQ-22`, `plan-session_notifications/REQ-23`
- `plan-macos_support/REQ-3`
- `plan-unified_ui/REQ-75`, `plan-unified_ui/REQ-101`
