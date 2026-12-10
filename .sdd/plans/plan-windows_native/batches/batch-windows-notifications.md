---
batch: windows-notifications
feature: Notifications and sound on Windows
closed_req: REQ-41, REQ-42, REQ-43, REQ-44, REQ-45, REQ-46, REQ-47
depends: desktop-launch, windows-tray
---

# Batch — Notifications and sound on Windows

Every change sits behind a check of `process.platform` (`win32`). Linux keeps D-Bus, and macOS keeps its Notification Center path. Windows shows the notifications of the app only with the AppUserModelID of the Start menu shortcut (batch desktop-launch). So the checks run on the installed app.

If Electron gives no signal when Windows silences a notification (Focus assist, notifications turned off), the log line of REQ-44 cannot appear. The developer then reports it, and it goes to the human.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/desktop/main.ts` | On Windows, SystemNotifications uses the NotificationCenterServer on Electron notifications, as on macOS. NotificationRules, the texts and the timing stay as they are. | REQ-41, REQ-42, REQ-45 | — |
| INT-2 | modify | `src/desktop/notification-center-server.ts` | On Windows, a needs-input notification stays until it is closed, and the other kinds use the Windows timeout. A notification that Windows refuses or drops reports a failure. | REQ-42, REQ-44 | — |
| INT-3 | modify | `src/desktop/main.ts` | On Windows, a click on a notification or on a session entry of the tray menu brings the window in front of the other apps, then opens the session. | REQ-43 | INT-1 |

REQ-46 and REQ-47 have no INT of their own. The sound request (SoundRule, useNeedsInputSound) and the remote notification (RemoteRule, NtfyPublisher) are shared code that runs on Windows unchanged. The batch tests verify them.

Tests that open the desktop window go in the Electron e2e group only. Only the human starts that group (knowledge base `electron-e2e-separate`).

## Human acceptance

### Scenario: A session that needs input shows in the Windows notification centre

- REQ → REQ-41, REQ-42, REQ-45, REQ-46
- Given → the desktop app runs with its window in the background, and the sound switch is on
- When → a hosted session asks for a permission
- Then → within 5 seconds the chime plays and a notification "<folder> · <label>" appears, and it stays in the notification centre until the session no longer needs input

### Scenario: A click on the notification opens the session

- REQ → REQ-43
- Given → a needs-input notification shows, and another app has the focus
- When → the user clicks the notification
- Then → the window comes in front of the other apps with that session open

### Scenario: Windows blocks the notifications

- REQ → REQ-44
- Given → the user turned off the notifications of "Vexel for Claude" in the Windows settings
- When → a hosted session needs input
- Then → no notification shows, and the tray icon, the snackbar and the session list still show the session

### Scenario: The phone gets the remote notification

- REQ → REQ-47
- Given → the remote notifications are on, with a valid topic URL
- When → a session needs input for more than 60 seconds
- Then → the phone gets the remote notification, as on Linux
