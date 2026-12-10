---
module: git
component: GitEnvironment
type: backend function
---

# GitEnvironment

**Purpose** → tells the git routes and lookups how to reach a folder of one environment: the server's machine, or a WSL distribution seen from a Windows backend.

## Contract

- `GitFolders` → `{ path, readable(folder), realFolder(folder) }`:
  - `path` → the path rules of the folder paths (join, basename, dirname, relative, separator).
  - `readable(folder) → string` → the path that the backend reads with its own file functions.
  - `realFolder(folder) → Promise<string | undefined>` → `folder` with its symbolic links resolved, in folder form; `undefined` when it is not a folder or cannot be read.
- `LOCAL_GIT_FOLDERS` → the folders of the server's machine: the platform path rules, `readable` gives `folder` unchanged, `realFolder` resolves the links and gives the WindowsFolderForm on Windows.
- `distributionGitFolders(wsl, distribution) → GitFolders` → the folders of a distribution:
  - `path` → POSIX rules (`/`).
  - `readable("/mnt/<letter>/...")` → the Windows drive path, e.g. `/mnt/c/x` → `C:\x`; any other Linux path → `wslWindowsPath(distribution, path)`, e.g. `\\wsl.localhost\Ubuntu\home\me`.
  - `realFolder(folder)` → asks the distribution (`cd -P` and `pwd -P`, through `wsl.run`): the physical Linux path in its Linux folder form. A failed command or a path that is not a folder → `undefined`.
- `gitTargetOf(runner, options, path, environment) → { folder, runner, folders } | { error }` → the target of one git request.

```
options.wsl set (Windows backend), environment set and not "Windows":
  environment is not a valid distribution name         → { error: "invalid_environment" }
  path missing or not an absolute Linux path           → { error: "invalid_path" }
  else → folder = Linux folder form of path,
         runner = options.distributionRunner(environment), default a GitRunner of that distribution,
         folders = distributionGitFolders(options.wsl, environment)
else:
  path missing or not absolute on the server           → { error: "invalid_path" }
  else → folder = path resolved, runner = the given runner, folders = LOCAL_GIT_FOLDERS
```

## Rules and invariants

- Without `options.wsl` (Linux, macOS, the Linux app under WSL) `environment` is ignored: the targets are the ones of the server's machine, as before.
- The callers pass only running distributions: a command or a `\\wsl.localhost` read starts a stopped one.
- Read only: nothing here writes into a folder.

## Dependencies

- GitRunner
- WslDistributionAccess, WslPath (module wsl)
- WindowsFolderForm (module folders)

## Requirements served

- `plan-windows_native/REQ-79`
