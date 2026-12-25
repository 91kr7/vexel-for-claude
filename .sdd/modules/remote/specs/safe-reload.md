---
module: remote
component: useSafeReload
type: frontend hook
---

# useSafeReload

**Purpose** → loads the page again only when the PC answers, so the user never sees the error page of the browser.

## Contract

- `useSafeReload() → { busy, reload }`.
- `reload()` → one check of ReachCheck.
  - the PC answers → the page loads again.
  - it does not → `showUnreachable()`. One failure is enough.
  - the check was stopped → nothing.
- `busy` → `true` from the press to the end of the check, and until the page goes when the PC answers.

## Rules and invariants

- `reload()` while `busy` does nothing.

## Dependencies

- ReachCheck

## Requirements served

- `plan-android_install/REQ-12`, `plan-android_install/REQ-13`, `plan-android_install/REQ-15`
