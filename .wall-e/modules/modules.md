# Modules

| Module | Responsibility | Index |
|--------|----------------|-------|
| app | Server wiring, local-only access, page shell, theme, status bar colour, font and icons, plan usage view (limits of the plan) | `app/index.md` |
| sessions | Claude Code CLI sessions: start, stop, terminal mirror, attach, state tracking, attention events, session list, terminal view | `sessions/index.md` |
| folders | Browse and choose the project folder of a new session; list the project folders of the machine, mark favorite projects and remove projects from the list | `folders/index.md` |
| history | Past Claude Code sessions of the machine: read the history, detect external terminals, resume | `history/index.md` |
| external | Claude Code sessions running in other terminals: scan, list entries, read-only conversation, take over | `external/index.md` |
| desktop | Desktop app: Electron window, backend start or reuse, login shell environment on macOS, startup page, icons, application menu entry or macOS app bundle, system notifications, tray signal, needs-input sound, remote notification settings and remote notification to the phone | `desktop/index.md` |
| git | Read-only git explorer of a session: git runner, repository lookup and detection of the covered repositories, explorer button and panel, uncommitted changes and diffs, commit history as a graph | `git/index.md` |
| processes | The app's processes on the machine: read `/proc` (the system tools on macOS), kind and hanging rules, list route, "Processes" menu of the settings | `processes/index.md` |
| activity | Live activity of a session's turn: turn and subagent state rules, turn model, activity monitor, latest text, stall signal, short durations and elapsed time, turn tree, turn route and turn panel, subagent conversation and its routes | `activity/index.md` |
| remote | Remote access from another device: settings and their check, password hash, certificates, encrypted listener, its start and stop, login page, login check and gate, installation on Android, portrait request, access kind of the page, wake signal of the remote page, reload and "Cannot reach the PC." message of the installed app, "Remote access" menu of the settings | `remote/index.md` |
