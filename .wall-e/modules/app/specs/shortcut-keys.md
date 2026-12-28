---
module: app
component: useShortcutKeys
type: frontend hook
---

# useShortcutKeys

**Purpose** → the page-level key handler: it turns a key of the ShortcutMap into its command.

## Contract

- `useShortcutKeys(run)` → while the calling component is mounted, one `keydown` listener on the window, in the capture phase. `run(command)` is the latest function passed.
- a `keydown` whose `shortcutCommandOf` gives a command, with no dialog open:
  - `run(command)` is called once;
  - the browser default is cancelled (`preventDefault`), e.g. the Chromium Alt+1 tab switch and the Alt+E menu;
  - the event stops (`stopPropagation`): the focused element, the terminal included, never gets it.
- a dialog is open (an element with `aria-modal="true"` is on the page) → no command runs. The event is not cancelled and not stopped, so the dialog keeps its keys.
- no exception: while any dialog is open, every map key does nothing, Alt+S included.
- any other key → passes untouched: no command, no `preventDefault`, no stop. This holds for the editing keys of a text field.
- a map key acts also inside a text field.
- on macOS (PagePlatform), the editing keys ⌘C, ⌘V, ⌘X, ⌘Z and ⌘A pass untouched, inside a text field and outside it: no command, no `preventDefault`, no stop, also when a user key of a row is one of them.
- `isMacEditingKey(event) → boolean` → true on macOS for Cmd with no Ctrl, Alt or Shift, and a key that types `c`, `v`, `x`, `z` or `a` (either case) or sits on the physical key C, V, X, Z or A. False on every other system, so Linux and WSL keep their keys.
- unmount → the listener goes.

## Rules and invariants

- the command runs in the same event: no timer, no wait.
- the browser client and the desktop window behave the same.

## Dependencies

- ShortcutMap, PagePlatform

## Requirements served

- `plan-settings_dialog/REQ-24`, `plan-settings_dialog/REQ-25`
- `plan-keyboard_shortcuts/REQ-38`, `plan-keyboard_shortcuts/REQ-39`, `plan-keyboard_shortcuts/REQ-40`, `plan-keyboard_shortcuts/REQ-41`, `plan-keyboard_shortcuts/REQ-42`, `plan-keyboard_shortcuts/REQ-45`, `plan-keyboard_shortcuts/REQ-46`
- `plan-macos_support/REQ-61`, `plan-macos_support/REQ-62`, `plan-macos_support/REQ-65`, `plan-macos_support/REQ-66`
