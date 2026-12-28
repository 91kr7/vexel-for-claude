---
module: app
component: HideListButton
type: UI component
---

# HideListButton

**Purpose** → the button that hides the list panel, the same in the "Sessions" and "Projects" views.

## Contract

- props → `onHide()`, optional.
- shows → an icon button of 30 px at the right end of the title row, with `PanelLeftCloseIcon` in `--text-muted`. Accessible name and tooltip (`title`): "Hide the list".
- hover and keyboard focus → as every `.icon-button`.
- click, Enter or Space → `onHide()`.
- phone layout → hidden with the title row.

## Dependencies

- IconSet (`PanelLeftCloseIcon`), WebEntry

## Requirements served

- `plan-joined_list/REQ-6`, `plan-joined_list/REQ-14`, `plan-joined_list/REQ-15`
