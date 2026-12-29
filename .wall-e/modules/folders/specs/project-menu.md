---
module: folders
component: ProjectMenu
type: UI component
---

# ProjectMenu

**Purpose** → the "⋯" button of a project row and its menu, as `V.project` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Props:
- `project` → the Project of the row.
- `onNewSession()`, `onResumeSession()`, `onToggleFavorite()` → the action was chosen.
- `onRemoveFailedChange(failed)` → passed on to the ProjectRemoveButton.

Shows:
- an icon button (`EllipsisIcon`), with the name and the tooltip "Actions for <folder name>", `aria-haspopup="dialog"` and `aria-expanded`. It always shows.
- open → an ActionMenu with the folder name as title and four entries, in this order:
  - "New session" → disabled when the folder is not available.
  - "Resume a session"
  - "Add to favorites", or "Remove from favorites" for a favorite project.
  - "Remove from the list", in red (ProjectRemoveButton).

Actions:
- an entry → the menu closes, the focus goes back to the button, then the action runs.
- Esc, the close button or a click outside → the menu closes, and the focus goes back to the button.

## Rules and invariants

- It sends no request of its own.

## Dependencies

- ProjectRemoveButton
- ActionMenu, ExitPresence, IconSet (`EllipsisIcon`, `PlusIcon`, `HistoryIcon`, `StarIcon`) (module app)
- `folderNameOf` (module sessions)

## Requirements served

- `plan-unified_ui/REQ-18`, `plan-unified_ui/REQ-19`, `plan-unified_ui/REQ-40`, `plan-unified_ui/REQ-41`, `plan-unified_ui/REQ-42`, `plan-unified_ui/REQ-43`, `plan-unified_ui/REQ-44`, `plan-unified_ui/REQ-88`, `plan-unified_ui/REQ-89`
