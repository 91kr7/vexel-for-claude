---
module: folders
component: ProjectRemoveButton
type: UI component
---

# ProjectRemoveButton

**Purpose** → the entry of the ProjectMenu that removes the project from the Projects list.

## Contract

Props:
- `folder` → the folder of the project.
- `onFailedChange(failed)` → optional. `false` when a request starts, `true` when it fails. ProjectList then shows "Could not remove the project." under the row, because the menu is closed by then.

Shows:
- a red MenuItem "Remove from the list" with a X icon.

Actions:
- press → the menu closes, and `POST /api/projects/remove` goes out with `{ folder }` at once, with no confirmation.
  - `204` → nothing more: the row leaves the list through ProjectMarkLiveStore.
  - any other answer, or a network error → `onFailedChange(true)`.

## Rules and invariants

- It does not hide the row by itself.
- It does not choose the project.

## Dependencies

- ActionMenu (`MenuItem`), IconSet (`XIcon`) (module app)
- ProjectRemoveRoute

## Requirements served

- `plan-project_list_actions/REQ-12`, `plan-project_list_actions/REQ-13`, `plan-project_list_actions/REQ-21`, `plan-project_list_actions/REQ-22`
- `plan-ui_restyle/REQ-19`, `plan-ui_restyle/REQ-22`, `plan-ui_restyle/REQ-24`, `plan-ui_restyle/REQ-25`
- `plan-unified_ui/REQ-41`
