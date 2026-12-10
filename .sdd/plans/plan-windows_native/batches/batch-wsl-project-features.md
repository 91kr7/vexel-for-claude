---
batch: wsl-project-features
feature: Features on WSL projects
closed_req: REQ-79, REQ-80, REQ-81, REQ-82, REQ-83, REQ-84, REQ-85, REQ-86, REQ-87, REQ-88, REQ-89, REQ-90, REQ-91, REQ-92
depends: sessions-on-windows, processes-on-windows, desktop-launch, windows-window, windows-tray, windows-notifications, windows-keys, wsl-external-sessions, wsl-hosted-sessions
---

# Batch — Features on WSL projects

This is the last batch. It also closes the rules for the whole port (REQ-84 to REQ-92).

Every change sits behind a check of the platform. Linux, the Linux app under WSL and macOS keep their current code path. The Distribution access comes from the batch wsl-external-sessions. A folder of a distribution travels as its environment plus its Linux path (batch wsl-hosted-sessions).

Login decision for the usage limits (validated on 2026-12-08): the Windows login wins. Without it, the app uses the login of the default distribution when it runs and has one. Otherwise it uses the first other running distribution with a login, in name order. The app never starts a distribution for this.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/server/git/git-runner.ts` | A folder of a distribution runs the git of that distribution through the Distribution access. The read list, the variables, the timeout and the output cap stay the same. | REQ-79 | — |
| INT-2 | modify | `src/server/git/repository-route.ts`, `src/server/git/changes-route.ts`, `src/server/git/history-route.ts` | The routes take the environment of the folder and pass it to the GitRunner. | REQ-79 | INT-1 |
| INT-3 | modify | `src/web/git/repository-lookup-store.ts`, `src/web/git/changes-store.ts`, `src/web/git/diff-store.ts`, `src/web/git/history-store.ts`, `src/web/git/commit-files-store.ts` | Each git request sends the environment of the open session. | REQ-79 | INT-2 |
| INT-4 | modify | `src/server/processes/process-list.ts` | On Windows, also lists the Claude sessions that this app started inside each running distribution, each with its environment. | REQ-80 | — |
| INT-5 | modify | `src/web/settings/ProcessesSection.tsx` | On a Windows backend, each Claude session row shows its environment. | REQ-80 | INT-4 |
| INT-6 | modify | `src/server/processes/process-terminator.ts` | Terminate on a hosted WSL session runs `Session.stop()`, as the stop from the session list. | REQ-81 | INT-4 |
| INT-7 | modify | `src/server/sessions/usage-monitor.ts` | Reads the transcript of a hosted or external WSL session in the Claude Code folder of its distribution. | REQ-82 | — |
| INT-8 | modify | `src/server/claude-credentials-token.ts` | On Windows with no Windows login, gives the token of a distribution, by the login decision above. Still read-only. | REQ-83 | — |
| INT-9 | modify | `README.md` | States that native Windows is supported, with the WSL integration, the install steps on Windows and the limits of the spec. | REQ-85 | — |

Closing REQs with no INT of their own:

- REQ-84 → closes when this batch is done. The tester checks every feature on a Windows machine where Claude Code is installed only in WSL.
- REQ-86 → served by `batch-wsl-hosted-sessions/INT-4` and by the access path of the batch wsl-external-sessions. The tester checks it with the default WSL network settings.
- REQ-87 → the tester checks the client with 10 active sessions spread across Windows and two distributions.
- REQ-88, REQ-89, REQ-90 → served by the platform check that every INT of the plan carries. They close with the Linux run of the tester, the Ubuntu CI and the run of the human on macOS.
- REQ-91, REQ-92 → close with the full unit suite on Windows, run by the tester, and the unit suite of the Ubuntu CI on the pull request. A unit test that needs a facility only Linux has (a real D-Bus session bus, the real `/proc`) runs only on Linux, behind a platform condition. Every other test passes on Windows with no condition.

## Human acceptance

### Scenario: The git explorer of an Ubuntu project shows the git of Ubuntu

- REQ → REQ-79, REQ-82
- Given → a hosted Ubuntu session runs in `/home/me/demo`, a git repository with uncommitted changes
- When → the user clicks "Git Explorer"
- Then → the changes and the history are those that `git status` and `git log` show in Ubuntu
- And → the session entry shows its context and its estimated cost

### Scenario: The Processes section shows the sessions in the distributions

- REQ → REQ-80, REQ-81
- Given → the Windows app hosts one Windows session and one Ubuntu session
- When → the user opens "Settings", then "Processes"
- Then → the list shows both Claude sessions, marked "Windows" and "Ubuntu"
- And → after "Terminate" on the Ubuntu row, the session shows as ended in the session list, as after a stop from the list

### Scenario: The app works when Claude Code is only in WSL

- REQ → REQ-83, REQ-84, REQ-86
- Given → Claude Code is not installed on Windows, Ubuntu runs with a Claude Code login, and WSL has its default network settings
- When → the user starts an Ubuntu session from the Windows app and opens "Plan Usage"
- Then → the session works with its states and notifications, and "Plan Usage" shows the limits of the Ubuntu login

### Scenario: The README explains the Windows install

- REQ → REQ-85
- Given → the repository is on a Windows machine
- When → the user reads the README
- Then → it says that native Windows is supported with WSL sessions, lists the install steps and names the limits

### Scenario: Ten sessions across environments stay usable

- REQ → REQ-87
- Given → 10 sessions are active across Windows, Ubuntu and Debian
- When → the user moves through the list with Alt+Up and Alt+Down
- Then → each session opens with no visible delay, and the states stay current

### Scenario: Linux, WSL and macOS keep their behaviour

- REQ → REQ-88, REQ-89, REQ-90, REQ-91, REQ-92
- Given → the plan is complete
- When → the tester runs the unit suite on Windows, and the Ubuntu CI runs on the pull request
- Then → both pass, and the app on Ubuntu, under WSL and on macOS keeps its keys and its first-start look
