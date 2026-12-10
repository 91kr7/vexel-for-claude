---
batch: windows-window
feature: Window on Windows
closed_req: REQ-25, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30, REQ-31, REQ-32, REQ-33, REQ-34
depends: desktop-launch
---

# Batch — Window on Windows

The Windows first-start look applies only when the backend runs natively on Windows (human decision, 2026-12-08). A Windows browser that opens the Linux app under WSL keeps the three-dots look at first start. A look the user saved always wins. "Three-dots look" is the current look, `vexel` in LookStore.

## What this batch builds

- **Backend platform signal** → tells the page, before its first paint, whether the backend runs natively on Windows. It is named "backend platform" because the client already uses "host" for hosted sessions.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | backend, app area | Backend platform signal: a script that the page loads before its first paint, and that tells whether the backend runs natively on Windows. LocalAccessGuard covers it. | REQ-25, REQ-29 | — |
| INT-2 | modify | `src/web/index.html` | Loads the signal before the inline script. With no valid saved look, the first look is `windows11` when the backend runs on Windows, else `vexel` as today. | REQ-25, REQ-29 | INT-1 |
| INT-3 | modify | `src/web/theme/look-store.ts` | The start look follows the rule of INT-2, so the store and the page agree. A saved look still wins, so a switch from the settings stays after a reload. | REQ-25, REQ-28, REQ-29 | INT-1 |
| INT-4 | modify | `src/desktop/main.ts` | On Windows, the frameless window keeps the behaviour of a system frame: no native title bar, resize from every edge and corner, Snap with Win+arrow keys and with a drag to a screen edge. | REQ-26, REQ-27, REQ-30, REQ-32, REQ-33, REQ-34 | — |
| INT-5 | modify | `src/web/TopBar.tsx` | On Windows, a double click on the drag area maximizes or restores the window once, also when Windows acts on the drag area itself. | REQ-31 | — |

The window buttons of the Windows 11 look (WindowButtons) and the "Window Look" choice of the settings (LookSection) are shared code. They need no change.

Tests that open the desktop window go in the Electron e2e group only. Only the human starts that group (knowledge base `electron-e2e-separate`).

## Human acceptance

### Scenario: The first start on Windows shows the Windows 11 look

- REQ → REQ-25, REQ-26, REQ-30
- Given → the app never ran in this Windows user account
- When → the user opens "Vexel for Claude"
- Then → the window shows the Windows 11 look, with its minimize, maximize and close buttons at the right end of the top bar, and no Windows title bar

### Scenario: The user switches to the three-dots look

- REQ → REQ-28
- Given → the window shows the Windows 11 look
- When → the user chooses "macOS" in "Settings", "Appearance", "Window Look"
- Then → the window shows the three dots at the left end of the top bar, also after a restart of the app

### Scenario: The window moves, resizes and snaps like a Windows app

- REQ → REQ-27, REQ-31, REQ-32, REQ-33, REQ-34
- Given → the window is open and not maximized
- When → the user drags the top bar to the left screen edge
- Then → Windows snaps the window to the left half
- And → Win+Up, a double click on the top bar, the window buttons and a drag of any edge or corner act as for other Windows apps

### Scenario: Linux keeps its first-start look

- REQ → REQ-29
- Given → a new browser profile on Ubuntu, and the backend runs on Ubuntu
- When → the user opens the client
- Then → the client shows the three-dots look
