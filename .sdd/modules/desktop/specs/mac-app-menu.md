---
module: desktop
component: MacAppMenu
type: UI component
---

# MacAppMenu

**Purpose** → the application menu of the desktop app on macOS, in the menu bar at the top of the screen.

## Contract

Shows, in this order:
- "Vexel for Claude" → "About Vexel for Claude", Services, "Hide Vexel for Claude" (⌘H), "Hide Others" (⌥⌘H), "Show All", then "Quit Vexel for Claude" (⌘Q). Separators split the groups.
- "Edit" → Undo, Redo, Cut, Copy, Paste, Paste and Match Style, Delete, Select All and Speech, with their usual keys. macOS may add its own items, such as Emoji & Symbols.
- "View" → "Reload" (⌘R), "Force Reload" (⇧⌘R) and "Toggle Developer Tools" (⌥⌘I), as the Linux menu keeps them.
- "Window" → "Minimize" (⌘M) and "Close" (⌘W).

Actions:
- "Quit Vexel for Claude" or ⌘Q → runs the `quit` action that DesktopApp gives, and nothing else.
- "Close" or ⌘W → closes the focused window. DesktopApp turns the close into a hide, so the window goes to the menu bar.
- "Minimize" or ⌘M → minimizes the focused window.

Exports:
- `macAppMenuTemplate({ quit })` → the menu items above, each with its label, key and action.

## Rules and invariants

- No zoom item (actual size, zoom in, zoom out) and no full screen item, in any menu.
- The labels are in English and use the name "Vexel for Claude", also when Electron runs under another name.

## Requirements served

- `plan-macos_support/REQ-40`, `plan-macos_support/REQ-41`
