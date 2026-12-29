---
batch: mac-window
feature: Window on macOS
closed_req: REQ-25, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30, REQ-31, REQ-32
depends: desktop-launch
---

# Batch — Window on macOS

The REQs are in `../requirements.md`. Commands need Node 22.23.5: run `source ~/.nvm/nvm.sh && nvm use 22` first. Tests that open the desktop window go in the Electron e2e group, which only the human starts.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/desktop/main.ts` | On macOS, the window has no native frame and no native window buttons, and it cannot go full screen. It keeps the resize from every edge and corner. Linux keeps its window options. | REQ-25, REQ-26, REQ-29, REQ-31, REQ-32 | — |
| INT-2 | modify | `src/desktop/window-actions.ts` | On macOS, close hides the window, minimize sends it to the Dock, maximize and restore toggle it, and the page gets the right maximized state. Fix each action that differs from Linux. | REQ-27, REQ-28, REQ-29, REQ-30 | — |
| INT-3 | modify | `src/desktop/main.ts` | On macOS, a double click on a drag area maximizes or restores the window, as on Linux, whatever the macOS setting for a double click on a title bar. | REQ-30 | INT-1 |

## Human acceptance

### Scenario: The window has the app's own dots and no macOS buttons

- REQ → REQ-25, REQ-26, REQ-29
- Given → the desktop app runs on the Mac in the current look
- When → the user clicks the green dot
- Then → the window fills the screen without full screen, and the top bar shows only the red, yellow and green dots of the app at its left end
- And → a second click on the green dot restores the window

### Scenario: Red and yellow dots, drag, double click and resize

- REQ → REQ-27, REQ-28, REQ-30, REQ-31
- Given → the desktop app runs on the Mac
- When → the user drags the top bar, double clicks it, resizes the window from a corner, clicks the yellow dot, reopens the window from the Dock, then clicks the red dot
- Then → the window moves, maximizes, resizes, goes to the Dock, and at the end hides while the menu bar icon stays

### Scenario: The Windows 11 look on the Mac

- REQ → REQ-32
- Given → the desktop app runs on the Mac
- When → the user chooses "Windows 11" in "Window Look" of the settings
- Then → the top bar shows the Windows-style buttons at its right end, and they close, minimize and maximize as on Linux
