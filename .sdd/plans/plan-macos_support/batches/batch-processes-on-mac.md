---
batch: processes-on-mac
feature: Processes on macOS
closed_req: REQ-10, REQ-11, REQ-12
depends: —
---

# Batch — Processes on macOS

The REQs are in `../requirements.md`. Commands need Node 22.23.5: run `source ~/.nvm/nvm.sh && nvm use 22` first.

## What this batch builds

- **Mac process reader** → reads the current user's processes on macOS. It gives ProcessReader the facts that `/proc` gives on Linux.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | backend, processes area | Mac process reader: pid, parent, start mark and start time, arguments, folder, app markers of the environment, and listening TCP ports of the user's processes. It runs the system tools (e.g. `ps`, `lsof`) with no shell, only when called. | REQ-10, REQ-11 | — |
| INT-2 | modify | `src/server/processes/process-reader.ts` | On macOS, `readProcesses`, `readListeningPorts` and `isRunning` use the reader of INT-1, with the same contract. Linux keeps `/proc`. | REQ-10, REQ-11, REQ-12 | INT-1 |
| INT-3 | modify | `src/desktop/backend-launcher.ts` | On macOS, the start mark of the launcher marker `AI_CLIENT_LAUNCHER` comes from the system, in the form INT-1 gives. So the hanging rule finds the launcher. Desktop code imports no server code. | REQ-11 | — |

## Tests to adapt on macOS

For the tester. The rule for Linux-only tests is in `../requirements.md`, under REQ-67.

- **Unit files.** `src/server/main-processes.test.ts`, `src/server/processes/terminate-process-route.test.ts` and `src/server/processes/process-reader.test.ts` fail on macOS with `scandir '/proc'` ENOENT. A test of the `/proc` reading on the real machine runs on Linux only. A test that gives its own fake `procDir` keeps running on macOS. The tests of the macOS path pass on macOS.
- **e2e launcher marker.** `playwright.config.ts` writes the launcher marker on macOS (adapted by `batch-sessions-on-mac`). Align its form with the form of INT-3, so the e2e servers are not shown as hanging.
- **Browser e2e.** `processes.spec.ts` and `terminate-process.spec.ts` pass on macOS.

## Human acceptance

### Scenario: The Processes section lists the app's processes on the Mac

- REQ → REQ-10, REQ-11
- Given → on the Mac, the backend runs with `npm start` and has one hosted session
- When → the user opens the settings, then "Processes"
- Then → the rows show the app server with its port and the Claude session, with the same kinds and marks as on Linux

### Scenario: Terminate ends a hosted session from the Processes section

- REQ → REQ-12
- Given → the Processes section shows a hosted Claude session
- When → the user clicks "Terminate" on its row and confirms
- Then → the row goes away and the session shows as ended in the list

### Scenario: A server whose desktop app is gone shows as hanging

- REQ → REQ-11
- Given → the desktop app started the backend, and the user force-quit the desktop app from the Activity Monitor
- When → the user opens "Processes" in the browser client
- Then → the server row shows the hanging mark
