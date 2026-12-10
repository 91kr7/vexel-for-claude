---
module: desktop
component: AttentionIcon
type: asset
---

# AttentionIcon

**Purpose** → the tray icon while a session needs input: the AppIcon with an amber badge.

## Contract

- `vexel-for-claude-attention.svg` → scalable icon.
- `vexel-for-claude-attention.png` → 256 × 256 px with transparency, for the tray.
- `vexel-for-claude-attention.ico` → Windows icon with the sizes 16, 20, 24, 32, 40, 48, 64, 128 and 256 px, 32-bit with transparency, for the tray on Windows.
- all show the AppIcon with a round badge in the top right corner. The badge has an amber-500 `#f59e0b` core, a dark `#0b0b0e` ring around it, and a light `#ffffff` ring outside.

## Rules and invariants

- The PNG is the SVG rendered at 256 px.
- Each size of the ICO is the PNG scaled down.
- The two rings keep the badge visible on light and dark panels and taskbars, at 16 to 24 px.
- Amber is the needs-input colour of the page.

## Dependencies

- AppIcon

## Requirements served

- `plan-session_notifications/REQ-30`, `plan-session_notifications/REQ-31`
- `plan-windows_native/REQ-37`, `plan-windows_native/REQ-40`
