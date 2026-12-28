---
module: app
component: PagePlatform
type: frontend service
---

# PagePlatform

**Purpose** → tells whether the page runs on macOS. The ShortcutMap, the ReservedKeys, the ShortcutKeyCheck and the ShortcutsSection use it to choose the Mac keys.

## Contract

- `isMacPage() → boolean` → true when the browser reports macOS as the operating system of the machine that shows the page:
  - `navigator.userAgentData.platform` when the browser gives it, e.g. `"macOS"`;
  - else `navigator.platform`, e.g. `"MacIntel"`.
  - the reported value starts with "mac", in any case → true. Any other value, an empty value or no `navigator` → false.
- the answer is read again at each call: a test can replace `navigator`.

## Rules and invariants

- the backend never decides the platform of the keys: the desktop window and a browser on the same Mac give the same answer.
- Linux, WSL and every other system → false, so they keep the Linux keys.

## Requirements served

- `plan-macos_support/REQ-54`, `plan-macos_support/REQ-55`
