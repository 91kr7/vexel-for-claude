---
module: wsl
component: WslDistributionAccess
type: backend service
---

# WslDistributionAccess

**Purpose** → reaches a running WSL distribution from the Windows backend: its user's home, its Claude Code folder seen from Windows, and the run of one command inside it.

## Contract

- `new WslDistributionAccess(options?)`
  - `options.list` → gives the distributions. Default: `listWslDistributions` with `options.run`.
  - `options.run` → the WslRunner. Default: `runWslExe`.
  - `options.listLimitMs` → time limit of one list. Default: 1000.
  - `options.listReuseMs` → calls within this time after the start of a list share it. Default: 1000.
  - `options.startLimitMs` → time limit of `start`. Default: 60000.
- `distributions() → Promise<WslDistribution[]>` → the distribution list, a copy.
  - a list that started less than `listReuseMs` ago, or is still running, is shared. Otherwise a new list starts.
  - a list that takes longer than `listLimitMs` → the previous list, `[]` the first time. The slow list goes on, and its result serves the next calls.
  - a list that fails → the previous list, `[]` the first time.
- `run(distribution, command, options?) → Promise<{ stdout, exitCode }>` → runs `command` (program and arguments) inside `distribution` with `wsl.exe --distribution <d> --exec`, as its default user, with no shell of Windows or of the distribution around it.
  - `stdout` → the output as UTF-8 text.
  - `options.timeoutMs` → time limit. Default: the WslRunner one.
  - rejects as the WslRunner does.
- `start(distribution) → Promise<void>` → starts the distribution when it is stopped (it runs `true` inside it), and resolves once `distributions()` gives it as running. Already running → no command. Rejects when the list does not hold it, when the command fails, or past `startLimitMs`. Called only for SessionRestore, with the user's "start WSL" choice on.
- `home(distribution) → Promise<string>` → the `HOME` of the default user of the distribution, e.g. `/home/me`.
  - rejects when the command fails or gives no path that starts with `/`.
  - a home found once is kept for the life of the object: later calls run no command.
- `claudeDir(distribution) → Promise<string>` → `wslWindowsPath(distribution, <home>/.claude)`, e.g. `\\wsl.localhost\Ubuntu\home\me\.claude`.
- `isFolder(distribution, linuxPath) → Promise<boolean>` → `true` when `linuxPath` is a folder of the distribution.
  - read through `wslWindowsPath`; a missing path or a file → `false`.
  - any other read failure (e.g. `\\wsl.localhost` refuses the Windows drives under `/mnt`) → asks the distribution with `test -d`; exit `0` → `true`, else or a failed run → `false`.
- `runningClaudeFolders() → Promise<WslClaudeFolder[]>` → one entry per running distribution of `distributions()`, in its order: `{ distribution, claudeDir, procDir }`.
  - `procDir` → `wslWindowsPath(distribution, "/proc")`: the process table of the distribution.
  - a distribution whose home cannot be found is left out.
- `wslWindowsPath(distribution, linuxPath) → string` (exported function) → `\\wsl.localhost\<distribution>` followed by `linuxPath` with each run of `/` turned into one `\` and no trailing `\`.
- `wslExecArguments(distribution, command) → string[]` (exported function) → `["--distribution", distribution, "--exec", ...command]`: the `wsl.exe` arguments of `run`. GitRunner uses them too.
- `waitAtMost(promise, limitMs) → Promise<T | undefined>` (exported function) → the value of `promise`, or `undefined` when it takes longer than `limitMs`.

## Rules and invariants

- The callers pass only running distributions, except to `start`: the commands of `run` and `home`, and the `\\wsl.localhost` paths, start a stopped distribution.
- `runningClaudeFolders` runs commands only in distributions that the list gives as running.
- No program in the distribution connects to Windows: the backend reads files through `\\wsl.localhost` and starts commands with `wsl.exe`.

## Dependencies

- WslDistributionList

## Requirements served

- `plan-windows_native/REQ-58`, `plan-windows_native/REQ-59`, `plan-windows_native/REQ-69`, `plan-windows_native/REQ-75`
- `plan-windows_native/REQ-79`
