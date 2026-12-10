---
batch: sessions-on-windows
feature: Sessions on Windows
closed_req: REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12
depends: —
---

# Batch — Sessions on Windows

Every change sits behind a check of `process.platform` (`win32`) or of the path form. Linux and macOS keep their current code path.

## What this batch builds

- **Windows folder form** → one text for each Windows folder, so the stores and the page compare Windows folders as plain text.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `package.json` | npm installs the app on Windows: `os` also allows `win32`. The scripts the user runs (`start`, `dev`, `build`) also run in the Windows shell. Their Linux and macOS commands stay the same. | REQ-1, REQ-10 | — |
| INT-2 | modify | `src/server/sessions/session-name-store.ts` | On Windows, `dataDirOf()` falls back to `%LOCALAPPDATA%\ai-client` when `AI_CLIENT_DATA_DIR` is not set. Linux keeps `$XDG_DATA_HOME/ai-client`. | REQ-1, REQ-9 | — |
| INT-3 | modify | `src/server/history/session-history.ts` | On Windows, `defaultClaudeDir()` takes the home folder from the user profile when `HOME` is not set. The Claude Code folder is then `%USERPROFILE%\.claude`, also for the transcripts and the login. | REQ-4, REQ-6, REQ-11, REQ-12 | — |
| INT-4 | modify | `src/server/history/external-session-check.ts` | On Windows with no `procDir`, a pid is alive when Windows has a process with that pid. | REQ-4, REQ-5, REQ-6 | — |
| INT-5 | modify | `src/server/sessions/session-registry.ts` | On Windows, starts Claude Code in a ConPTY and finds it as a terminal does (`claude.exe` or `claude.cmd` on the `PATH`). `stop()` ends the process and its console with the timing of Linux. | REQ-3 | — |
| INT-6 | modify | `src/server/sessions/hook-settings.ts`, `src/server/sessions/hook-forwarder.mjs` | On Windows, `hookCommand` gives a command that Claude Code on Windows runs, with or without Git for Windows. The developer checks which shell Claude Code uses for hooks. | REQ-3 | — |
| INT-7 | create | backend, folders area | Windows folder form: upper-case drive letter, backslashes, letter case as on disk, no trailing backslash. A folder that no longer exists keeps its letter case. Linux and macOS paths pass unchanged. | REQ-8, REQ-9 | — |
| INT-8 | modify | `src/server/history/session-history.ts`, `src/server/external/external-session-scanner.ts` | The folder of each past and external session goes through the Windows folder form. | REQ-4, REQ-9 | INT-7 |
| INT-9 | modify | `src/server/folders/folder-route.ts`, `src/server/sessions/start-session-route.ts`, `src/server/folders/project-favorite-route.ts`, `src/server/folders/project-remove-route.ts` | On Windows, an absolute path starts with a drive letter, and every path goes through the Windows folder form. FolderRoute gives `parent: null` for a drive root. | REQ-3, REQ-8, REQ-9 | INT-7 |
| INT-10 | modify | `src/web/folders/FolderChooser.tsx` | The ".." entry is left out when the listed folder has no parent, in place of the test on `/`. On Linux the result stays the same. | REQ-8 | — |
| INT-11 | modify | `src/server/git/repository-lookup.ts`, `src/server/git/repository-detection.ts` | On Windows, the repository roots that git gives (`C:/x`) go through the Windows folder form, so the page matches them with the session folder. | REQ-7 | INT-7 |

REQ-2 has no INT of its own. The server keeps its bind on `127.0.0.1` and LocalAccessGuard on Windows. The batch tests verify it.

## Human acceptance

### Scenario: A Claude Code session of Windows Terminal shows in the browser client

- REQ → REQ-1, REQ-4, REQ-5, REQ-11
- Given → the backend runs on Windows with `npm start`, and Claude Code runs in a Windows Terminal tab in `C:\work\demo`
- When → the user opens `http://localhost:4001` in Edge
- Then → the list shows an external session of `demo` with its state, its live conversation, its context and its cost
- And → after the user closes the Windows Terminal tab, the entry moves to the ended group

### Scenario: The user starts, uses and resumes a hosted session on Windows

- REQ → REQ-3, REQ-6, REQ-7, REQ-8
- Given → the browser client of the Windows backend is open, and `C:\work\demo` is a git repository
- When → the user picks `C:\work\demo` in "New Claude Code Session" and clicks "Start Session"
- Then → Claude Code runs in the terminal, answers a prompt, and "Git Explorer" shows the changes of the folder
- And → after "Terminate", the user resumes the session from "Resume" and sees its conversation again

### Scenario: Projects, names, favorites and settings work on Windows

- REQ → REQ-9, REQ-10, REQ-12
- Given → past sessions exist in `C:\Work\Demo` and in `c:\work\demo\`
- When → the user opens "Projects", marks the project as favorite and reloads the page
- Then → one row shows for the folder, with its star
- And → "Settings" opens with every section, "Check for Updates" gives a result, and "Plan Usage" shows the limits of the Windows login

### Scenario: Another machine cannot reach the backend

- REQ → REQ-2
- Given → the backend runs on Windows
- When → a user on another machine of the same network opens `http://<Windows IP>:4001`
- Then → no page loads
