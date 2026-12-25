---
module: sessions
component: TouchTerminal
type: frontend function
---

# TouchTerminal

**Purpose** → the one rule that says when the user works in the terminal by touch, with an on-screen keyboard.

## Contract

- `isTouchTerminal() → boolean` → `true` in the phone layout, and in the installed app at every width. Else `false`.

## Dependencies

- PhoneLayout (module app), InstalledApp (module remote)

## Requirements served

- `plan-android_install/REQ-5`
