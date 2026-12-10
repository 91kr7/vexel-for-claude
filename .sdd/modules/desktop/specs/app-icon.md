---
module: desktop
component: AppIcon
type: asset
---

# AppIcon

**Purpose** → the icon of the desktop app, from the "VX" logo mark of the TopBar (module app).

## Contract

- `vexel-for-claude.svg` → scalable icon, for the menu entry.
- `vexel-for-claude.png` → 256 × 256 px with transparency, for the window.
- `vexel-for-claude.ico` → Windows icon with the sizes 16, 20, 24, 32, 40, 48, 64, 128 and 256 px, 32-bit with transparency, for the Start menu shortcut, the taskbar, the window and the normal tray icon on Windows.
- both show a rounded square with a 135° gradient from `#8ccfff` to `#008ef4`, and the letters "VX" in `#0b0b0e`.

## Rules and invariants

- The letters are drawn as paths, so the icon does not depend on an installed font.
- The PNG is the SVG rendered at 256 px.
- Each size of the ICO is the PNG scaled down.

## Requirements served

- `plan-desktop_app/REQ-2`
- `plan-windows_native/REQ-18`, `plan-windows_native/REQ-37`, `plan-windows_native/REQ-40`
