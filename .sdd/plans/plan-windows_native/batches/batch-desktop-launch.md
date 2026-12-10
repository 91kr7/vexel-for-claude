---
batch: desktop-launch
feature: Install and launch of the desktop app on Windows
closed_req: REQ-17, REQ-18, REQ-19, REQ-20, REQ-21, REQ-22, REQ-23, REQ-24
depends: processes-on-windows
---

# Batch — Install and launch of the desktop app on Windows

Every change sits behind a check of `process.platform` (`win32`). Linux and macOS keep their current code path. The Server shutdown route and the start mark of the Windows process reader come from the batch processes-on-windows.

Install decision: the install creates a Start menu entry for the current user, with no admin rights, as the Linux install does in `~/.local/share/applications`. The app runs the code of the repository, so moving the repository needs a new install. Windows shows the notifications of an app that is not packaged only when a Start menu shortcut carries its AppUserModelID, so the shortcut sets one.

## What this batch builds

- **Windows app icon** → the AppIcon as a multi-size `.ico` file, for the Start menu entry, the taskbar and the window.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | desktop, icons | Windows app icon: the AppIcon as a multi-size `.ico` file. | REQ-18 | — |
| INT-2 | modify | `src/desktop/menu-entry.ts`, `src/desktop/install-menu-entry.ts` | On Windows, `npm run desktop:install` writes the Start menu shortcut "Vexel for Claude" for the current user, with absolute Electron and Node paths, the icon and the app's AppUserModelID. | REQ-17, REQ-18 | INT-1 |
| INT-3 | modify | `src/desktop/login-shell-environment.ts` | On Windows, reads the user and system `PATH` from the registry, as a new terminal gets them, and puts them on top of the app environment. | REQ-23 | — |
| INT-4 | modify | `src/desktop/backend-launcher.ts` | On Windows, the server starts with no console window. The launcher marker uses the start mark of the Windows process reader. `stopStartedBackend` sends the shutdown request, then ends the process after `killTimeoutMs`. | REQ-19, REQ-20, REQ-22 | — |
| INT-5 | modify | `src/desktop/main.ts` | On Windows, sets the AppUserModelID of the shortcut and gives the started server the environment of INT-3. The single instance and the startup page keep their rules. | REQ-19, REQ-20, REQ-21, REQ-22, REQ-23, REQ-24 | INT-3, INT-4 |

Tests that open the desktop window go in the Electron e2e group only. Only the human starts that group (knowledge base `electron-e2e-separate`).

## Human acceptance

### Scenario: The user installs the app and opens it from the Start menu

- REQ → REQ-17, REQ-18, REQ-19, REQ-24
- Given → no backend runs, and the user ran `npm run desktop:install` in the repository
- When → the user types "Vexel" in Windows search and opens "Vexel for Claude"
- Then → the window shows the session list within about 5 seconds, and the Start menu, the search result and the taskbar show the app's name and icon

### Scenario: A second launch shows the running app

- REQ → REQ-20, REQ-21
- Given → `npm start` already runs a backend on port 4001, and the desktop app runs with its window closed
- When → the user opens "Vexel for Claude" from the Start menu again
- Then → the existing window comes back with the sessions of that backend, and no second app or backend starts

### Scenario: A hosted session finds the user's tools

- REQ → REQ-23
- Given → the user added a tool folder to the user `PATH`, and opened the app from the Start menu
- When → the user starts a session and asks Claude Code to run that tool and `git --version`
- Then → both commands run, as in a new Windows Terminal

### Scenario: The backend cannot start

- REQ → REQ-22
- Given → another program that is not the backend listens on port 4001
- When → the user opens "Vexel for Claude"
- Then → the window shows "The backend could not start." with the output lines
