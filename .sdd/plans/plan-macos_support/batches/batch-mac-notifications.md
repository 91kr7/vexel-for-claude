---
batch: mac-notifications
feature: Notifications and sound on macOS
closed_req: REQ-42, REQ-43, REQ-44, REQ-45, REQ-46, REQ-47, REQ-48
depends: desktop-launch
---

# Batch — Notifications and sound on macOS

The REQs are in `../requirements.md`. Commands need Node 22.23.5: run `source ~/.nvm/nvm.sh && nvm use 22` first. Tests that open the desktop window go in the Electron e2e group, which only the human starts.

## What this batch builds

- **Notification Center server** → the macOS side of SystemNotifications. It shows the app's notifications in Notification Center, where Linux uses D-Bus.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | desktop area | Notification Center server: a NotificationServer of SystemNotifications on Electron notifications. Notify shows one and closes the one it replaces, close removes it, click and close are reported. A failed show is a failed call. | REQ-42, REQ-43, REQ-44, REQ-45 | — |
| INT-2 | modify | `src/desktop/main.ts` | On macOS, SystemNotifications connects to the server of INT-1. A click on a notification brings the window in front of other apps, then opens the session. Linux keeps D-Bus. | REQ-42, REQ-44 | INT-1 |
| INT-3 | modify | `src/desktop/main.ts` | On macOS, check that notifications, the remote notification and the sound keep their timing with the window hidden. If macOS slows the app, keep it active without stopping the Mac from sleeping. | REQ-46, REQ-47, REQ-48 | INT-2 |

## Tests to adapt on macOS

For the tester. The rule for Linux-only tests is in `../requirements.md`, under REQ-67.

- **Unit file.** `src/desktop/system-notifications-dbus.test.ts` fails on macOS. A test that needs a real D-Bus session bus runs on Linux only. The other tests of the file pass on macOS.

## Human acceptance

The log line of the refused-notifications scenario is read in the terminal output of the app started from a shell. This is the exception that `plan-wsl_support/requirements.md` records under "Log line in the acceptance scenarios".

### Scenario: A session that needs input shows in Notification Center

- REQ → REQ-42, REQ-44, REQ-46
- Given → the desktop app runs on the Mac with its window closed to the menu bar
- When → a hosted session asks for a permission
- Then → within 5 seconds a "Vexel for Claude" notification names the session and the permission
- And → a click on it brings the window to the front with that session open

### Scenario: Replacement and grouping as on Linux

- REQ → REQ-43
- Given → two sessions run, and the window is closed to the menu bar
- When → both end their turn within 5 seconds
- Then → one notification names both sessions, and the needs-input notification of a session goes away when the user answers it

### Scenario: The needs-input sound and the phone notification

- REQ → REQ-47, REQ-48
- Given → the sound switch is on, and the remote notifications are on with a valid topic URL
- When → a session needs input for more than 60 seconds
- Then → the chime plays, and the phone gets the remote notification

### Scenario: The user turned off notifications for the app

- REQ → REQ-45
- Given → notifications of "Vexel for Claude" are off in the System Settings, and the app was started from a shell
- When → a session needs input
- Then → the menu bar icon takes the attention look, the snackbar shows, and the shell shows one line "System notification failed: <reason>"
