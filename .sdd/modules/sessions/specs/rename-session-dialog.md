---
module: sessions
component: RenameSessionDialog
type: UI component
---

# RenameSessionDialog

**Purpose** → the window that renames a session where no card can hold the SessionNameEditor. Both use the same rename request.

## Contract

Props:
- `sessionId`, `label` → the session and its current label.
- `onClose()` → the window wants to close.

Shows:
- a Dialog "Rename session" with the field "Session Name": it holds `label`, all selected, with the focus. At most 200 characters.
- the primary action "Rename". While the request runs it is busy.
- after a failed request → ErrorMessage "Could not rename the session.". The window stays open with the typed text.

Actions:
- "Rename" or Enter, text equal to `label` → no request, `onClose()`.
- "Rename" or Enter, other text → `PUT /api/sessions/:id/name` with `{ name: <text> }`, as typed. `2xx` → `onClose()`; else the error above.
- Enter that ends an input-method composition → does nothing.
- "Cancel", the close button or Esc → `onClose()`, no request.

## Dependencies

- RenameSessionRoute
- Dialog, ErrorMessage (module app)

## Requirements served

- `plan-unified_ui/REQ-35`, `plan-unified_ui/REQ-48`
