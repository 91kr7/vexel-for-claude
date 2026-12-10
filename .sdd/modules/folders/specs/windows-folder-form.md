---
module: folders
component: WindowsFolderForm
type: backend function
---

# WindowsFolderForm

**Purpose** → gives one text for each Windows folder, so the stores and the page compare Windows folders as plain text.

## Contract

- `windowsFolderForm(folder) → Promise<string>` → the Windows folder form of `folder`.
  - `folder` is a drive-letter path (`C:`, `C:\…`, `c:/…`) → the form:
    - upper-case drive letter, e.g. `c:/work` → `C:\work`;
    - backslashes only, no repeated backslash, no `.` or `..` segment;
    - no trailing backslash, except for a drive root: `d:` and `D:/` → `D:\`;
    - letter case of each segment as on disk, e.g. `C:\work\demo` → `C:\Work\Demo` when the disk has `Work\Demo`;
    - a segment that does not exist on disk keeps its letter case, and so do the segments after it.
  - any other path (Linux, macOS, UNC) → returned unchanged, e.g. `/home/x/` → `/home/x/`.
  - it never rejects.
- `isWindowsDrivePath(folder) → boolean` → `true` when `folder` starts with a drive letter and `:`, followed by nothing, `\` or `/`.
- `isAbsoluteFolder(folder, platform?) → boolean` → whether a route accepts `folder` as an absolute path.
  - `platform` defaults to the server platform.
  - Windows → only a drive-letter path (`\x` and `\\server\share` are refused).
  - Linux and macOS → the Node.js `path.isAbsolute` rule, as before.

## Rules and invariants

- It only reads the disk: it never creates or changes anything.
- Two Windows paths that differ only in letter case or in the direction of the slashes give the same form, when the folder exists.
- The form of a form is the same text.

## Requirements served

- `plan-windows_native/REQ-8`, `plan-windows_native/REQ-9`
