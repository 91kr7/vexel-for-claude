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
  - no `options.procDir` → Linux: `/proc`. macOS and Windows: the system is asked whether a process with that pid exists, also one of another user. Pid `0` is never alive.
  - `options.wsl` → WslDistributionAccess: gives the Claude Code folders of the running distributions. Default: none, so only the local folder is read.
  - `options.wslReadLimitMs` → time limit of the read of one distribution. Default: 1000.
- `runningSessionIds(hostedPids) → Promise<Set<string>>` → the `sessionId` values of the files `<claudeDir>/sessions/<pid>.json` where:
  - the name is only digits plus `.json`
  - the process `<pid>` is alive (see `options.procDir`)
  - `<pid>` is not in `hostedPids` (the pids of the processes the client hosts)
- `runningSessions(hostedPids) → Promise<RunningSessionFile[]>` → the same files as `runningSessionIds`, with their data: `{ pid, sessionId, cwd?, kind?, status?, updatedAt?, distribution? }`.
  - `pid` → the number in the file name.
  - `cwd`, `kind`, `status` → present only when they are strings in the file. `updatedAt` → present only when it is a number.
  - `distribution` → the name of the distribution of a WSL file (below). Absent for a file of `claudeDir`.
- with `options.wsl` → `runningSessionIds` and `runningSessions` also give the files of each distribution of `runningClaudeFolders()`:
  - the files `<claudeDir of the distribution>/sessions/<pid>.json`, with the same name and data rules.
  - alive → the folder `<procDir of the distribution>/<pid>` exists: the process table of that distribution.
  - `hostedPids` does not apply: they are pids of Windows.
  - each distribution is read in parallel. A read that takes longer than `wslReadLimitMs` → the files of the previous read of that distribution (none the first time). The slow read goes on, and its result serves the next calls.
  - `runningClaudeFolders()` fails → no WSL file.
- a file with invalid JSON or without a string `sessionId` → ignored.
- no `sessions` folder → empty set (empty array for `runningSessions`).

## Rules and invariants

- It never opens a file of `<claudeDir>/sessions` whose name is not `<digits>.json`. The `<pid>.<hash>.key` files hold credentials.
- It opens files read-only and never writes under `claudeDir` or under the Claude Code folder of a distribution.
- It reads only the distributions that `runningClaudeFolders()` gives, so it starts no stopped distribution.

## Dependencies

- SessionHistory (for `defaultClaudeDir()`)
- WslDistributionAccess (module wsl)

## Requirements served

- `plan-claude_sessions_client/REQ-27`, `plan-claude_sessions_client/REQ-29`
- `plan-macos_support/REQ-4`, `plan-macos_support/REQ-5`, `plan-macos_support/REQ-6`
- `plan-windows_native/REQ-4`, `plan-windows_native/REQ-5`, `plan-windows_native/REQ-6`
- `plan-windows_native/REQ-58`, `plan-windows_native/REQ-59`, `plan-windows_native/REQ-60`, `plan-windows_native/REQ-62`
