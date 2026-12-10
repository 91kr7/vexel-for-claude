---
batch: windows-tray
feature: Tray on Windows
closed_req: REQ-35, REQ-36, REQ-37, REQ-38, REQ-39, REQ-40
depends: desktop-launch, windows-window
---

# Batch — Tray on Windows

Every change sits behind a check of `process.platform` (`win32`). Linux and macOS keep their current code path. The quit stops the backend through `stopStartedBackend`, which works on Windows since the batch desktop-launch.

Tray click decision: a left click on the tray icon reopens the window, and a right click opens the tray menu, as for other Windows apps.

## What this batch builds

- **Windows tray icons** → the normal and the attention icon at the sizes of the notification area, readable on a light and on a dark taskbar.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | desktop, icons | Windows tray icons: normal and attention, at the sizes of the notification area. Each one stays readable on a light and on a dark taskbar. | REQ-37, REQ-40 | — |
| INT-2 | modify | `src/desktop/tray-icon.ts` | On Windows, gives the Windows tray icon files. The tooltip and the menu stay as on Linux. | REQ-35, REQ-37, REQ-38, REQ-39, REQ-40 | INT-1 |
| INT-3 | modify | `src/desktop/main.ts` | On Windows, a left click on the tray icon runs "Open Window", and a right click opens the tray menu. | REQ-35, REQ-36 | — |

Tests that open the desktop window go in the Electron e2e group only. Only the human starts that group (knowledge base `electron-e2e-separate`).

## Human acceptance

### Scenario: The tray icon signals a session that needs input

- REQ → REQ-35, REQ-37, REQ-38, REQ-39
- Given → the desktop app runs with its window closed, and a hosted session asks for a permission
- When → the user looks at the notification area of the taskbar
- Then → the tray icon shows its attention look, its tooltip says "Vexel for Claude · 1 session needs input", and its menu has an entry for that session

### Scenario: The tray icon reads well on both taskbars

- REQ → REQ-40
- Given → the desktop app runs, and one session needs input
- When → the user switches Windows between the light and the dark mode
- Then → the tray icon stays readable in both modes, in the normal and in the attention look

### Scenario: The tray icon reopens the window and quits

- REQ → REQ-36
- Given → the window is closed and a session is working
- When → the user left-clicks the tray icon
- Then → the window comes back with the sessions
- And → "Quit" in the right-click menu asks "Quit Vexel for Claude?" as on Linux
