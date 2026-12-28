---
module: processes
component: MacProcessReader
type: backend service
---

# MacProcessReader

**Purpose** → on macOS, which has no `/proc`, reads the facts of the current user's processes from the system tools. It gives ProcessReader the same facts that `/proc` gives on Linux.

## Contract

- `new MacProcessReader({ uid?, run? })` → `uid` default the server's own user id; `run` default `runTool`.
- `runTool(file, args) → Promise<string>` → runs the tool with no shell, with `LC_ALL=en_US.UTF-8` and `TZ=UTC0`, and gives its standard output.
  - a non-zero exit code → still the output (e.g. `lsof` exits 1 when a pid is gone).
  - the tool cannot start or is stopped by a signal → rejects.
- `readProcesses() → Promise<ProcessFacts[]>` → one entry per process of `ps` whose effective user id is `uid`.
  - `pid`, `ppid` → numbers.
  - `startTicks` → the start mark: the start time of `ps -o lstart` (UTC), in whole epoch seconds, as text. With `pid` it names one process run.
  - `startedAt` → the start mark × 1000 (epoch ms).
  - `argv` → the arguments as `ps` shows them.
    - the argument line starts with the `ps -o comm` value (argv[0] as the process started it, by name or by path, spaces kept), followed by a space or the end → `argv[0]` is that value, and only the rest is split at each space.
    - otherwise → the whole line is split at each space.
    - an argument after `argv[0]` that holds a space shows as several.
  - `cwd` → the current folder of the process from `lsof`; missing when it cannot be read.
  - `cwdPackageName` → `name` of `<cwd>/package.json`; missing when there is no such file or name.
  - `markers` → the same markers as on Linux (see ProcessReader), from the environment that `ps -E` shows after the arguments. An environment entry starts at a space followed by `NAME=`.
  - a process that starts, ends or changes its arguments between the two `ps` reads → skipped.
  - an environment that macOS hides (e.g. a system program) → no markers (`testServer: false`).
  - `ps` cannot start → rejects. `lsof` cannot start → no `cwd` for any process.
- `readListeningPorts(pids) → Promise<Map<pid, number[]>>` → for each pid, the TCP ports it listens on (`lsof`, state `LISTEN`, IPv4 and IPv6), sorted, no duplicates.
  - no pids → empty map, no tool runs.
  - a process with no listening socket → no entry. `lsof` cannot start → empty map.
- `isRunning(pid, startTicks) → Promise<boolean>` → `true` when `ps` lists the pid with the same start mark and the process is not a zombie (`Z`). Else `false`: no such pid, another process run on the same pid, an invalid pid, or `ps` cannot start.

## Rules and invariants

- It reads only when called: no timer, no cache between calls.
- It runs only `/bin/ps` and `/usr/sbin/lsof`, with `execFile` and no shell.
- The start mark has the same form as the launcher marker of the desktop app on macOS (BackendLauncher, module desktop), so the hanging rule matches the two.

## Dependencies

- ProcessReader (`ProcessFacts` and the parsing of the markers)

## Requirements served

- `plan-macos_support/REQ-10`, `plan-macos_support/REQ-11`
