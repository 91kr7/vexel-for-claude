---
batch: menu-bar-dock
feature: Menu bar and Dock
closed_req: REQ-33, REQ-34, REQ-35, REQ-36, REQ-37, REQ-38, REQ-39, REQ-40, REQ-41
depends: desktop-launch
---

# Batch — Menu bar and Dock

The REQs are in `../requirements.md`. Commands need Node 22.23.5: run `source ~/.nvm/nvm.sh && nvm use 22` first. Tests that open the desktop window go in the Electron e2e group, which only the human starts.

## What this batch builds

- **Menu bar icons** → the normal and the attention icon of the app for the macOS menu bar. They are template images, so macOS draws them dark on a light menu bar and light on a dark one.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | desktop, icons area | Menu bar icons drawn from the AppIcon as macOS template images, normal and attention, at 1x and 2x. The attention icon has a badge that stays visible in one colour. | REQ-35, REQ-38 | — |
| INT-2 | modify | `src/desktop/tray-icon.ts` | On macOS, the icon file is the menu bar icon of INT-1 for the same count. The tooltip, the menu and its actions do not change. Linux keeps its PNG files. | REQ-33, REQ-34, REQ-35, REQ-36, REQ-37, REQ-38 | INT-1 |
| INT-3 | modify | `src/desktop/main.ts` | On macOS, a click on the Dock icon does what "Open Window" does. | REQ-39 | — |
| INT-4 | modify | `src/desktop/main.ts` | On macOS, the application menu has "Quit Vexel for Claude" (⌘Q) through the quit flow, a Window menu whose Close (⌘W) closes to the menu bar, and the Edit menu. No zoom items. | REQ-40, REQ-41 | — |

## Human acceptance

### Scenario: The menu bar icon signals a session that needs input

- REQ → REQ-33, REQ-35, REQ-36, REQ-37
- Given → the desktop app runs on the Mac, and one hosted session asks for a permission
- When → the user clicks the app's icon in the menu bar
- Then → the icon has the attention look, and the menu shows the session entry, then "Open Window" and "Quit"
- And → a click on the session entry brings the window to the front with that session open

### Scenario: The icon is readable on both menu bars

- REQ → REQ-38
- Given → the desktop app runs, and one session needs input
- When → the user switches macOS between the light and the dark appearance
- Then → the icon is readable on both menu bars, and the attention look is easy to tell from the normal one

### Scenario: Cmd+W, the Dock and the menu bar reopen

- REQ → REQ-34, REQ-39, REQ-40
- Given → the desktop app runs with a working session
- When → the user presses Cmd+W, then clicks the app's icon in the Dock
- Then → the window hides and comes back with the session still working
- And → "Open Window" in the menu bar icon also brings it back

### Scenario: Cmd+Q asks before quitting

- REQ → REQ-34, REQ-41
- Given → the desktop app started the backend, and a session is working
- When → the user presses Cmd+Q
- Then → the app asks "Quit Vexel for Claude?", and after the confirmation the app, the menu bar icon and the backend stop
