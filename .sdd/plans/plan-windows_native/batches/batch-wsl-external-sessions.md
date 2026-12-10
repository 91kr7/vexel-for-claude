---
batch: wsl-external-sessions
feature: External WSL sessions
closed_req: REQ-58, REQ-59, REQ-60, REQ-61, REQ-62, REQ-63, REQ-64, REQ-65, REQ-66
depends: sessions-on-windows, windows-notifications
---

# Batch — External WSL sessions

Everything in this batch runs only when the backend runs natively on Windows. Linux, the Linux app under WSL and macOS keep their current code path.

How the backend reaches a distribution (decision of the plan): the backend stays on `127.0.0.1`, and no program in WSL connects to Windows. The backend reads the files of a running distribution through `\\wsl.localhost\<distribution>\...`. It runs commands inside a distribution with `wsl.exe`. So the integration needs no change of the WSL network settings (REQ-86).

A stopped distribution is never started by the scan. Only a pick of the user starts it (batch wsl-hosted-sessions).

## What this batch builds

- **Distribution list** → the WSL 2 distributions of the current Windows user, with their state, read without starting any.
- **Distribution access** → for a running distribution: its user's home, its Claude Code folder seen from Windows, and the run of one command inside it.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | backend, new WSL area | Distribution list: the WSL 2 distributions with running or stopped and the default one, read with `wsl.exe` without starting any. It leaves out WSL 1 and `docker-desktop`, `docker-desktop-data`. No WSL gives an empty list. | REQ-59, REQ-66 | — |
| INT-2 | create | backend, WSL area | Distribution access: for a running distribution, the home of its default user, its Claude Code folder as `\\wsl.localhost\<distribution>\...`, and the run of one command inside it with `wsl.exe`, with no Windows shell. | REQ-58, REQ-59 | INT-1 |
| INT-3 | modify | `src/server/history/external-session-check.ts` | On Windows, also gives the live session files of each running distribution. A file is alive by the process table of its distribution, and it carries its distribution. | REQ-58, REQ-59, REQ-60, REQ-62 | INT-2 |
| INT-4 | modify | `src/server/external/external-session-scanner.ts` | Each entry carries its environment. The scan reads the distribution list each time, so a distribution that starts or stops joins or leaves. A slow distribution does not delay the others. | REQ-58, REQ-59, REQ-60, REQ-62, REQ-63, REQ-64, REQ-65 | INT-1, INT-3 |
| INT-5 | modify | `src/server/history/session-history.ts` | `get(id)` also finds a session in the Claude Code folder of a running distribution, for the label and the resumable mark. | REQ-58, REQ-60 | INT-2 |
| INT-6 | modify | `src/server/external/transcript-reader.ts` | Finds the transcript and the subagent files of a WSL session in the Claude Code folder of its distribution, read-only. | REQ-58, REQ-61 | INT-2 |
| INT-7 | modify | `src/server/sessions/session-state-tracker.ts` | On Windows, the summary of a hosted session carries the environment "Windows". | REQ-63 | — |
| INT-8 | modify | `src/web/sessions/SessionList.tsx` | On a Windows backend, each entry shows its environment: "Windows" or the name of the distribution. Linux and macOS show nothing new. | REQ-63 | INT-4, INT-7 |

The AttentionMonitor, the notifications and the "Resume Here" warning work on every external entry, so they need no change for WSL entries.

## Human acceptance

### Scenario: A Claude Code session of a WSL terminal shows in the Windows app

- REQ → REQ-58, REQ-60, REQ-61, REQ-63, REQ-64
- Given → the Windows app runs, and Claude Code runs in an Ubuntu terminal in `/home/me/demo`
- When → the user looks at the session list
- Then → within the delay of Linux, an external entry of `demo` shows with "Ubuntu", its state and its live read-only conversation
- And → hosted Windows sessions show "Windows"

### Scenario: The state and the end of a WSL session follow its terminal

- REQ → REQ-60, REQ-65
- Given → the external WSL entry of `demo` is in the list, and the desktop app runs with its window in the background
- When → Claude Code in the Ubuntu terminal asks for a permission
- Then → within 5 seconds the entry shows "needs input" and a Windows notification appears
- And → after the user closes the Ubuntu terminal, the entry moves to the ended group

### Scenario: "Resume Here" warns about a running WSL session

- REQ → REQ-62
- Given → the external WSL entry of `demo` runs and is open
- When → the user clicks "Resume Here"
- Then → the running-elsewhere warning shows, as on Linux

### Scenario: The scan never starts a distribution

- REQ → REQ-59
- Given → Ubuntu runs, Debian is stopped, and both have Claude Code sessions in their history
- When → the Windows app runs for a minute
- Then → `wsl --list --verbose` still shows Debian as stopped, and the list shows only the sessions of Ubuntu and Windows

### Scenario: A Windows machine with no WSL

- REQ → REQ-66
- Given → WSL is not installed
- When → the user opens the Windows app
- Then → the Windows sessions show as usual, with no error
