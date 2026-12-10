---
slug: windows_native
status: validated
---

# Batches — Native Windows app that also drives WSL sessions

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [sessions-on-windows](batches/batch-sessions-on-windows.md) | Sessions on Windows | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12 | — | certified | A Claude Code session of Windows Terminal shows in the browser client |
| [processes-on-windows](batches/batch-processes-on-windows.md) | Processes on Windows | REQ-13, REQ-14, REQ-15, REQ-16 | sessions-on-windows | certified | The Processes section lists the app's processes on Windows |
| [desktop-launch](batches/batch-desktop-launch.md) | Install and launch of the desktop app on Windows | REQ-17, REQ-18, REQ-19, REQ-20, REQ-21, REQ-22, REQ-23, REQ-24 | processes-on-windows | certified | The user installs the app and opens it from the Start menu |
| [windows-window](batches/batch-windows-window.md) | Window on Windows | REQ-25, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30, REQ-31, REQ-32, REQ-33, REQ-34 | desktop-launch | certified | The first start on Windows shows the Windows 11 look |
| [windows-tray](batches/batch-windows-tray.md) | Tray on Windows | REQ-35, REQ-36, REQ-37, REQ-38, REQ-39, REQ-40 | desktop-launch, windows-window | certified | The tray icon signals a session that needs input |
| [windows-notifications](batches/batch-windows-notifications.md) | Notifications and sound on Windows | REQ-41, REQ-42, REQ-43, REQ-44, REQ-45, REQ-46, REQ-47 | desktop-launch, windows-tray | certified | A session that needs input shows in the Windows notification centre |
| [windows-keys](batches/batch-windows-keys.md) | Keys and terminal on Windows | REQ-48, REQ-49, REQ-50, REQ-51, REQ-52, REQ-53, REQ-54, REQ-55, REQ-56, REQ-57 | windows-window | certified | AltGr types the characters of the Italian layout |
| [wsl-external-sessions](batches/batch-wsl-external-sessions.md) | External WSL sessions | REQ-58, REQ-59, REQ-60, REQ-61, REQ-62, REQ-63, REQ-64, REQ-65, REQ-66 | sessions-on-windows, windows-notifications | certified | A Claude Code session of a WSL terminal shows in the Windows app |
| [wsl-hosted-sessions](batches/batch-wsl-hosted-sessions.md) | Sessions in a distribution | REQ-67, REQ-68, REQ-69, REQ-70, REQ-71, REQ-72, REQ-73, REQ-74, REQ-75, REQ-76, REQ-77, REQ-78 | wsl-external-sessions, windows-keys | certified | The user starts a session inside Ubuntu |
| [wsl-project-features](batches/batch-wsl-project-features.md) | Features on WSL projects | REQ-79, REQ-80, REQ-81, REQ-82, REQ-83, REQ-84, REQ-85, REQ-86, REQ-87, REQ-88, REQ-89, REQ-90, REQ-91, REQ-92 | sessions-on-windows, processes-on-windows, desktop-launch, windows-window, windows-tray, windows-notifications, windows-keys, wsl-external-sessions, wsl-hosted-sessions | certified | The git explorer of an Ubuntu project shows the git of Ubuntu |

Execution order: the batches run in the table order.

- processes-on-windows needs the data folder of sessions-on-windows for its marker files.
- desktop-launch needs the Server shutdown route and the start mark of processes-on-windows.
- windows-window, windows-tray and windows-notifications all change `src/desktop/main.ts`, so they run one after the other. They need the installed app of desktop-launch.
- windows-keys needs the Backend platform signal of windows-window.
- wsl-external-sessions needs the Windows Claude Code folder of sessions-on-windows, and the notifications of windows-notifications for REQ-65.
- wsl-hosted-sessions needs the Distribution access of wsl-external-sessions. It changes `src/web/sessions/SessionView.tsx` after windows-keys.
- wsl-project-features is the last batch. It closes REQ-84 to REQ-92.

## Assumptions and decisions

The human validated the coverage and every decision below on 2026-12-08, the Windows-only Server shutdown route included.

The decisions validated with the requirements (key lists, install, tray clicks, dropped paths, login for the usage limits, stopped distributions) are in `requirements.md`, "Assumptions". Each batch file repeats the ones it needs, so it is enough on its own.

- **Windows behind a platform check.** Every change for Windows sits behind a check: `process.platform` in the server and the desktop app, the Backend platform signal (`batch-windows-window/INT-1`) in the page. Linux, the Linux app under WSL and macOS keep their current code path (knowledge base `wsl-keeps-ubuntu-working`).
- **Platform of the page rules.** The first-start look and the Windows key checks follow the backend, not the browser (human decision, 2026-12-08). This changes the PagePlatform rule "the backend never decides the platform of the keys", for the Windows rules only. The Mac rules still follow the browser. The developer updates the spec.
- **No network from WSL to Windows.** The backend stays on `127.0.0.1`. It reads the files of a running distribution through `\\wsl.localhost` and runs commands there with `wsl.exe`. The hook events of hosted WSL sessions come back through a `wsl.exe` process of the backend. So REQ-2 and REQ-86 hold with the default NAT mode and no firewall change.
- **Markers on Windows.** Windows gives no reliable way to read the environment or the current folder of another process. The app servers write their markers and folders in files of the client data folder (`batch-processes-on-windows/INT-2`). This changes the ProcessReader rule "it never runs a Windows tool", on Windows only. The developer updates the spec.
- **Stop on Windows.** On Windows, Node ends a process at once on `SIGTERM`, with no cleanup. An app server therefore stops through the Server shutdown route, both from Terminate and from the quit of the desktop app.
- **Windows folders.** Every Windows folder goes through one form (`batch-sessions-on-windows/INT-7`), so the stores and the page keep comparing folders as plain text. Linux and macOS paths do not change.
- **Folder of a distribution.** It travels as its environment plus its Linux path (`batch-wsl-hosted-sessions`).
- **Hooks on Windows.** The developer checks which shell Claude Code on Windows uses to run hook commands, with and without Git for Windows (`batch-sessions-on-windows/INT-6`).
- **Notifications on Windows.** Windows shows the notifications of the app only with the AppUserModelID of its Start menu shortcut. A run with `npm run desktop`, without the install, may show none.
- **Tests.** Tests that open the desktop window go in the Electron e2e group only, and only the human starts it (knowledge base `electron-e2e-separate`). A test changed for Windows keeps what it checks on Linux, with the same meaning (knowledge base `macos-keeps-linux-tests`). A desktop REQ is also tested in the browser when the browser can show it.
- **Test machine.** The human's Windows 11 machine runs the Windows and WSL checks. The Ubuntu CI of the pull request checks Linux. The human checks macOS.

## Departures

None.

## Coverage check

Every INT serves at least one REQ, and no INT is enabling. Every REQ closes in one batch. REQ-86 is served in wsl-hosted-sessions and closes in wsl-project-features.

Some REQs close by verification, with no INT of their own, as in the macOS plan. The human accepted this on 2026-12-08. Their code is shared and runs on Windows once the batch is done. The batch tests verify them:

- REQ-2 → the bind on `127.0.0.1` and LocalAccessGuard stay as they are. Closes in sessions-on-windows.
- REQ-46, REQ-47 → the sound request and the remote notification are shared code. Close in windows-notifications.
- REQ-84, REQ-87 → close with the checks of the wsl-project-features tester.
- REQ-88, REQ-89, REQ-90 → served by the platform check of every INT. Close with the Linux run, the Ubuntu CI and the human's run on macOS.
- REQ-91, REQ-92 → close with the full unit suite on Windows and the Ubuntu CI.

| REQ | INT | Closes in |
|-----|-----|-----------|
| REQ-1 | batch-sessions-on-windows/INT-1, INT-2 | sessions-on-windows |
| REQ-2 | verified, no INT | sessions-on-windows |
| REQ-3 | batch-sessions-on-windows/INT-5, INT-6, INT-9 | sessions-on-windows |
| REQ-4 | batch-sessions-on-windows/INT-3, INT-4, INT-8 | sessions-on-windows |
| REQ-5 | batch-sessions-on-windows/INT-4 | sessions-on-windows |
| REQ-6 | batch-sessions-on-windows/INT-3, INT-4 | sessions-on-windows |
| REQ-7 | batch-sessions-on-windows/INT-11 | sessions-on-windows |
| REQ-8 | batch-sessions-on-windows/INT-7, INT-9, INT-10 | sessions-on-windows |
| REQ-9 | batch-sessions-on-windows/INT-2, INT-7, INT-8, INT-9 | sessions-on-windows |
| REQ-10 | batch-sessions-on-windows/INT-1 | sessions-on-windows |
| REQ-11, REQ-12 | batch-sessions-on-windows/INT-3 | sessions-on-windows |
| REQ-13 | batch-processes-on-windows/INT-1, INT-2, INT-3, INT-4 | processes-on-windows |
| REQ-14 | batch-processes-on-windows/INT-2, INT-3, INT-6 | processes-on-windows |
| REQ-15 | batch-processes-on-windows/INT-5, INT-6, INT-7 | processes-on-windows |
| REQ-16 | batch-processes-on-windows/INT-1, INT-3 | processes-on-windows |
| REQ-17 | batch-desktop-launch/INT-2 | desktop-launch |
| REQ-18 | batch-desktop-launch/INT-1, INT-2 | desktop-launch |
| REQ-19, REQ-20, REQ-22 | batch-desktop-launch/INT-4, INT-5 | desktop-launch |
| REQ-21, REQ-24 | batch-desktop-launch/INT-5 | desktop-launch |
| REQ-23 | batch-desktop-launch/INT-3, INT-5 | desktop-launch |
| REQ-25, REQ-29 | batch-windows-window/INT-1, INT-2, INT-3 | windows-window |
| REQ-26, REQ-27, REQ-30, REQ-32, REQ-33, REQ-34 | batch-windows-window/INT-4 | windows-window |
| REQ-28 | batch-windows-window/INT-3 | windows-window |
| REQ-31 | batch-windows-window/INT-5 | windows-window |
| REQ-35 | batch-windows-tray/INT-2, INT-3 | windows-tray |
| REQ-36 | batch-windows-tray/INT-3 | windows-tray |
| REQ-37, REQ-40 | batch-windows-tray/INT-1, INT-2 | windows-tray |
| REQ-38, REQ-39 | batch-windows-tray/INT-2 | windows-tray |
| REQ-41, REQ-45 | batch-windows-notifications/INT-1 | windows-notifications |
| REQ-42 | batch-windows-notifications/INT-1, INT-2 | windows-notifications |
| REQ-43 | batch-windows-notifications/INT-3 | windows-notifications |
| REQ-44 | batch-windows-notifications/INT-2 | windows-notifications |
| REQ-46, REQ-47 | verified, no INT | windows-notifications |
| REQ-48, REQ-57 | batch-windows-keys/INT-1 | windows-keys |
| REQ-49, REQ-51 | batch-windows-keys/INT-2 | windows-keys |
| REQ-50, REQ-54 | batch-windows-keys/INT-4 | windows-keys |
| REQ-52, REQ-53 | batch-windows-keys/INT-2, INT-3 | windows-keys |
| REQ-55 | batch-windows-keys/INT-5 | windows-keys |
| REQ-56 | batch-windows-keys/INT-6 | windows-keys |
| REQ-58 | batch-wsl-external-sessions/INT-2, INT-3, INT-4, INT-5, INT-6 | wsl-external-sessions |
| REQ-59 | batch-wsl-external-sessions/INT-1, INT-2, INT-3, INT-4 | wsl-external-sessions |
| REQ-60 | batch-wsl-external-sessions/INT-3, INT-4, INT-5 | wsl-external-sessions |
| REQ-61 | batch-wsl-external-sessions/INT-6 | wsl-external-sessions |
| REQ-62 | batch-wsl-external-sessions/INT-3, INT-4 | wsl-external-sessions |
| REQ-63 | batch-wsl-external-sessions/INT-4, INT-7, INT-8 | wsl-external-sessions |
| REQ-64, REQ-65 | batch-wsl-external-sessions/INT-4 | wsl-external-sessions |
| REQ-66 | batch-wsl-external-sessions/INT-1 | wsl-external-sessions |
| REQ-67 | batch-wsl-hosted-sessions/INT-2, INT-9 | wsl-hosted-sessions |
| REQ-68 | batch-wsl-hosted-sessions/INT-2, INT-7, INT-8, INT-9 | wsl-hosted-sessions |
| REQ-69 | batch-wsl-hosted-sessions/INT-3, INT-4, INT-5, INT-7, INT-13, INT-14 | wsl-hosted-sessions |
| REQ-70 | batch-wsl-hosted-sessions/INT-6 | wsl-hosted-sessions |
| REQ-71 | batch-wsl-hosted-sessions/INT-10, INT-11, INT-12 | wsl-hosted-sessions |
| REQ-72 | batch-wsl-hosted-sessions/INT-5 | wsl-hosted-sessions |
| REQ-73 | batch-wsl-hosted-sessions/INT-10, INT-13 | wsl-hosted-sessions |
| REQ-74 | batch-wsl-hosted-sessions/INT-8, INT-9, INT-11, INT-12 | wsl-hosted-sessions |
| REQ-75 | batch-wsl-hosted-sessions/INT-1, INT-7 | wsl-hosted-sessions |
| REQ-76 | batch-wsl-hosted-sessions/INT-1, INT-15, INT-16 | wsl-hosted-sessions |
| REQ-77 | batch-wsl-hosted-sessions/INT-9, INT-11, INT-12, INT-18 | wsl-hosted-sessions |
| REQ-78 | batch-wsl-hosted-sessions/INT-17, INT-18 | wsl-hosted-sessions |
| REQ-79 | batch-wsl-project-features/INT-1, INT-2, INT-3 | wsl-project-features |
| REQ-80 | batch-wsl-project-features/INT-4, INT-5 | wsl-project-features |
| REQ-81 | batch-wsl-project-features/INT-6 | wsl-project-features |
| REQ-82 | batch-wsl-project-features/INT-7 | wsl-project-features |
| REQ-83 | batch-wsl-project-features/INT-8 | wsl-project-features |
| REQ-84, REQ-87 | verified, no INT | wsl-project-features |
| REQ-85 | batch-wsl-project-features/INT-9 | wsl-project-features |
| REQ-86 | batch-wsl-hosted-sessions/INT-4 | wsl-project-features |
| REQ-88, REQ-89, REQ-90 | the platform check of every INT, no INT of their own | wsl-project-features |
| REQ-91, REQ-92 | the closing run of the wsl-project-features tester, no INT | wsl-project-features |
