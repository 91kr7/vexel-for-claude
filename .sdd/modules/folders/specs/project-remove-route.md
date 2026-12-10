---
module: folders
component: ProjectRemoveRoute
type: REST endpoint
---

# ProjectRemoveRoute

**Purpose** → records the removal of a project from the Projects list. It deletes nothing.

## Contract

- `registerProjectRemoveRoute(app, marks)` → `marks` is the ProjectMarkStore.
- `POST /api/projects/remove` → request: `{ folder, environment? }`.
  - `204` → `folder` is removed at the current server time, its favorite mark is cleared, and the file is saved. No body.
  - `400` `{ error: "invalid_path" }` → `folder` is not a string or not an absolute path (WindowsFolderForm `isAbsoluteFolder`).

- `environment` → only on a Windows backend (`requestedMarkKey`, ProjectMarkStore): a distribution name stores the mark under the key `<distribution>:<folder>`; then `folder` must be an absolute Linux path, kept in its Linux folder form. `"Windows"` or absent → the folder as above. An invalid name or path → `400` `{ error: "invalid_path" }`. On Linux and macOS `environment` is ignored.

## Rules and invariants

- The folder may be missing on disk. The route reads the disk only on Windows, for the letter case of WindowsFolderForm.
- It writes only the ProjectMarkStore file: no folder, no Claude Code file, no session and no history entry changes.
- The removal is stored for `folder` as sent; a Windows folder is stored in its WindowsFolderForm.

## Dependencies

- ProjectMarkStore
- WindowsFolderForm

## Requirements served

- `plan-project_list_actions/REQ-13`, `plan-project_list_actions/REQ-14`, `plan-project_list_actions/REQ-18`
- `plan-windows_native/REQ-8`, `plan-windows_native/REQ-9`
- `plan-windows_native/REQ-78`
