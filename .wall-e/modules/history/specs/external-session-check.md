---
module: history
component: ExternalSessionCheck
type: backend service
---

# ExternalSessionCheck

**Purpose** → tells which Claude Code sessions still run in a process the client does not host, for example a terminal.

## Contract

- `new ExternalSessionCheck(options?)`
  - `options.claudeDir` → the Claude Code folder. Default: `defaultClaudeDir()` of SessionHistory.
  - `options.procDir` → the process folder: a process is alive when the folder `<procDir>/<pid>` exists. Used on every platform when given.
  - no `options.procDir` → Linux: `/proc`. macOS: the system is asked whether a process with that pid exists, also one of another user. Pid `0` is never alive.
- `runningSessionIds(hostedPids) → Promise<Set<string>>` → the `sessionId` values of the files `<claudeDir>/sessions/<pid>.json` where:
  - the name is only digits plus `.json`
  - the process `<pid>` is alive (see `options.procDir`)
  - `<pid>` is not in `hostedPids` (the pids of the processes the client hosts)
- `runningSessions(hostedPids) → Promise<RunningSessionFile[]>` → the same files as `runningSessionIds`, with their data: `{ pid, sessionId, cwd?, kind?, status?, updatedAt? }`.
  - `pid` → the number in the file name.
  - `cwd`, `kind`, `status` → present only when they are strings in the file. `updatedAt` → present only when it is a number.
- a file with invalid JSON or without a string `sessionId` → ignored.
- no `sessions` folder → empty set (empty array for `runningSessions`).

## Rules and invariants

- It never opens a file of `<claudeDir>/sessions` whose name is not `<digits>.json`. The `<pid>.<hash>.key` files hold credentials.
- It opens files read-only and never writes under `claudeDir`.

## Dependencies

- SessionHistory (for `defaultClaudeDir()`)

## Requirements served

- `plan-claude_sessions_client/REQ-27`, `plan-claude_sessions_client/REQ-29`
- `plan-macos_support/REQ-4`, `plan-macos_support/REQ-5`, `plan-macos_support/REQ-6`
