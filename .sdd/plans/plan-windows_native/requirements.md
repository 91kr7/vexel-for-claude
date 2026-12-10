---
slug: windows_native
date: 2026-12-08
spec: .sdd/analysis/windows_native.md
status: validated
---

# Requirements — Native Windows app that also drives WSL sessions

Words used below, as in the spec:

- "Windows" → native Windows 11 on x64, not Linux under WSL.
- "The Windows app" → the backend, the browser client and the desktop app when they run natively on Windows.
- "Linux" → Ubuntu. "The Linux app under WSL" → today's Linux app inside a WSL distribution, shown through WSLg.
- "Distribution" → a WSL 2 distribution installed for the current Windows user.
- "Environment" → Windows, or one distribution.
- "WSL session" → a Claude Code session that runs inside a distribution.
- "Local machine" → Windows and its distributions. Any other machine on the network is not local.
- "Three-dots look" → the spec's "look with the three dots": today's default look, with the macOS-style buttons.
- "Windows key" → a key combination that Windows keeps for itself, in the list of "Assumptions".
- "As on Linux" → the behaviour of today's app on Ubuntu, with its requirements in the earlier plans.

## Feature: Sessions on Windows

| ID | Requirement |
|----|-------------|
| REQ-1 | On Windows, the backend starts on Windows and serves the browser client. |
| REQ-2 | On Windows, the backend refuses every request that comes from a machine that is not local, as on Linux. |
| REQ-3 | On Windows, the user starts a hosted session, uses its terminal and stops it, as on Linux. |
| REQ-4 | On Windows, a Claude Code session that runs in another Windows terminal shows in the list as an external session, with its project, state and live conversation, as on Linux. |
| REQ-5 | On Windows, an external session whose terminal closes becomes an ended external entry, as on Linux. |
| REQ-6 | On Windows, resume works as on Linux, including the running-elsewhere warning of "Resume here". |
| REQ-7 | On Windows, the git explorer of a session works as on Linux. |
| REQ-8 | On Windows, the choice of a project folder and the Projects view work as on Linux. |
| REQ-9 | On Windows, names, favorite marks and recent projects work as on Linux. |
| REQ-10 | On Windows, the settings and the update notice work as on Linux. |
| REQ-11 | On Windows, usage and cost of a session show as on Linux. |
| REQ-12 | On Windows, the usage limits view shows the plan limits of the Claude Code login of Windows. |

## Feature: Processes on Windows

| ID | Requirement |
|----|-------------|
| REQ-13 | On Windows, the Processes section lists the app's processes with the same kinds as on Linux. |
| REQ-14 | On Windows, the Processes section shows the same marks as on Linux. |
| REQ-15 | On Windows, Terminate in the Processes section follows the same rules as on Linux. |
| REQ-16 | On Windows, the Processes section shows only the processes of the current Windows user. |

## Feature: Install and launch of the desktop app on Windows

| ID | Requirement |
|----|-------------|
| REQ-17 | The user installs the desktop app by hand from the repository on Windows. |
| REQ-18 | The installed app shows in the Start menu and in Windows search, with its name and icon. |
| REQ-19 | On Windows, launching the desktop app starts the backend when no backend runs. |
| REQ-20 | On Windows, when a backend already runs, the desktop app uses it and does not start a second one. |
| REQ-21 | On Windows, launching the desktop app while it runs shows the existing window and opens no second app. |
| REQ-22 | On Windows, when the backend cannot start, the window shows a message that says so. |
| REQ-23 | A hosted session on Windows finds Claude Code, git and the user's tools as a session started from the user's terminal does, also when the app was launched from the Start menu. |
| REQ-24 | On Windows, the window shows the session list within about 5 seconds of the launch, backend start included. |

## Feature: Window on Windows

| ID | Requirement |
|----|-------------|
| REQ-25 | On Windows, at first start, the desktop app and the browser client show the Windows 11 look. |
| REQ-26 | On Windows, the desktop app in the Windows 11 look shows its window buttons at the right end of the top bar. |
| REQ-27 | On Windows, the window buttons close the window to the tray, minimize it, and maximize or restore it, as on Linux. |
| REQ-28 | On Windows, the user switches to the three-dots look from the settings, and back, as on the other platforms. |
| REQ-29 | On Linux, under WSL and on macOS, the first-start look stays as today. |
| REQ-30 | On Windows, the window has no native Windows title bar. |
| REQ-31 | On Windows, dragging an empty area of the top bar moves the window, and a double click on it maximizes or restores the window. |
| REQ-32 | On Windows, the user resizes the window from every edge and corner. |
| REQ-33 | On Windows, Win+arrow keys snap the window as for other Windows apps. |
| REQ-34 | On Windows, dragging the window to a screen edge snaps it as for other Windows apps. |

## Feature: Tray on Windows

| ID | Requirement |
|----|-------------|
| REQ-35 | On Windows, while the desktop app runs, its tray icon shows in the notification area, also when the window is closed. |
| REQ-36 | On Windows, the tray icon offers the reopen and the quit actions, with the confirmation and the effects of Linux. |
| REQ-37 | On Windows, the tray icon takes the attention look while at least one session needs input, and its normal look otherwise. |
| REQ-38 | On Windows, the tooltip of the tray icon says how many sessions need input, as on Linux. |
| REQ-39 | On Windows, the tray menu has one entry for each session that needs input, with the rules of Linux. |
| REQ-40 | On Windows, the tray icon is readable in both looks, normal and attention, on a light and on a dark taskbar. |

## Feature: Notifications and sound on Windows

| ID | Requirement |
|----|-------------|
| REQ-41 | On Windows, the system notifications appear in the Windows notification centre, for the same events and with the same text as on Linux. |
| REQ-42 | On Windows, the replacement, grouping and removal rules of the notifications are the same as on Linux. |
| REQ-43 | On Windows, a click on a notification brings the window to the front and opens that session, with the click rules of Linux. |
| REQ-44 | On Windows, when Windows refuses or silences a notification, the app keeps working and writes the failure to its log as on Linux. |
| REQ-45 | On Windows, the notification of a Windows session appears within 5 seconds of the state change. |
| REQ-46 | On Windows, the needs-input sound plays as on Linux. |
| REQ-47 | On Windows, the remote notifications work as on Linux. |

## Feature: Keys and terminal on Windows

| ID | Requirement |
|----|-------------|
| REQ-48 | On Windows, the client shortcuts use the same keys as on Linux, Ctrl included. |
| REQ-49 | On Windows, no client shortcut uses Ctrl+Alt. |
| REQ-50 | On Windows, AltGr types the characters of the keyboard layout in the terminal and in every text field. |
| REQ-51 | On Windows, no client shortcut uses a Windows key. |
| REQ-52 | On Windows, the shortcuts setting rejects a Windows key and names Windows as its owner, as it rejects the GNOME keys on Linux. |
| REQ-53 | On Windows, the shortcuts setting rejects a combination that uses Ctrl+Alt. |
| REQ-54 | On Windows, in the terminal of a hosted session, Ctrl keys reach Claude Code as on Linux, Ctrl+C included. |
| REQ-55 | On Windows, copy and paste work in the terminal and in every text field as on Linux. |
| REQ-56 | On Windows, a file dropped on the terminal of a Windows hosted session inserts its Windows path. |
| REQ-57 | On Windows, every client shortcut works on the Italian and on the US keyboard layouts. |

## Feature: External WSL sessions

| ID | Requirement |
|----|-------------|
| REQ-58 | In the Windows app, a Claude Code session that runs in a distribution outside the Windows app shows in the list as an external session, with its project, state and live conversation. |
| REQ-59 | The live session list covers every running distribution, and it starts no stopped distribution. |
| REQ-60 | An external WSL session shows the states working, needs input, idle and ended, as on Linux. |
| REQ-61 | The client writes nothing to an external WSL session. |
| REQ-62 | "Resume here" on a running external WSL session shows the running-elsewhere warning, as on Linux. |
| REQ-63 | In the Windows app, every session entry shows its environment. |
| REQ-64 | An external WSL session in a running distribution shows in the list within the same delay as an external session on Linux. |
| REQ-65 | On Windows, the notification of a WSL session appears within 5 seconds of the state change. |
| REQ-66 | On a Windows machine with no distribution, the Windows app works with the Windows sessions and shows no error. |

## Feature: Sessions in a distribution

| ID | Requirement |
|----|-------------|
| REQ-67 | The Windows app finds the distributions installed for the current Windows user, the stopped ones included. |
| REQ-68 | To start a new session, the user chooses the environment, then a folder of that environment, with its own paths. |
| REQ-69 | A session that the Windows app starts or resumes in a distribution runs inside that distribution, with its Claude Code, its login, its tools and its Linux paths. |
| REQ-70 | The user uses the terminal of a hosted WSL session and stops it, as for a hosted session on Linux. |
| REQ-71 | The resume list includes the Claude Code history of each distribution, grouped by environment and project folder. |
| REQ-72 | A session that the Windows app started in a distribution can be resumed from a WSL terminal with the standard Claude Code commands. |
| REQ-73 | A session started in a WSL terminal can be resumed in the Windows app. |
| REQ-74 | The Windows app starts a stopped distribution only when the user picks it, to resume or to start a session there. |
| REQ-75 | A `\\wsl.localhost\<distribution>\...` folder chosen from Windows opens as a session inside that distribution. |
| REQ-76 | A file dropped on the terminal of a hosted WSL session inserts the path as the distribution sees it. |
| REQ-77 | In the Windows app, every history entry and every project folder shows its environment. |
| REQ-78 | Names, favorite marks and recent projects belong to one environment, and do not apply to the same path in another environment. |

## Feature: Features on WSL projects

| ID | Requirement |
|----|-------------|
| REQ-79 | The git explorer of a WSL project shows what the git of that distribution shows. |
| REQ-80 | The Processes section lists, next to the app's processes on Windows, the Claude sessions that the app started inside each distribution, marked with their environment. |
| REQ-81 | Terminate on a hosted WSL session in the Processes section has the same result as stopping it from the session list. |
| REQ-82 | Usage and cost of a WSL session show as for any other session. |
| REQ-83 | When Windows has no Claude Code login, the usage limits view shows the plan limits of the login of a distribution. |
| REQ-84 | The Windows app is fully usable when Claude Code is installed only inside WSL and not on Windows. |

## Rules for the whole port

These REQs hold after every batch. They close in the last batch (see `batches.md`).

| ID | Requirement |
|----|-------------|
| REQ-85 | The README states that native Windows is supported, with the WSL integration, the install steps and the limits of the spec. |
| REQ-86 | The WSL integration works with the default WSL network settings, with no change asked to the user. |
| REQ-87 | The client stays usable with at least 10 active sessions spread across Windows and distributions. |
| REQ-88 | On Ubuntu, every behaviour of the app stays as today, keys and default look included. |
| REQ-89 | In the Linux app under WSL, every behaviour stays as today, keys and default look included. |
| REQ-90 | On macOS, every behaviour of the app stays as today, keys and default look included. |
| REQ-91 | The unit test suite passes on Windows. |
| REQ-92 | The unit test suite keeps passing on Linux. |

## Assumptions

All come from the spec, unless marked as a planner decision. The human validated REQ-1 to REQ-92 and every planner decision and proposal below on 2026-12-08.

- **Where the Windows rules apply (REQ-25, REQ-48 to REQ-53).** Planner decision. The Windows first-start look and the Windows key checks apply when the backend runs natively on Windows. A Windows browser that opens the Linux app under WSL keeps today's behaviour (REQ-89).
- **Windows keys (REQ-51, REQ-52).** Planner decision. Windows keeps: every combination with the Windows key; Alt+Tab, Alt+Shift+Tab, Alt+Esc, Alt+F4, Alt+Space; Ctrl+Esc, Ctrl+Shift+Esc; every Ctrl+Alt combination (REQ-49, REQ-53). On Windows this list replaces the GNOME list. The browser list and the Claude Code list stay as on Linux.
- **Key text (REQ-48).** On Windows the keys show with the text of Linux, for example Ctrl+Shift+F.
- **Same folder (REQ-9, REQ-78).** Planner decision. Two Windows paths that differ only in letter case or in the direction of the slashes are the same folder. Linux paths keep today's comparison.
- **Two views of one folder.** The same folder seen from Windows (`C:\x`) and from WSL (`/mnt/c/x`) counts as two project folders, as Claude Code keeps two histories.
- **Distributions listed (REQ-67).** Planner decision. The app lists WSL 2 distributions only. It leaves out the internal distributions of Docker Desktop (`docker-desktop`, `docker-desktop-data`), which have no user shell.
- **History of a stopped distribution (REQ-71, REQ-74).** Planner decision. The resume list shows the history of the running distributions. A stopped distribution shows as a group with no entries. When the user opens it, the app starts the distribution and loads its history.
- **Login for the usage limits (REQ-12, REQ-83).** The Windows login wins. Planner decision: without it, the app uses the login of the default distribution, then of the first other running distribution with a login, in name order. The app never starts a distribution for this.
- **Install (REQ-17, REQ-18).** Planner decision. The install creates a Start menu entry for the current user, with no admin rights, as the Linux install does in `~/.local/share/applications`. The app runs the code of the repository, so moving the repository needs a new install.
- **Tray clicks (REQ-36).** Planner decision. A left click on the tray icon reopens the window. A right click opens the tray menu, as for other Windows apps.
- **Dropped file (REQ-56, REQ-76).** Planner decision. On a Windows session the path is the Windows path, in double quotes when it has a space, as Windows Terminal does. On a WSL session the path is the one that `wslpath` gives inside that distribution.
- **Git for Windows (REQ-7).** Git for Windows is optional. Without it, the git explorer behaves as on Linux without git.
- **Start of a distribution.** The first action in a stopped distribution waits for it to start. Planner decision: the time limits of REQ-24, REQ-45, REQ-64 and REQ-65 do not count that start.
- **Both apps at once (REQ-58).** When the Windows app and the Linux app under WSL run together, each one shows the sessions hosted by the other as external.
- **Claude Code settings.** The app changes the Claude Code settings of a distribution only as far as it changes them on Linux today.
- **Unit suite (REQ-91, REQ-92).** Planner proposal, as in the macOS plan. A unit test that needs a facility that exists only on Linux (a real D-Bus session bus, the real `/proc`) runs only on Linux, behind a platform condition. The Linux CI keeps running it.
- **Electron tests.** Tests that open the desktop window run in the Electron e2e group only, and only the human starts it (knowledge base `electron-e2e-separate`).
- **Verified setup.** Only Windows 11 on x64 with WSL 2 is verified.

## Constraints on the whole plan

These are not REQs. They apply to every REQ above.

- No change made for Windows replaces a Linux or macOS behaviour. Linux and macOS keep their current code path (knowledge base `wsl-keeps-ubuntu-working`).
- A test changed for Windows keeps passing on Linux with the same meaning (knowledge base `macos-keeps-linux-tests`).
- Every requirement of the earlier plans stays true on Linux and on macOS.
- Every new text of the UI is in English.
- Out of scope: the "Out of scope" list of the spec (`.sdd/analysis/windows_native.md`, "Scope").
