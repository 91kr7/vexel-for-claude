---
module: folders
component: FolderRoute
type: REST endpoint
---

# FolderRoute

**Purpose** → lists the subfolders of a folder, for the folder chooser.

## Contract

- `GET /api/folders?path=<absolute path>` → lists the subfolders of `path`.
  - no `path` → the user's home folder.
  - on Windows, `path` and the home folder go through WindowsFolderForm. A bare drive letter (`c:`) is the drive root (`C:\`), never the server's current folder on that drive.
  - `200` → body `{ path, parent, folders }`.
    - `path` → the listed folder, normalized (no trailing slash, no `.` or `..`).
    - `parent` → the parent folder, or `null` for a folder with no parent: `/`, or a drive root such as `C:\` on Windows.
    - `folders` → the names of the direct subfolders, hidden ones included, sorted by name. Files and symbolic links are not listed.
  - `400` → `path` is not absolute (WindowsFolderForm `isAbsoluteFolder`: on Windows, a drive-letter path only). Body: `{ error: "invalid_path" }`.
  - `404` → the path does not exist or is not a folder. Body: `{ error: "folder_not_found" }`.
  - `403` → the folder cannot be read. Body: `{ error: "folder_not_readable" }`.
- `registerFolderRoute(app, { wsl? })` → `wsl` (WslDistributionAccess `home` and `run`) is set on a Windows backend. Then:
  - `environment=<distribution>` → lists a folder of that distribution by Linux path:
    - no `path` → the home of the distribution user. `path` not an absolute Linux path → `400` `invalid_path`. `environment` not a valid distribution name → `400` `{ error: "invalid_environment" }`.
    - `200` → `{ path, parent, folders, environment }`: `path` in Linux folder form, `parent` its POSIX parent or `null` for `/`, `folders` as above.
    - the folders are read through `\wsl.localhost`; when that read is refused (e.g. the Windows drives under `/mnt`), the distribution lists them with a POSIX shell command. A home that cannot be found → `404`.
    - the first listing of a stopped distribution starts it: the user picked it.
  - `environment` absent or `"Windows"` and `path` a `\wsl.localhost\<d>\...` or `\wsl$\<d>\...` path → the same as `environment=<d>` with its Linux path (WslPath `wslLocationOf`).
  - `environment=Windows` → the Windows listing above.
- without `wsl` (Linux, macOS) → `environment` is ignored.

## Rules and invariants

- Read only: the route never changes the file system.

## Dependencies

- WindowsFolderForm
- WslPath, WslDistributionAccess (module wsl)

## Requirements served

- `plan-claude_sessions_client/REQ-1`
- `plan-windows_native/REQ-8`, `plan-windows_native/REQ-9`
- `plan-windows_native/REQ-68`, `plan-windows_native/REQ-74`, `plan-windows_native/REQ-75`
