---
batch: processes-on-windows
feature: Processes on Windows
closed_req: REQ-13, REQ-14, REQ-15, REQ-16
depends: sessions-on-windows
---

# Batch — Processes on Windows

Windows has no `/proc`. It also gives no reliable way to read the environment or the current folder of another process. The app markers (`AI_CLIENT_SESSION_ID`, `AI_CLIENT_LAUNCHER`, `AI_CLIENT_TEST_SERVER`, `AI_CLIENT_CLAUDE_CLI`) and the folders therefore come from files that the app servers write. On Windows, Node ends a process at once on `SIGTERM`, so the server cannot clean up. A local request asks it to stop instead. Linux and macOS keep their current code path.

## What this batch builds

- **Windows process reader** → reads the current Windows user's processes and their listening ports, as `/proc` does on Linux.
- **Windows process marker file** → the markers and the folder of each app server and of each session it starts, for the Windows process reader.
- **Server shutdown route** → a local request that makes the server stop as on `SIGTERM`. It is named "shutdown" because the client already uses "stop" for sessions.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | backend, processes area | Windows process reader: the current Windows user's processes (pid, parent, start time, command line) and their listening TCP ports, read with a system tool through `execFile`, with no shell. `isRunning` checks pid and start time. | REQ-13, REQ-16 | — |
| INT-2 | create | backend, processes area | Windows process marker file: each app server writes, in the client data folder, its own markers and folder, and those of each session it starts. It removes each record when its process ends. | REQ-13, REQ-14 | — |
| INT-3 | modify | `src/server/processes/process-reader.ts` | On Windows with no `procDir`, gives the facts of the Windows process reader, with the markers and the folder of the marker files. | REQ-13, REQ-14, REQ-16 | INT-1, INT-2 |
| INT-4 | modify | `src/server/processes/process-kind.ts` | On Windows, a server is `node.exe` with an argument that ends in `\src\server\main.ts`, and Electron is `electron.exe`. The Linux and macOS rules stay the same. | REQ-13 | — |
| INT-5 | create | backend, app area | Server shutdown route, on Windows only: a local request that makes the server do what it does on `SIGTERM`. LocalAccessGuard covers it. | REQ-15 | — |
| INT-6 | modify | `src/server/main.ts` | On Windows, registers the shutdown route and writes the marker files. Linux and macOS register neither. | REQ-14, REQ-15 | INT-2, INT-5 |
| INT-7 | modify | `src/server/processes/process-terminator.ts` | On Windows, an app server gets the shutdown request in place of `SIGTERM`, then the same 5 s end check. The other kinds keep the rules of Linux. | REQ-15 | INT-5 |

## Human acceptance

### Scenario: The Processes section lists the app's processes on Windows

- REQ → REQ-13, REQ-14, REQ-16
- Given → the backend runs on Windows with two hosted sessions, and a second backend runs from another terminal on port 4002
- When → the user opens "Settings", then "Processes"
- Then → the list shows this instance, the other app server with its port, and the two Claude sessions with their folders, with the same marks as on Linux
- And → no process of another Windows user shows

### Scenario: Terminate stops the other app server and its sessions

- REQ → REQ-15
- Given → the "Processes" section shows the app server on port 4002, which hosts one session
- When → the user clicks "Terminate" on that server and confirms
- Then → after "Refresh", the server and its session are gone from the list
