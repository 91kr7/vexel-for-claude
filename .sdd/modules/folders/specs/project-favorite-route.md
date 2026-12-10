---
module: folders
component: ProjectFavoriteRoute
type: REST endpoint
---

# ProjectFavoriteRoute

**Purpose** → sets or clears the project favorite mark of a folder.

## Contract

- `registerProjectFavoriteRoute(app, marks)` → `marks` is the ProjectMarkStore.
- `PUT /api/projects/favorite` → request: `{ folder, favorite, environment? }`.
  - `204` → the mark of `folder` is now `favorite`, and the file is saved. No body.
  - `400` `{ error: "invalid_path" }` → `folder` is not a string or not an absolute path (WindowsFolderForm `isAbsoluteFolder`).
  - `400` `{ error: "invalid_favorite" }` → `favorite` is not a boolean.

- `environment` → only on a Windows backend (`requestedMarkKey`, ProjectMarkStore): a distribution name stores the mark under the key `<distribution>:<folder>`; then `folder` must be an absolute Linux path, kept in its Linux folder form. `"Windows"` or absent → the folder as above. An invalid name or path → `400` `{ error: "invalid_path" }`. On Linux and macOS `environment` is ignored.

## Rules and invariants

- The folder may be missing on disk. The route reads the disk only on Windows, for the letter case of WindowsFolderForm.
- The mark is stored for `folder` as sent; a Windows folder is stored in its WindowsFolderForm.

## Dependencies

- ProjectMarkStore
- WindowsFolderForm

## Requirements served

- `plan-project_list_actions/REQ-23`, `plan-project_list_actions/REQ-27`
- `plan-windows_native/REQ-8`, `plan-windows_native/REQ-9`
- `plan-windows_native/REQ-78`
