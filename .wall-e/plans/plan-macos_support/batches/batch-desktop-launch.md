---
batch: desktop-launch
feature: Install and launch of the desktop app
closed_req: REQ-16, REQ-17, REQ-18, REQ-19, REQ-20, REQ-21, REQ-22, REQ-23, REQ-24
depends: processes-on-mac
---

# Batch — Install and launch of the desktop app

The REQs are in `../requirements.md`. Commands need Node 22.23.5: run `source ~/.nvm/nvm.sh && nvm use 22` first. Tests that open the desktop window go in the Electron e2e group, which only the human starts.

## What this batch builds

- **Mac app bundle** → the "Vexel for Claude" app that the install puts in the user's Applications folder. It runs the desktop app of the repository.
- **Login shell environment** → reads the `PATH` and the environment of the user's login shell, for the backend that the desktop app starts on macOS.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | desktop, install area | Mac app bundle "Vexel for Claude": its name, its own bundle id, an icon made from the AppIcon. It runs the repository's desktop build with the absolute Node path, and is signed ad hoc. | REQ-16, REQ-17, REQ-18 | — |
| INT-2 | modify | `src/desktop/install-menu-entry.ts`, `src/desktop/menu-entry.ts` | On macOS, `npm run desktop:install` writes the bundle of INT-1 into `~/Applications`, or into `AI_CLIENT_APPLICATIONS_DIR` when set. It replaces an older bundle and prints its path. Linux keeps the Desktop Entry. | REQ-16, REQ-17 | INT-1 |
| INT-3 | create | desktop area | Login shell environment: runs the user's `$SHELL` as a login and interactive shell and reads its environment, within a time limit. On failure or timeout the app keeps its own environment. | REQ-23, REQ-24 | — |
| INT-4 | modify | `src/desktop/backend-launcher.ts` | `launchBackend` takes the environment of the started server as an option. The default is the current environment, so Linux does not change. | REQ-23 | — |
| INT-5 | modify | `src/desktop/main.ts` | On macOS, the app starts the backend with the environment of INT-3. Start, reuse, single instance and the error page stay as they are. Linux does not read the login shell. | REQ-19, REQ-20, REQ-21, REQ-22, REQ-23, REQ-24 | INT-3, INT-4 |

## Tests to adapt on macOS

For the tester. The rule for Linux-only tests is in `../requirements.md`, under REQ-67.

- **Unit file.** `src/desktop/backend-launcher.test.ts` fails on macOS with `spawnSync ss ENOENT`. Its helpers (lines 82 and 373) find the process that listens on a port with `ss`. The launcher runs on macOS, so its tests pass there too. The helpers need a way that works on both systems, for example `lsof` on macOS.

## Human acceptance

### Scenario: The user installs the app and opens it from Spotlight

- REQ → REQ-16, REQ-17, REQ-18, REQ-19, REQ-24
- Given → the repository is built on the Mac, and no backend runs
- When → the user runs `npm run desktop:install`, then opens "Vexel for Claude" from Spotlight
- Then → the window shows the session list within about 5 seconds, and the Dock shows the app's icon and name
- And → the app shows in `~/Applications` with its icon

### Scenario: A session started from the Dock finds the user's tools

- REQ → REQ-23
- Given → Claude Code comes from the `PATH` of the user's shell, for example through nvm, and the app was launched from the Dock
- When → the user starts a new session in a git project
- Then → the terminal shows Claude Code, and the git explorer of the session works

### Scenario: The app reuses a running backend and keeps one window

- REQ → REQ-20, REQ-21
- Given → a backend already runs with `npm start`, and the app runs
- When → the user opens "Vexel for Claude" again from Spotlight
- Then → the existing window comes to the front with the sessions of that backend, and no second app opens

### Scenario: The backend cannot start

- REQ → REQ-22
- Given → another program that is not the backend listens on port 4001
- When → the user opens "Vexel for Claude"
- Then → the window shows "The backend could not start." with the output lines
