---
module: app
component: PagePlatform
type: frontend service
---

# PagePlatform

**Purpose** → tells whether the page runs on macOS, and whether the backend runs natively on Windows. The ShortcutMap, the ReservedKeys, the ShortcutKeyCheck, the ShortcutsSection, the SessionView and droppedPathsText use it to choose the keys and the path form.

## Contract

- `isMacPage() → boolean` → true when the browser reports macOS as the operating system of the machine that shows the page:
  - `navigator.userAgentData.platform` when the browser gives it, e.g. `"macOS"`;
  - else `navigator.platform`, e.g. `"MacIntel"`.
  - the reported value starts with "mac", in any case → true. Any other value, an empty value or no `navigator` → false.
- `isWindowsBackend() → boolean` → true only when the page root (`document.documentElement`) carries `data-backend-platform="windows"`, the signal of the BackendPlatformRoute. Any other value, no attribute or no `document` → false.
- `BACKEND_PLATFORM_ATTRIBUTE` → `'data-backend-platform'`, the name of that attribute.
- both answers are read again at each call: a test can replace `navigator` or `document`.

## Rules and invariants

- `isMacPage()` follows the browser: the desktop window and a browser on the same Mac give the same answer.
- `isWindowsBackend()` follows the backend, not the browser: a Windows browser that opens the backend under WSL gets false, and keeps the Linux rules.
- Windows keeps `isMacPage()` false, so it keeps the Linux keys and key text, e.g. Ctrl+Shift+F.
- Linux, WSL and every other system → both false, so they keep the Linux keys.

## Dependencies

- BackendPlatformRoute (its signal on the page root)

## Requirements served

- `plan-macos_support/REQ-54`, `plan-macos_support/REQ-55`
- `plan-windows_native/REQ-48`, `plan-windows_native/REQ-57`
