---
module: desktop
component: MenuEntry
type: configuration and command
---

# MenuEntry

**Purpose** → the "Vexel for Claude" entry of the Linux application menu, and the command that installs it (on macOS, the MacAppBundle; on Windows, a Start menu shortcut).

## Contract

- `menuEntryContent({ repoRoot, electronPath, nodePath }) → string` → a Desktop Entry file:
  - `Type=Application`, `Name=Vexel for Claude`, `Comment=Manage Claude Code sessions`, `Terminal=false`, `Categories=Development;`
  - `Exec` → runs `electronPath --no-sandbox` on `repoRoot`, with `AI_CLIENT_NODE=<nodePath>` in its environment.
  - `Icon` → the absolute path of the AppIcon SVG in `repoRoot`.
  - `StartupWMClass=ai-client` → the window class Electron takes from the package name, so the desktop groups the window under the entry.
  - arguments with spaces or special characters are quoted as the Desktop Entry specification requires.
- `applicationsDir(env, platform?) → string` → `platform` default: the platform of the running process.
  - `env.AI_CLIENT_APPLICATIONS_DIR` when set.
  - else on macOS `~/Applications`, the user's own Applications folder.
  - else on Windows `<APPDATA>\Microsoft\Windows\Start Menu\Programs`, the Start menu folder of the current user. `APPDATA` defaults to `~\AppData\Roaming`.
  - else `<XDG_DATA_HOME>/applications`, with `XDG_DATA_HOME` defaulting to `~/.local/share`.
- `installMenuEntry({ targetDir, repoRoot, electronPath, nodePath }) → Promise<string>` → creates `targetDir` if needed, writes `vexel-for-claude.desktop` there (replacing an older one) and returns its path.
- `windowsShortcut({ repoRoot, electronPath, nodePath }) → WindowsShortcut` → the fields of the Windows shortcut:
  - `target` → `electronPath`.
  - `args` → `repoRoot`, then `--ai-client-node=<nodePath>`, each quoted by `windowsCommandLineArgument`.
  - `workingDirectory` → the folder of `electronPath`.
  - `icon` → `<repoRoot>\src\desktop\icons\vexel-for-claude.ico` (AppIcon).
  - `description` → `Manage Claude Code sessions`.
  - `appUserModelId` → `WINDOWS_APP_USER_MODEL_ID`, `io.github.91kr7.vexel-for-claude`.
  - `toastActivatorClsid` → `WINDOWS_TOAST_ACTIVATOR_CLSID`, a fixed id that Electron takes from the shortcut.
- `windowsCommandLineArgument(value) → string` → the argument as `CommandLineToArgvW` gives it back unchanged:
  - no blank and no `"`, and not empty → unchanged.
  - else → in double quotes; a `"` becomes `\"`, and the backslashes before a `"` or before the closing quote are doubled.
- `nodePathSwitchValue(argv) → string | undefined` → the value of the first `--ai-client-node=<path>` argument; `undefined` when there is none or the value is empty.
- `installWindowsShortcut({ targetDir, repoRoot, electronPath, nodePath }) → Promise<string>` → creates `targetDir` if needed, writes `Vexel for Claude.lnk` there with the fields of `windowsShortcut` (replacing an older one) and returns its path. It rejects when Windows cannot write the shortcut. It also removes `Electron.lnk` from `targetDir` when that shortcut has the AppUserModelID of the app; any other `Electron.lnk` stays.
- command `npm run desktop:install` → builds the page and the desktop app, then installs in `applicationsDir(process.env)`. It uses the Node that runs it as `nodePath`, and the Electron of the repository. It prints `Installed <path>` with the path it wrote.
  - on Linux → the entry, with `installMenuEntry`.
  - on macOS → the app "Vexel for Claude.app", with `installMacAppBundle` (MacAppBundle). It replaces an older bundle.
  - on Windows → the shortcut "Vexel for Claude", with `installWindowsShortcut`, after `brandWindowsExecutable` (WindowsExecutable). Start menu and Windows search show it with the AppIcon. No admin rights are needed.

## Rules and invariants

- `Exec` uses absolute paths only. The desktop session does not need `node` on its `PATH`.
- `Exec` passes `--no-sandbox`. Ubuntu 24.04 AppArmor blocks the Chromium sandbox of an Electron run from `node_modules`, and Electron aborts at launch from the menu (human decision, 2026-11-06).
- The entry depends on the repository folder: moving the repository needs a new install.
- On Windows the shortcut cannot set environment variables: the Node path reaches DesktopApp as the `--ai-client-node` switch.
- On Windows the shortcut carries the AppUserModelID that DesktopApp sets. Windows needs it to show the notifications of an app that is not packaged, and the taskbar uses it to show the window with the shortcut's name and icon.
- At the first notification Electron looks in the Start menu for a shortcut with the product name of its executable. It keeps it only when target, working directory, AppUserModelID and activator id are the expected ones; else it writes one with no arguments and no icon. So the executable has the name of the shortcut, and the shortcut has all these fields.
- The values of the shortcut never become part of a script: they reach the writer as data.

## Dependencies

- AppIcon, DesktopApp, MacAppBundle, WindowsExecutable

## Requirements served

- `plan-desktop_app/REQ-2`
- `plan-macos_support/REQ-16`, `plan-macos_support/REQ-17`
- `plan-windows_native/REQ-17`, `plan-windows_native/REQ-18`
