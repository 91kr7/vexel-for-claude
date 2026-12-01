---
slug: macos_support
status: validated
---

# Batches — The app on macOS Golden Gate

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [sessions-on-mac](batches/batch-sessions-on-mac.md) | Sessions on macOS | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9 | — | certified | A Claude Code session of the macOS Terminal shows in the browser client |
| [processes-on-mac](batches/batch-processes-on-mac.md) | Processes on macOS | REQ-10, REQ-11, REQ-12 | — | certified | The Processes section lists the app's processes on the Mac |
| [usage-keychain](batches/batch-usage-keychain.md) | Usage limits with the Keychain login | REQ-13, REQ-14, REQ-15 | — | certified | The usage limits show the plan of the Keychain login |
| [desktop-launch](batches/batch-desktop-launch.md) | Install and launch of the desktop app | REQ-16, REQ-17, REQ-18, REQ-19, REQ-20, REQ-21, REQ-22, REQ-23, REQ-24 | processes-on-mac | certified | The user installs the app and opens it from Spotlight |
| [mac-window](batches/batch-mac-window.md) | Window on macOS | REQ-25, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30, REQ-31, REQ-32 | desktop-launch | certified | The window has the app's own dots and no macOS buttons |
| [menu-bar-dock](batches/batch-menu-bar-dock.md) | Menu bar and Dock | REQ-33, REQ-34, REQ-35, REQ-36, REQ-37, REQ-38, REQ-39, REQ-40, REQ-41 | desktop-launch | certified | The menu bar icon signals a session that needs input |
| [mac-notifications](batches/batch-mac-notifications.md) | Notifications and sound on macOS | REQ-42, REQ-43, REQ-44, REQ-45, REQ-46, REQ-47, REQ-48 | desktop-launch | certified | A session that needs input shows in Notification Center |
| [mac-shortcuts](batches/batch-mac-shortcuts.md) | Mac keys for the client shortcuts | REQ-49, REQ-50, REQ-51, REQ-52, REQ-53, REQ-54, REQ-55, REQ-56, REQ-57, REQ-58 | — | certified | The Mac keys work and show on the Mac |
| [mac-terminal](batches/batch-mac-terminal.md) | Terminal and text fields on macOS | REQ-59, REQ-60, REQ-61, REQ-62, REQ-63, REQ-64, REQ-65, REQ-66, REQ-67, REQ-68 | sessions-on-mac, processes-on-mac, usage-keychain, desktop-launch, mac-window, menu-bar-dock, mac-notifications, mac-shortcuts | implemented | The user types in the terminal on the Mac |

Execution order: the batches run in the table order. desktop-launch comes after processes-on-mac, because both change `src/desktop/backend-launcher.ts`. mac-window, menu-bar-dock and mac-notifications need the app bundle of desktop-launch, and all three change `src/desktop/main.ts`, so they run one after the other. mac-terminal is the last batch: it uses the page platform of mac-shortcuts and the Edit menu of menu-bar-dock, and it closes REQ-65 to REQ-68.

## Assumptions and decisions

The key map, the key lists, the key text, the install folder, the dropped path form and the rule for Linux-only tests are in `requirements.md`, "Assumptions".

- **macOS behind a platform check.** Every change for macOS sits behind a check of the platform: `process.platform` in the server and the desktop app, the page platform (`batch-mac-shortcuts/INT-1`) in the page. Linux keeps its current code path as the default (knowledge base `wsl-keeps-ubuntu-working`).
- **System tools on macOS.** macOS has no `/proc`. The Mac process reader, the launcher marker and the Keychain read run system tools (`ps`, `lsof`, `security`) with `execFile` and no shell. This changes the ProcessReader rule "never runs a shell command" on macOS only. The developer updates the spec.
- **Start mark on macOS.** The start mark that names one process run comes from the start time that macOS gives for the pid. The Mac process reader and the launcher marker use the same form, so the hanging rule keeps working.
- **Environment of another process.** The Mac process reader reads the app markers from the environment of the user's own processes, as `ps` does. If macOS hides the environment of a process, that process has no markers. The developer reports it if this hides the app's processes.
- **Keychain item.** Claude Code keeps its login in the Keychain item with the service `Claude Code-credentials`, with the same JSON as `.credentials.json`. The developer checks it on the Mac. The file still wins when it exists, so the e2e fixtures keep working.
- **App bundle.** The bundle is a copy of the repository's Electron app with the name, bundle id and icon of Vexel for Claude. It is signed ad hoc, because Apple silicon runs no unsigned code. This is not an Apple signature (spec, "Constraints"). The bundle id lets Notification Center name the app.
- **Application menu on macOS.** The default Electron menu of macOS already has ⌘Q, ⌘W and the Edit keys. `batch-menu-bar-dock/INT-4` keeps them, with the quit flow and the close to the menu bar. It removes the zoom items, as on Linux.
- **Refused notifications.** The Notification Center server reports a failure when Electron gives one. If Electron 45 gives no signal when the user turned notifications off, the log line of REQ-45 cannot appear. The developer then reports it, and it goes to the human.
- **App Nap.** `batch-mac-notifications/INT-3` changes code only if a measured delay breaks the 5 seconds. It never keeps the Mac awake.
- **Tests.** Commands need Node 22.23.5 (`source ~/.nvm/nvm.sh && nvm use 22`). Tests that open the desktop window go in the Electron e2e group only, and only the human starts it (knowledge base `electron-e2e-separate`). A desktop REQ is also tested in the browser when the browser can show it.
- **WSL.** No WSL machine is available. REQ-66 is checked by the Linux CI and by the platform checks above. WSL runs the Linux code path.

## Departures

None. The macOS key lists replace the GNOME list on macOS only, as the spec asks.

## Coverage check

Every INT serves at least one REQ, and no INT is enabling. Every INT changes source code only. The test work of each batch is in its section "Tests to adapt on macOS", for the tester. Each REQ closes in one batch.

Gatekeeper decision (2026-12-01): a REQ whose code is shared and works on macOS closes by verification on macOS, with no INT. Six REQs close this way:

- REQ-1, REQ-2, REQ-7, REQ-8, REQ-9 → verified on macOS by the batch tests of sessions-on-mac, no INT. Evidence: the unit files `git-runner.test.ts` and `folder-route.test.ts` and the e2e specs of these features fail on macOS only because of the test setup. The causes are the `/proc` read of `playwright.config.ts`, the `/private/var` path of the temp folder, and the `500` that `batch-sessions-on-mac/INT-2` fixes. A single `POST /api/sessions` on a fresh server answers `201`.
- REQ-65, REQ-66 → served by the platform check that every INT of the plan carries ("macOS behind a platform check" above). They close in mac-terminal, with the closing run of its tester and the Ubuntu CI.
- REQ-67, REQ-68 → close with the closing run of the mac-terminal tester: full unit suite and full browser e2e suite on macOS, and the unit suite in the Ubuntu CI of the pull request.

| REQ | INT | Closes in |
|-----|-----|-----------|
| REQ-1, REQ-2, REQ-7, REQ-8, REQ-9 | verified on macOS by the batch tests, no INT | sessions-on-mac |
| REQ-3 | batch-sessions-on-mac/INT-2 | sessions-on-mac |
| REQ-4, REQ-5, REQ-6 | batch-sessions-on-mac/INT-1 | sessions-on-mac |
| REQ-10 | batch-processes-on-mac/INT-1, INT-2 | processes-on-mac |
| REQ-11 | batch-processes-on-mac/INT-1, INT-2, INT-3 | processes-on-mac |
| REQ-12 | batch-processes-on-mac/INT-2 | processes-on-mac |
| REQ-13 | batch-usage-keychain/INT-1 | usage-keychain |
| REQ-14 | batch-usage-keychain/INT-1, INT-2 | usage-keychain |
| REQ-15 | batch-usage-keychain/INT-2 | usage-keychain |
| REQ-16, REQ-17 | batch-desktop-launch/INT-1, INT-2 | desktop-launch |
| REQ-18 | batch-desktop-launch/INT-1 | desktop-launch |
| REQ-19, REQ-20, REQ-21, REQ-22 | batch-desktop-launch/INT-5 | desktop-launch |
| REQ-23 | batch-desktop-launch/INT-3, INT-4, INT-5 | desktop-launch |
| REQ-24 | batch-desktop-launch/INT-3, INT-5 | desktop-launch |
| REQ-25, REQ-26, REQ-31, REQ-32 | batch-mac-window/INT-1 | mac-window |
| REQ-27, REQ-28 | batch-mac-window/INT-2 | mac-window |
| REQ-29 | batch-mac-window/INT-1, INT-2 | mac-window |
| REQ-30 | batch-mac-window/INT-2, INT-3 | mac-window |
| REQ-33, REQ-34, REQ-36, REQ-37 | batch-menu-bar-dock/INT-2 | menu-bar-dock |
| REQ-35, REQ-38 | batch-menu-bar-dock/INT-1, INT-2 | menu-bar-dock |
| REQ-39 | batch-menu-bar-dock/INT-3 | menu-bar-dock |
| REQ-40, REQ-41 | batch-menu-bar-dock/INT-4 | menu-bar-dock |
| REQ-42, REQ-44 | batch-mac-notifications/INT-1, INT-2 | mac-notifications |
| REQ-43 | batch-mac-notifications/INT-1 | mac-notifications |
| REQ-45 | batch-mac-notifications/INT-1 | mac-notifications |
| REQ-46, REQ-47, REQ-48 | batch-mac-notifications/INT-3 | mac-notifications |
| REQ-49, REQ-50 | batch-mac-shortcuts/INT-2, INT-6 | mac-shortcuts |
| REQ-51, REQ-58 | batch-mac-shortcuts/INT-2 | mac-shortcuts |
| REQ-52, REQ-53 | batch-mac-shortcuts/INT-2, INT-4 | mac-shortcuts |
| REQ-54 | batch-mac-shortcuts/INT-1, INT-3 | mac-shortcuts |
| REQ-55 | batch-mac-shortcuts/INT-1, INT-2 | mac-shortcuts |
| REQ-56 | batch-mac-shortcuts/INT-4, INT-5 | mac-shortcuts |
| REQ-57 | batch-mac-shortcuts/INT-5 | mac-shortcuts |
| REQ-59, REQ-60 | batch-mac-terminal/INT-2 | mac-terminal |
| REQ-61, REQ-62 | batch-mac-terminal/INT-2, INT-3 | mac-terminal |
| REQ-63 | batch-mac-terminal/INT-4 | mac-terminal |
| REQ-64 | batch-mac-terminal/INT-1 | mac-terminal |
| REQ-65, REQ-66 | the platform check of every INT, no INT of their own | mac-terminal |
| REQ-67, REQ-68 | the closing run of the mac-terminal tester, no INT | mac-terminal |

The 14 unit test files that fail on macOS today go to the tester of the batch of the code they test: sessions-on-mac (9 files), processes-on-mac (3), desktop-launch (`backend-launcher.test.ts`), mac-notifications (`system-notifications-dbus.test.ts`). The e2e setup of `playwright.config.ts` goes to the tester of sessions-on-mac, and the tester of processes-on-mac aligns its launcher marker.
