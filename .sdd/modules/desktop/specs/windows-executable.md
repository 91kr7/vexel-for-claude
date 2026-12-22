---
module: desktop
component: WindowsExecutable
type: configuration
---

# WindowsExecutable

**Purpose** → gives the repository's `electron.exe` the name and icon of the app, so that Electron recognizes the Start menu shortcut of the app.

## Contract

- `WINDOWS_PRODUCT_NAME` → `Vexel for Claude`, the name of the MenuEntry shortcut without `.lnk`.
- `brandWindowsExecutable({ electronPath, iconPath }) → Promise<boolean>` → sets `ProductName` and `FileDescription` to `WINDOWS_PRODUCT_NAME` and replaces the first icon group with the images of the ICO file. The other version strings stay.
  - `true` → the executable was changed.
  - `false` → it already had the name, and it stays unchanged.
  - it rejects when the executable is in use, with a message that asks to quit the app, and when it has no version strings. The executable stays unchanged.

## Rules and invariants

- The new executable is written beside the old one and renamed, so a failure never leaves a broken file.
- An install of the `electron` package brings the original executable back: `npm run desktop:install` changes it again.

## Dependencies

- AppIcon
- npm package `resedit` (MIT)

## Requirements served

- `plan-windows_native/REQ-17`, `plan-windows_native/REQ-18`
