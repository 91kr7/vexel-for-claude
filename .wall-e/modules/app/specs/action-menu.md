---
module: app
component: ActionMenu
type: UI component
---

# ActionMenu

**Purpose** → the menu that a button opens: near the button on the PC, a sheet from the bottom on a phone. Its look comes from `.sheet` and `.li` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Props of `ActionMenu`:
- `title` → the heading and the accessible name.
- `buttonRef` → the button that opens the menu.
- `onClose()` → the menu wants to close.
- `children` → `MenuItem`, `MenuRow` or plain content.

`MenuItem`:
- a button of the full width, at least 46 px high (52 px on a phone), with an optional `icon`. `danger` → rose text.
- press → `onClose()`, the focus goes to the button of the menu, then `onChoose()` runs, all in the same press. The menu never takes the focus from what `onChoose()` opens, with reduced motion too.
- `busy` → the Spinner in place of the icon, `aria-busy="true"`, disabled. `disabled` → disabled.

`MenuRow` → a `label` on the left and its content (a value or a control) on the right. It is no button.

Shows:
- a Dialog with the title, the close button and no footer.
- PC → 300 px wide, no dim. Its right edge is under the right edge of the button, 6 px below it. It stays 12 px inside the window, also after a resize, and scrolls when the window is too low.
- phone layout → the sheet of Dialog, at most 90 % high.

Keyboard:
- on open → the focus goes to the first enabled button.
- ArrowDown and ArrowUp → the next and the previous enabled button, and wrap. Home and End → the first and the last.
- Tab, Enter and Esc → as in Dialog.

Closes:
- Esc, the close button, a click outside, or a choice. The focus goes back to the button.

## Dependencies

- Dialog, ProgressIndicator (`Spinner`), PhoneLayout, WebEntry

## Requirements served

- `plan-unified_ui/REQ-18`, `plan-unified_ui/REQ-19`, `plan-unified_ui/REQ-48`, `plan-unified_ui/REQ-87`, `plan-unified_ui/REQ-88`, `plan-unified_ui/REQ-89`, `plan-unified_ui/REQ-93`
- `plan-unified_ui/REQ-98`
