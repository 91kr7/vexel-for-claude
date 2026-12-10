---
request_slug: windows_native
date: 2026-12-08
type: evolution
size: broad
reference: .sdd/analysis/macos_support.md
---

# Analysis — Native Windows app that also drives WSL sessions

## Request

> crea una versione nativa windows, che sia in grado di recuperare od operare (quindi integrarsi) anche le sessioni WSL. (Branch: feature/windows-native. Riferimenti: .sdd/analysis/macos_support.md e .sdd/analysis/wsl_support.md; oggi il README dichiara "Windows (native): Not supported" e package.json limita "os" a linux e darwin.)

## Reference

[macos_support.md](macos_support.md) → the app runs on Linux and on macOS Golden Gate, as browser client and desktop app, with the same features. It leaves native Windows out of scope (line 135). [wsl_support.md](wsl_support.md) runs the Linux app inside WSL through WSLg, adds the Windows 11 look, and also leaves a native Windows build out (line 129). [app_processes.md](app_processes.md) (line 104) and [desktop_app.md](desktop_app.md) (line 85) leave Windows out too.

Changes:
- The browser client and the desktop app also run natively on Windows 11, with the features they have on Linux.
- The Windows app also lists, reads, resumes and starts Claude Code sessions inside the WSL 2 distributions of the same machine.
- On native Windows the first-start look is the Windows 11 look.
- Linux, the Linux app under WSL and macOS keep every behaviour they have today.

## Summary

Make Vexel for Claude run natively on Windows 11 x64, as browser client and desktop app. The app manages the Claude Code sessions of Windows and of every WSL 2 distribution from one place, with the features it has on Linux.

## Requirements

### Functional

Parity
- Every feature of the client must work on native Windows as on Linux. This includes hosted and external sessions, resume, the git explorer, usage, usage limits, the settings, the Processes section, the update notice, remote notifications and the needs-input sound.
- The browser client must work on Windows, served by the backend running on Windows.
- The app must be fully usable when Claude Code is installed only inside WSL and not on Windows.

Launch and install
- The user must be able to install the desktop app by hand from the repository on Windows.
- The app must then appear in the Start menu and in Windows search, with its name and icon.
- On Windows, the desktop app must start the backend, reuse a running backend, keep a single instance and show an error when the backend cannot start ([desktop_app.md](desktop_app.md), lines 41-44).
- Hosted sessions on Windows must find Claude Code, git and the user's tools as a session started from the user's terminal does.
- The README must state that native Windows is supported, with the WSL integration, the install steps and the limits of this analysis.

Window
- On native Windows the first-start look must be the Windows 11 look, with its buttons at the right end ([wsl_support.md](wsl_support.md), lines 70-72).
- The user must be able to switch to the look with the three dots from the settings, as on the other platforms.
- On Linux, under WSL and on macOS the first-start look must stay as today.
- The window must have no native Windows title bar.
- Drag, double click and resize from the edges must work as on Linux.
- Win+arrow keys and dragging the window to a screen edge must snap the window as for other Windows apps.

Tray and notifications
- The tray icon must live in the Windows notification area and keep every tray feature of Linux ([macos_support.md](macos_support.md), line 52).
- The tray icon must stay readable on a light and on a dark taskbar.
- System notifications must appear in the Windows notification centre, with the events, text and click rules of Linux.
- A click on a notification must bring the window to the front and open that session.
- When Windows refuses or silences a notification, the app must keep working and log the failure as on Linux ([wsl_support.md](wsl_support.md), lines 44-46).

Keys on Windows
- Client shortcuts must use the same keys as on Linux, Ctrl included.
- No client shortcut may use Ctrl+Alt, because Windows reads Ctrl+Alt as AltGr.
- AltGr must type the characters of the keyboard layout in the terminal and in every text field. Examples on the Italian layout: @ # [ ] { }.
- No client shortcut may use a key that Windows keeps for itself, such as the Windows key combinations, Alt+Tab, Alt+F4, Ctrl+Esc or Ctrl+Shift+Esc.
- The shortcuts setting must reject those Windows keys on Windows, as it rejects the GNOME keys on Linux.
- In the terminal of a hosted session, Ctrl keys must reach Claude Code as on Linux, Ctrl+C included.
- Copy and paste must work in the terminal and in every text field as on Linux.

WSL distributions
- The app must find the WSL 2 distributions installed for the current Windows user.
- The live session list must cover the distributions that are running.
- The app must start a stopped distribution only when the user picks it, to resume or to start a session there.
- Every session entry, history entry and project folder must show its environment: Windows or the name of the distribution.

WSL sessions
- Claude Code sessions running in a WSL terminal must appear in the list as external sessions, with their live read-only conversation.
- WSL sessions must show the same states as on Linux: working, needs input, idle, ended.
- The client must write nothing to an external WSL session ([claude_sessions_client.md](claude_sessions_client.md), line 80).
- "Resume here" on a running external WSL session must show the running-elsewhere warning, as on Linux.
- The resume list must include the Claude Code history of each distribution, grouped by environment and project folder.
- A session resumed or started in a distribution must run inside that distribution, with its Claude Code, its login, its tools and its Linux paths.
- A session started in a distribution must stay resumable from a WSL terminal with the standard Claude Code commands, and the reverse.
- To start a new session, the user must choose the environment and then a folder of that environment, with its own paths.
- A `\\wsl.localhost\<distro>\...` folder chosen from Windows must open as a session inside that distribution.
- A file dropped on the terminal of a WSL session must insert the path as the distribution sees it.
- Names, favorite marks and recent projects must belong to one environment. They must not apply to the same path in another environment.

Features on WSL projects
- The git explorer of a WSL project must show what the git of that distribution shows.
- The Processes section must list the app's processes on Windows and the Claude sessions the app started inside each distribution, marked with their environment.
- Terminate on a hosted WSL session must have the same result as stopping it from the session list.
- Usage and cost of a WSL session must appear as for any other session.

Security
- The backend must stay reachable only from the local machine, meaning Windows and its WSL distributions, never from the LAN ([claude_sessions_client.md](claude_sessions_client.md), line 100).
- The WSL integration must work with the default WSL network configuration, with no change asked to the user.

Other platforms
- Ubuntu, the Linux app under WSL and macOS must keep every behaviour they have today, keys and default look included.
- No change made for Windows may replace a Linux or macOS behaviour with the Windows one.

### Non-functional

- On Windows, the window must show the session list within about 5 seconds of the launch, backend start included, as on Linux.
- A notification must appear within 5 seconds of the state change, for Windows and for WSL sessions.
- An external session in a running distribution must appear in the list within the same delay as an external session on Linux.
- Shortcuts must work on the Italian and on the US Windows keyboard layouts.
- The client must stay usable with at least 10 active sessions spread across Windows and distributions.

## Assumptions

- This is an evolution of [macos_support.md](macos_support.md). The human decided this.
- The WSL integration is complete: list, live read, resume, new sessions and every feature on WSL projects. The human decided this.
- On native Windows only, the first-start look is the Windows 11 look. The human decided this.
- Only Windows 11 on x64 is verified, with WSL 2.
- The app is installed by hand from the repository, as on Linux and macOS.
- The same folder seen from Windows (`C:\x`) and from WSL (`/mnt/c/x`) counts as two project folders, as Claude Code keeps two histories.
- Usage limits use the Windows login of Claude Code. Without one, they use the login of a distribution.
- The app changes the Claude Code settings of a distribution only as far as it changes them on Linux today.
- When the Windows app and the Linux app under WSL run together, each one shows the sessions hosted by the other as external.
- The Processes section shows only the current user's processes, as on Linux.

## Constraints

- Claude Code runs natively on Windows 10 1809+ and in WSL. Git for Windows is optional on Windows. In WSL, `claude` runs inside the distribution ([Claude Code setup](https://code.claude.com/docs/en/setup)).
- On Windows, Claude Code keeps its login in `%USERPROFILE%\.claude\.credentials.json`. Each distribution has its own login and history ([Claude Code authentication](https://code.claude.com/docs/en/authentication)).
- In the default NAT mode, a WSL program reaches Windows only through the host IP. Windows treats that connection as a LAN connection ([WSL networking](https://learn.microsoft.com/en-us/windows/wsl/networking)).
- Windows reads Ctrl+Alt as AltGr, so a Ctrl+Alt shortcut blocks characters on many layouts ([The Old New Thing](https://devblogs.microsoft.com/oldnewthing/20040329-00/?p=40003)).
- The app has no Windows code signature.

## Market trends

- Claude Desktop runs Code sessions inside a WSL 2 distribution. The user picks the distribution for each session and browses folders with Linux paths. A `\\wsl.localhost` folder reopens inside its distribution. WSL 1 is not supported ([Claude Code Desktop in WSL](https://code.claude.com/docs/en/desktop-wsl)).
- Its docs state that working on WSL files from Windows is slow and breaks file watching. Running the session inside the distribution avoids both.
- For this request: running each WSL session inside its distribution is the expected standard. Live tracking of sessions started in WSL terminals is what this app adds.

## Risks

- Windows SmartScreen can block or warn about the unsigned app at first launch.
- Windows 11 can hide a new tray icon in the overflow area. The user then reaches the sessions only from the taskbar.
- Focus assist or Do not disturb can hide the needs-input notifications.
- A wrong network setup for WSL can expose the backend to the LAN, and with it command execution on the machine.
- A missed WSL session can be marked as ended while its terminal still runs. "Resume here" then gives no warning, and two writers can corrupt the conversation ([claude_sessions_client.md](claude_sessions_client.md), line 123).
- Windows paths differ from Linux paths: backslashes, drive letters, no case sensitivity. Features that compare paths, such as recent projects and favorites, can break.
- The first action in a stopped distribution waits for it to start, which can take longer than the usual delays.
- A change made for Windows can break Linux, WSL or macOS, because most of the code is shared.

## Scope

In scope:
- The browser client and the desktop app on Windows 11 x64, installed by hand from the repository.
- Start menu entry, tray icon, Windows notifications, needs-input sound.
- The Windows 11 look as first-start look on native Windows.
- Windows key rules for shortcuts and in the terminal.
- WSL 2 sessions: list, live read, resume, new sessions, git explorer, Processes, usage.
- README update for native Windows.
- No regression on Ubuntu, WSL and macOS.

Out of scope:
- Windows 10, Windows on ARM64 and WSL 1.
- Code signing, an installer package, the Microsoft Store and distribution to other users.
- The Snap layouts menu on the window buttons.
- Real Mica and the user's Windows accent colour ([wsl_support.md](wsl_support.md), line 131).
- Sessions on other machines, in containers or over SSH.
- Starting the app at login.
- New features that do not exist on Linux.
