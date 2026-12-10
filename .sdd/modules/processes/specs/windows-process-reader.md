---
module: processes
component: WindowsProcessReader
type: backend service
---

# WindowsProcessReader

**Purpose** → on Windows, which has no `/proc`, reads the facts of the current Windows user's processes with the system tools. The markers and the folder come from the WindowsProcessMarkers files.

## Contract

- `new WindowsProcessReader({ markerDir, run? })` → `markerDir` is the folder of the marker files; `run` default `runWindowsTool`.
- `runWindowsTool(file, args) → Promise<string>` → runs the tool with no shell and no window, and gives its standard output.
  - a non-zero exit code → still the output.
  - the tool cannot start or is stopped → rejects.
- `readProcesses() → Promise<ProcessFacts[]>` → one entry per process whose owner is the current Windows user (Windows PowerShell, `Win32_Process` and the owner of each process token).
  - `pid`, `ppid` → numbers.
  - `startTicks` → the creation time in whole epoch ms, as text. With `pid` it names one process run.
  - `startedAt` → the same creation time, as a number.
  - `argv` → the command line split by `splitWindowsCommandLine`; `[]` when Windows gives none.
  - `cwd`, `markers` → from the marker record of the same pid, only when the process started at or before the record's `writtenAt`.
  - `environment` → the `environment` of that record, when it has one: the WSL distribution of a hosted WSL session (its `wsl.exe` process).
  - `cwdPackageName` → `name` of `<cwd>/package.json`; missing when there is no such file or name.
  - no matching record → no `cwd` and no markers (`testServer: false`).
  - the PowerShell run fails → rejects.
- `readListeningPorts(pids) → Promise<Map<pid, number[]>>` → for each pid, the TCP ports (IPv4 and IPv6) it listens on, sorted, from `netstat -a -n -o`.
  - a row counts as listening when its foreign port is `0`. The state word is not read: Windows translates it.
  - a pid with no listening row → no entry. `netstat` fails → no entry.
- `isRunning(pid, startTicks) → Promise<boolean>` → `true` when a process with that pid runs and its creation time is `startTicks`. Else `false`, also when the pid now names another process run or the query fails.
- `splitWindowsCommandLine(text) → string[]` → the arguments as `CommandLineToArgvW` gives them:
  - the program name ends at the closing quote, or at the first blank; backslashes are plain there.
  - then: blanks split outside quotes; `2n` backslashes before a quote → `n` backslashes and the quote opens or closes; `2n+1` → `n` backslashes and a literal quote; `""` inside quotes → a literal quote; `""` alone → an empty argument.

## Rules and invariants

- It reads only when called: no timer, no cache between calls.
- Every tool runs through `execFile` from `%SystemRoot%\System32`, with no shell. The PowerShell script goes as `-EncodedCommand`; the only value put in it is a checked integer pid.
- A process whose token cannot be opened (another user, or an elevated process) is not read.
- A desktop launcher marker on Windows must use the same start mark: `<pid>:<creation time in epoch ms>`.

## Dependencies

- WindowsProcessMarkers (`readProcessMarkerRecords`)
- ProcessReader (`ProcessFacts`)

## Requirements served

- `plan-windows_native/REQ-13`, `plan-windows_native/REQ-14`, `plan-windows_native/REQ-16`
- `plan-windows_native/REQ-80`
