---
module: remote
component: ReloadButton
type: UI component
---

# ReloadButton

**Purpose** → the reload control of the installed app, which has no browser bars. It is in the TopBar. In an open session on a phone, SessionMenu has the same action.

## Contract

Props:
- `className` → the button style of the bar that holds it.

Shows:
- in the installed app, an icon button (one round arrow) with the accessible name "Reload", at least 44 px wide.
- elsewhere, nothing: no element on the page.

Actions:
- a press → `reload()` of useSafeReload. During the check the icon is a spinner, the button has `aria-busy` and `aria-disabled`, and a second press does nothing.
- a press does not take the focus from the terminal.

## Dependencies

- InstalledApp, useSafeReload
- ProgressIndicator (`Spinner`), IconSet (`RotateCwIcon`) (module app)

## Requirements served

- `plan-android_install/REQ-12`, `plan-android_install/REQ-13`, `plan-android_install/REQ-15`
- `plan-unified_ui/REQ-16`
