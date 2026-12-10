# Modules

| Module | Responsibility | Index |
|--------|----------------|-------|
| app | Server wiring, local-only access, page shell, theme, font and icons, plan usage view (limits of the plan) | `app/index.md` |
| sessions | Claude Code CLI sessions: start, stop, terminal mirror, attach, state tracking, attention events, session list, terminal view | `sessions/index.md` |
| folders | Browse and choose the project folder of a new session; list the project folders of the machine, mark favorite projects and remove projects from the list | `folders/index.md` |
| history | Past Claude Code sessions of the machine: read the history, detect external terminals, resume | `history/index.md` |
| external | Claude Code sessions running in other terminals: scan, list entries, read-only conversation, take over | `external/index.md` |
| desktop | Desktop app: Electron window, backend start or reuse, login shell environment on macOS or registry `PATH` on Windows, startup page, icons, application menu entry, macOS app bundle or Windows Start menu shortcut, system notifications, tray signal, needs-input sound, remote notification settings and remote notification to the phone | `desktop/index.md` |
| git | Read-only git explorer of a session: git runner, repository lookup and detection of the covered repositories, explorer button and panel, uncommitted changes and diffs, commit history as a graph | `git/index.md` |
| processes | The app's processes on the machine: read `/proc` (the system tools on macOS and Windows, with marker files on Windows), kind and hanging rules, list route, "Processes" menu of the settings | `processes/index.md` |
| wsl | WSL 2 distributions seen from the Windows backend: list with their state, home, Claude Code folder and process table through `\\wsl.localhost`, commands run with `wsl.exe`, path conversion, launch and hook relay of the hosted WSL sessions, environment list and dropped paths routes | `wsl/index.md` |
| activity | Live activity of a session's turn: turn and subagent state rules, turn model, activity monitor, latest text, stall signal, short durations and elapsed time, turn tree, turn route and turn panel, subagent conversation and its routes | `activity/index.md` |
