---
module: processes
component: WindowsProcessMarkers
type: backend service
---

# WindowsProcessMarkers

**Purpose** → on Windows, the app servers write the markers and the folder of their own process and of each session they start, so that WindowsProcessReader can read them. Windows gives no way to read them from another process.

## Contract

- `processMarkerDirOf(dataDir)` → `<dataDir>/processes`.
- record file → `<dir>/<pid>.json`, body `{ pid, writtenAt, cwd, markers, environment? }`. `environment` → only for a session that runs in a WSL distribution: its name. `writtenAt` is epoch ms; `markers` has the shape of ProcessReader's markers.
- `markersOfEnvironment(env) → ProcessMarkers` → the markers ProcessReader would read from that environment.
- `readProcessMarkerRecords(dir) → Promise<ProcessMarkerRecord[]>` → the valid records of the folder.
  - a missing folder → `[]`.
  - a file that is not JSON, has a bad shape (an `environment` that is not text included), or whose name is not `<its pid>.json` → skipped.
- `recordWindowsProcesses({ dir, registry, ownEnvironment, ownPid?, ownCwd?, sessionEnvironment?, isAlive? }) → Promise<void>`
  - creates `dir` when missing.
  - removes the records of other pids that no longer run (`isAlive`, default `process.kill(pid, 0)`; `EPERM` counts as running).
  - writes the server record: `ownPid` (default the own pid), `ownCwd` (default the current folder), markers of `ownEnvironment`.
  - each session the registry starts → a record with its pid and folder, the markers of `sessionEnvironment()` (default the current environment) and `sessionId` = the session id. A hosted WSL session also gets its `environment`, and its folder is its Linux folder.
  - a session exits → its record is removed.
  - the server process exits → every record it wrote and did not remove yet is removed.
  - a write or remove that fails → ignored; the server start does not fail.

## Rules and invariants

- A record is replaced as a whole: the reader never sees half a file.
- A record left by a process killed by force stays until the next server start, or until its pid is reused. The reader ignores it for a process that started after `writtenAt`.

## Dependencies

- ProcessReader (`parseMarkers`)
- SessionRegistry (module sessions), only its `onSessionStart`

## Requirements served

- `plan-windows_native/REQ-13`, `plan-windows_native/REQ-14`
- `plan-windows_native/REQ-80`
