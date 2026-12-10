---
batch: wsl-hosted-sessions
feature: Sessions in a distribution
closed_req: REQ-67, REQ-68, REQ-69, REQ-70, REQ-71, REQ-72, REQ-73, REQ-74, REQ-75, REQ-76, REQ-77, REQ-78
depends: wsl-external-sessions, windows-keys
---

# Batch — Sessions in a distribution

Everything in this batch runs only when the backend runs natively on Windows. Linux, the Linux app under WSL and macOS keep their current code path. The Distribution list and the Distribution access come from the batch wsl-external-sessions.

Decisions of the plan:

- **Folder of a distribution.** Between the backend and the page, a folder of a distribution travels as its environment (the distribution name) plus its Linux path. A Windows folder has the environment "Windows". The page shows Linux paths for a distribution.
- **Hooks in a distribution.** The hooks of a hosted WSL session use only the POSIX shell tools of the distribution, so the distribution needs no Node. Their events reach the backend with no connection from WSL to Windows (REQ-86).
- **Tools of a hosted WSL session.** Claude Code runs through the login shell of the distribution user, as in a WSL terminal, so it finds the user's tools and login.
- **Markers.** A hosted WSL session carries no marker that the Linux app under WSL reads as its own. So the Linux app shows it as an external session.
- **Stopped distribution** (human decision, 2026-12-08). The resume list shows the history of the running distributions. A stopped distribution shows as an empty group. Opening it starts the distribution and loads its history. The environment choice of a new session also starts a stopped distribution, when the user picks it.
- **Dropped file.** The path is the one that `wslpath` gives inside the distribution, with the Linux quoting of droppedPathsText.

## What this batch builds

- **WSL path conversion** → turns a Windows path into the path a distribution sees, and a `\\wsl.localhost` path into its distribution and Linux path.
- **Environment list route** → gives the page Windows and each distribution, with its state.
- **WSL hook settings** → the Claude Code settings file of a hosted WSL session, written inside its distribution.
- **WSL hook relay** → brings the hook events of the hosted WSL sessions to the backend.
- **Dropped path route** → gives the distribution form of dropped Windows paths, for one hosted WSL session.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | backend, WSL area | WSL path conversion: a Windows path to the path a distribution sees, as `wslpath` gives. A `\\wsl.localhost\<d>\...` or `\\wsl$\<d>\...` path to its distribution and Linux path. | REQ-75, REQ-76 | — |
| INT-2 | create | backend, WSL area | Environment list route: Windows, then each distribution with running or stopped and the default mark. A read starts no distribution. | REQ-67, REQ-68 | — |
| INT-3 | create | backend, WSL area | WSL hook settings: the hooks of HookSettings, written as a file inside the distribution. Their command needs only the POSIX shell tools of the distribution. | REQ-69 | — |
| INT-4 | create | backend, WSL area | WSL hook relay: brings the events of the WSL hooks to SessionStateTracker through a `wsl.exe` process of the backend. No program in WSL connects to Windows. | REQ-69, REQ-86 | INT-3 |
| INT-5 | modify | `src/server/sessions/session-registry.ts` | `start` takes an environment. In a distribution, it runs `wsl.exe` in that distribution and folder, with the user's login shell, the WSL hook settings and no Linux app marker. | REQ-69, REQ-72 | INT-3 |
| INT-6 | modify | `src/server/sessions/session-registry.ts` | `stop()` of a WSL session ends the Claude Code process inside the distribution: `SIGTERM`, then `SIGKILL` after the stop timeout, as on Linux. | REQ-70 | INT-5 |
| INT-7 | modify | `src/server/sessions/start-session-route.ts` | The request takes the environment. A `\\wsl.localhost` path becomes its distribution and Linux path. The folder check runs in that environment. | REQ-68, REQ-69, REQ-75 | INT-1, INT-5 |
| INT-8 | modify | `src/server/folders/folder-route.ts` | Takes the environment. In a distribution, it lists the folders by Linux path, from the home of its user. The first listing starts a stopped distribution. | REQ-68, REQ-74 | — |
| INT-9 | modify | `src/web/folders/FolderChooser.tsx` | On a Windows backend, the user chooses the environment first, with stopped distributions marked, then a folder of it. "Recent" rows show their environment. | REQ-67, REQ-68, REQ-74, REQ-77 | INT-2, INT-7, INT-8 |
| INT-10 | modify | `src/server/history/session-history.ts` | Lists the history of a running distribution from its Claude Code folder, each session with its environment. | REQ-71, REQ-73 | — |
| INT-11 | modify | `src/server/history/past-session-list-route.ts` | Groups by environment and folder. Gives the history of the running distributions, and each stopped one as an empty group. A request for one distribution starts it and gives its history. | REQ-71, REQ-74, REQ-77 | INT-10 |
| INT-12 | modify | `src/web/history/ResumeDialog.tsx` | Groups the rows by environment, then by folder. A stopped distribution shows as an empty group. Opening it starts the distribution and loads its rows. | REQ-71, REQ-74, REQ-77 | INT-11 |
| INT-13 | modify | `src/server/history/resume-session-route.ts`, `src/server/sessions/resume-ended-session-route.ts` | A WSL session resumes inside its distribution, in its Linux folder. | REQ-69, REQ-73 | INT-5, INT-10 |
| INT-14 | modify | `src/server/external/external-session-scanner.ts` | A session of a distribution that this app hosts is never an external entry: its Claude Code session id is in `hostedSessionIds()`. | REQ-69 | — |
| INT-15 | create | backend, WSL area | Dropped path route: for one hosted WSL session, gives the distribution form (INT-1) of the Windows paths of a drop. | REQ-76 | INT-1 |
| INT-16 | modify | `src/web/sessions/SessionView.tsx` | On a drop on a hosted WSL session, the paths go through the Dropped path route before the paste. Then they get the Linux quoting of droppedPathsText. | REQ-76 | INT-15 |
| INT-17 | modify | `src/server/folders/project-mark-store.ts`, `src/server/folders/project-favorite-route.ts`, `src/server/folders/project-remove-route.ts`, `src/server/main.ts` | A project mark belongs to one environment and one folder. Windows folders keep today's key, so a saved file stays valid. | REQ-78 | — |
| INT-18 | modify | `src/web/folders/project-list-store.ts`, `src/web/folders/ProjectList.tsx`, `src/web/folders/SessionNameDialog.tsx` | Each project row shows its environment and uses the marks of that environment. A start from the row runs in that environment. | REQ-77, REQ-78 | INT-7, INT-17 |

Session names and session favorites use the Claude Code session id, which is unique in every environment. They need no change.

## Human acceptance

### Scenario: The user starts a session inside Ubuntu

- REQ → REQ-67, REQ-68, REQ-69, REQ-70, REQ-72
- Given → the Windows app runs, Ubuntu has Claude Code with its own login, and Debian is stopped
- When → the user opens "New Claude Code Session", chooses "Ubuntu", picks `/home/me/demo` and clicks "Start Session"
- Then → Claude Code of Ubuntu runs in the terminal with the user's tools, its state follows its work, and "Terminate" ends it
- And → in an Ubuntu terminal, `claude --resume` lists that session and resumes it

### Scenario: The resume list shows the history of each environment

- REQ → REQ-71, REQ-73, REQ-74, REQ-77
- Given → Windows, Ubuntu and the stopped Debian each have past sessions, and one Ubuntu session started in a WSL terminal
- When → the user opens "Resume"
- Then → the rows show grouped by environment and folder, and Debian shows as an empty group
- And → after the user opens the Debian group, Debian starts and its rows show; resuming the Ubuntu row runs it inside Ubuntu

### Scenario: A `\\wsl.localhost` folder opens inside its distribution

- REQ → REQ-75
- Given → "New Claude Code Session" is open with the environment "Windows"
- When → the user types `\\wsl.localhost\Ubuntu\home\me\demo` and clicks "Start Session"
- Then → the session runs inside Ubuntu, in `/home/me/demo`, and its entry shows "Ubuntu"

### Scenario: A dropped file inserts the path that the distribution sees

- REQ → REQ-76
- Given → a hosted Ubuntu session is open in the desktop app
- When → the user drops `C:\Users\me\My Docs\plan.md` from File Explorer on the terminal
- Then → the input shows `'/mnt/c/Users/me/My Docs/plan.md' `

### Scenario: Marks of a project belong to its environment

- REQ → REQ-78
- Given → Ubuntu and Debian both have past sessions in `/home/me/demo`
- When → the user marks the Ubuntu project `/home/me/demo` as favorite in "Projects"
- Then → only the Ubuntu row has the star, and the Debian row with the same path has none
