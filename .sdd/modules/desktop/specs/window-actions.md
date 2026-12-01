---
module: desktop
component: WindowActions
type: backend service
---

# WindowActions

**Purpose** → the main process side of the window buttons. It closes, minimizes, and maximizes or restores the window when the page asks, and tells the page the maximized state.

## Contract

- `connectWindowActions(window, ipc, quitApp?, platform?)` → `platform` defaults to the platform of the process. It listens on `ipc` (Electron's `ipcMain`) for requests of the window's own web contents:
  - `desktop-bridge:window-close` → `window.close()`. It is the same close as the native close button, so the `close` handler of DesktopApp decides what happens.
  - `desktop-bridge:window-minimize` → the window minimizes.
  - `desktop-bridge:window-toggle-maximize` → a maximized window restores (unmaximize). Any other window maximizes.
  - `desktop-bridge:app-quit` → `quitApp()`, the quit flow that DesktopApp gives. Without `quitApp` → nothing.
  - `desktop-bridge:window-is-maximized` (invoke) → answers `true` when the window is maximized, else `false`.
  - the actions are the same on Linux and macOS. On macOS a minimized window goes to the Dock, and maximize never opens full screen (DesktopApp makes the window unable to go full screen).
- each `maximize` and `unmaximize` of the window, from any cause → it sends `window.isMaximized()` to the page on `desktop-bridge:window-maximized`.
- on macOS (`darwin`), also each `resize` of the window whose maximized state differs from the last state sent (at first, the state when it connects) → it sends the new state. So the page gets the final state after a macOS zoom, also when the window emits no `maximize` or `unmaximize`, or emits one before the zoom ends. On Linux a `resize` sends nothing.

## Rules and invariants

- A request from another web contents than the window's does nothing. The state question gets `false`.
- A request or a state change after the window is destroyed does nothing.
- It never hides or shows the window by itself.

## Requirements served

- `plan-mac_title_bar/REQ-16`, `plan-mac_title_bar/REQ-17`, `plan-mac_title_bar/REQ-18`, `plan-mac_title_bar/REQ-21`, `plan-mac_title_bar/REQ-23`
- `plan-app_processes/REQ-26`
- `plan-macos_support/REQ-27`, `plan-macos_support/REQ-28`, `plan-macos_support/REQ-29`, `plan-macos_support/REQ-30`
