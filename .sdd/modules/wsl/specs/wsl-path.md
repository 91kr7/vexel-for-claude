---
module: wsl
component: WslPath
type: backend function
---

# WslPath

**Purpose** → converts between the paths of Windows and the paths of a WSL distribution, and checks environment names.

## Contract

- `WINDOWS_ENVIRONMENT` → `"Windows"`: the environment of the Windows side.
- `isDistributionName(name) → boolean` → `true` for letters, digits, `.`, `_` and `-` only, not `.` or `..`.
- `isDistributionEnvironment(environment) → boolean` → `true` when `environment` is set, is not `"Windows"` and is a valid distribution name.
- `isLinuxAbsolutePath(path) → boolean` → `true` when the path starts with `/` and holds no zero character.
- `linuxFolderForm(path) → string` → the POSIX normal form: no `.` or `..` parts, no repeated `/`, no trailing `/` (`/` stays `/`). e.g. `/home//me/demo/` → `/home/me/demo`.
- `wslLocationOf(path) → { distribution, linuxPath } | undefined`
  - `\\wsl.localhost\<d>\<rest>` or `\\wsl$\<d>\<rest>`, any letter case of the host, `\` or `/` as separators → `distribution` = `<d>`, `linuxPath` = `/<rest>` in Linux folder form. e.g. `\\wsl.localhost\Ubuntu\home\me\demo` → `Ubuntu`, `/home/me/demo`; `\\wsl$\Ubuntu` → `Ubuntu`, `/`.
  - an invalid distribution name, or any other path → `undefined`.
- `distributionPathOf(windowsPath, distribution, mountRoot?) → string | undefined` → the path that `wslpath -u` gives inside `distribution`, with one exception: a drive root has no trailing `/` (`C:\` → `/mnt/c`, where `wslpath` gives `/mnt/c/`).
  - `mountRoot` → default `/mnt`.
  - a drive path `X:\<rest>` or `X:/<rest>` → `<mountRoot>/<x lower case>/<rest>` with `/` separators. e.g. `C:\Users\me\My Docs\plan.md` → `/mnt/c/Users/me/My Docs/plan.md`; `D:\` → `/mnt/d`.
  - a `\\wsl.localhost` or `\\wsl$` path of the same distribution (any letter case of the name) → its Linux path.
  - a path of another distribution, a network path or any other path → `undefined` (`wslpath` gives an error there).

## Rules and invariants

- Pure functions: no file system access, no command.

## Requirements served

- `plan-windows_native/REQ-75`, `plan-windows_native/REQ-76`
