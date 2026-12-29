---
batch: sessions-on-mac
feature: Sessions on macOS
closed_req: REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9
depends: —
---

# Batch — Sessions on macOS

The REQs are in `../requirements.md`. Commands need Node 22.23.5: run `source ~/.nvm/nvm.sh && nvm use 22` first.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/server/history/external-session-check.ts` | On macOS, tell whether the pid of a `<pid>.json` file is alive by asking the system for that process, not through `procDir`. Linux keeps `<procDir>/<pid>`. | REQ-4, REQ-5, REQ-6 | — |
| INT-2 | modify | `src/server/sessions/session-registry.ts` | On macOS, a stopped or exited session releases its pty. Find the cause of the `500` of `POST /api/sessions` after many sessions, and fix it. Linux behaviour does not change. | REQ-3 | — |

REQ-1, REQ-2, REQ-7, REQ-8 and REQ-9 need no source change on macOS. Their code is shared, and only tests fail because of the platform. They close when the tests of this batch pass on macOS.

## Tests to adapt on macOS

For the tester. The rule for Linux-only tests is in `../requirements.md`, under REQ-67.

- **e2e start.** `playwright.config.ts` (line 18) reads `/proc/<pid>/stat` for the launcher marker, so the e2e suite cannot start on macOS. Give it a macOS path. The final form of the marker on macOS comes from `batch-processes-on-mac/INT-3`. The tester of that batch aligns it.
- **Temp folder paths.** macOS gives the real path of the temp folder, `/private/var/folders/...`, and `os.tmpdir()` gives `/var/folders/...`. The fake CLI prints the real path. Unit tests and e2e specs compare real paths. Unit files: `src/server/sessions/session-registry.test.ts`, `src/server/sessions/attach-session-route.test.ts`, `src/server/git/git-runner.test.ts`, `src/server/folders/folder-route.test.ts`.
- **Process reading.** `src/server/main.test.ts` (line 802) reads `/proc` in a helper. `src/server/main-ended-external.test.ts`, `src/server/main-attention.test.ts`, `src/server/main-first-scan.test.ts` and `src/server/history/external-session-check.test.ts` do not list external sessions on macOS. After INT-1 they pass on macOS. A helper that needs the real `/proc` gets a macOS way, or runs on Linux only.
- **Browser e2e on macOS.** The gatekeeper's baseline run on `main` on 2026-12-01 gave 464 failed and 650 passed. From about test 600 to the end, `POST /api/sessions` answered `500` (225 failures). INT-2 fixes this. After this batch, the specs of hosted sessions, external sessions, resume, git explorer, folders, settings, update notice and local access pass on macOS. Examples: `hosted-session`, `external-sessions`, `ended-external-sessions`, `dismiss-resume`, `resume-session`, `git-explorer`, `project-path`, `local-access`, `settings-layout`. A spec that fails because of a later batch, such as shortcuts, processes or file drop, stays for that batch's tester.

## Human acceptance

### Scenario: A Claude Code session of the macOS Terminal shows in the browser client

- REQ → REQ-1, REQ-4
- Given → on the Mac, the backend runs with `npm start`, and Claude Code runs in the macOS Terminal in a project folder
- When → the user opens `http://127.0.0.1:4001` in Chrome
- Then → the list shows the external session with its project and state, and a click shows its conversation

### Scenario: The user works in a hosted session on the Mac

- REQ → REQ-3, REQ-7, REQ-8
- Given → the browser client is open on the Mac
- When → the user starts a new session on a git project chosen in the folder dialog, then opens "Git Explorer"
- Then → the terminal shows Claude Code, and the git explorer shows the changes and the history of the project
- And → "Terminate" stops the session, and new sessions keep starting after many starts and stops

### Scenario: A closed Terminal window leaves an ended entry that the user resumes

- REQ → REQ-5, REQ-6
- Given → an external session of the macOS Terminal shows in the list
- When → the user closes that Terminal window, then clicks "Resume" on the ended entry
- Then → the session opens as a hosted session in the client

### Scenario: "Resume Here" warns about a session that still runs

- REQ → REQ-6
- Given → an external session still runs in the macOS Terminal
- When → the user clicks "Resume Here"
- Then → the running-elsewhere warning shows

### Scenario: Settings and update notice on the Mac

- REQ → REQ-9
- Given → the browser client is open on the Mac
- When → the user opens the settings and clicks "Check for Updates"
- Then → the Updates section shows the result of the check, as on Linux

### Scenario: Another machine cannot reach the backend

- REQ → REQ-2
- Given → the backend runs on the Mac
- When → the user opens the Mac's network address and port from another machine
- Then → the page does not load
