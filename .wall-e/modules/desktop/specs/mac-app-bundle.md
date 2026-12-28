---
module: desktop
component: MacAppBundle
type: configuration and command
---

# MacAppBundle

**Purpose** → the "Vexel for Claude" app of macOS: a copy of the repository's Electron app with the name, bundle id and icon of Vexel for Claude, that runs the desktop build of the repository.

## Contract

- constants → `MAC_APP_BUNDLE = "Vexel for Claude.app"`, `MAC_APP_NAME = "Vexel for Claude"`, `MAC_BUNDLE_ID = "io.github.91kr7.vexel-for-claude"`, `MAC_ICON_FILE = "vexel-for-claude.icns"`.
- `bundleStarter({ repoRoot, nodePath }) → string` → the ES module the bundle runs at launch:
  - it sets `AI_CLIENT_NODE` to `nodePath` in its own environment.
  - then it imports `<repoRoot>/dist/desktop/main.js` (the DesktopApp build) by its `file:` URL, and waits for it.
  - paths with spaces, quotes or other special characters reach the module unchanged.
- `icnsFromPng(png) → Buffer` → an Apple icon file (`icns`) that holds the PNG twice: as `ic08` (256 px) and as `ic13` (128 pt at 2×). The header length and each entry length match the content.
- `installMacAppBundle({ targetDir, repoRoot, electronPath, nodePath }) → Promise<string>` → writes `<targetDir>/Vexel for Claude.app` and returns its path.
  - `electronPath` → the Electron main executable inside its `.app` (`…/Electron.app/Contents/MacOS/Electron`). Another path → rejects with an error.
  - creates `targetDir` if needed. An older bundle at the same path is removed first.
  - the bundle is a copy of that Electron `.app`, symbolic links kept as they are.
  - `Contents/Resources/app/package.json` → `{ name, version, type: "module", main: "main.js" }`, with `name` and `version` of `<repoRoot>/package.json`. Electron runs this folder in place of its default app, and keeps the user data folder of `npm run desktop`.
  - `Contents/Resources/app/main.js` → `bundleStarter({ repoRoot, nodePath })`.
  - `Contents/Resources/vexel-for-claude.icns` → `icnsFromPng` of the AppIcon PNG of the repository.
  - `Contents/Info.plist` → `CFBundleName` and `CFBundleDisplayName` "Vexel for Claude", `CFBundleIdentifier` `io.github.91kr7.vexel-for-claude`, `CFBundleIconFile` `vexel-for-claude.icns`. The other keys stay as Electron has them; `CFBundleExecutable` stays `Electron`.
  - the whole bundle is signed ad hoc (`codesign --force --deep --sign -`): it passes `codesign --verify --deep --strict`.

## Rules and invariants

- macOS only: it uses `plutil` and `codesign` of the system.
- The executable keeps the name `Electron`, so Electron finds its helper apps. The Dock, Finder and Spotlight show the bundle name and icon.
- Ad hoc signing is not an Apple signature: Apple silicon runs no unsigned code, and the bundle needs no developer account.
- The bundle depends on the repository folder and on the Node at `nodePath`: moving the repository or that Node needs a new install.
- The copy uses APFS clones when the file system has them, so it takes almost no space.

## Dependencies

- AppIcon, DesktopApp

## Requirements served

- `plan-macos_support/REQ-16`, `plan-macos_support/REQ-17`, `plan-macos_support/REQ-18`
