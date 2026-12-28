---
module: remote
component: UnreachableMessage
type: UI component
---

# UnreachableMessage

**Purpose** → says in the installed app that the PC cannot be reached, and offers to try again.

## Contract

Shows:
- an `alertdialog` named "Cannot reach the PC.", with this text and the button "Try Again". It covers the whole page, open dialogs included. Its content stays in the safe areas.

Actions:
- "Try Again" → `reload()` of useSafeReload. During the check the button shows a spinner, has `aria-busy` and `aria-disabled`, and a second press does nothing.

## Rules and invariants

- while it shows, nothing under it takes a tap, a key or the focus. The page under it stays mounted, with its state and its typed text.
- Esc and the back gesture of Android do not close it. It goes when its owner removes it.
- it takes the focus when it shows, and gives it back when it goes.

## Dependencies

- useSafeReload
- ProgressIndicator (`Spinner`), ThemeTokens (module app)

## Requirements served

- `plan-android_install/REQ-14`, `plan-android_install/REQ-15`, `plan-android_install/REQ-16`
- `plan-unified_ui/REQ-7`
