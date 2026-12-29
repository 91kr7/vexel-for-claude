---
module: folders
component: ProjectList
type: UI component
---

# ProjectList

**Purpose** → the content of the list panel in the "Projects" view: the project folders of the machine, favorite projects first, then most recent first. Its look is `.pl`, `.pr`, `.find` and `.chip` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Props:
- `store` → optional ProjectListStore. Default: the page store. The component shows its state and starts no load.
- `filter` → optional ProjectFilter, default `all`. `onFilter(filter)` → optional, called when the user chooses a filter.
- `onChoose(project)` → optional. Called when the user chooses an available row, or "New session" in its menu.
- `onResume()` → optional. Called by "Resume a session" in the menu of a project.
- `onHide()` → optional. Called by the HideListButton.

Description:
- in the list panel column: the title row, the search bar and the ProjectFilterBar when the store has projects, then the list area. Only the list area scrolls. Its scrollbar follows ListStyles `.list-scroll` (module app).
- the search and the filter run in the page. They send no request.

Shows:
- the title row (`.list-panel-title`) → the `h1` "Projects" in `.list-panel-heading` and the HideListButton at its right. Hidden in the phone layout: the TopBar holds the title.
- the search bar → only in state `ready` with at least one project: the search icon, the field "Search projects" (its accessible name too), and "Clear Search" (XIcon) while the text is not empty. The text is empty when the component mounts.
- state `loading` → a compact loading AreaState "Loading…".
- state `error` → a compact error AreaState "Could not load the projects.".
- state `ready` with no project → a compact empty AreaState "No projects yet", with the folder icon.
- projects, but none to show → a compact empty AreaState with the folder icon. The search bar and the filters stay.
  - filter `all` → `No projects match "<text>"`
  - filter `favorites`, no text → "No favorite projects"
  - filter `favorites`, with text → `No favorite projects match "<text>"`
- else one row per project to show, in the store order, 3 px apart, with no frame and no lines. In the phone layout: one framed card, with a thin line between the rows. A project shows when its full path contains the text, ignoring case, and it is a favorite or the filter is `all`.
- each row has a button (class `project-row`) and, beside it and not inside it, the ProjectFavoriteButton and the ProjectMenu. The row button has:
  - the Avatar of the folder.
  - line 1: the folder name, 14 px weight 600, cut with an ellipsis, with the star right after it. At the right end, the RelativeTime of `lastActivity`, in mono 11.5 px, `--text-muted`. Assistive technology reads "Last activity" before it.
  - line 2: the full path, mono 11.5 px, `--text-muted`, cut with an ellipsis, with no `title`.
  - a star that does not show leaves its room to the name.
  - in a list 270 px wide or less, the time goes on a line of its own under the path. At 230 px or less the Avatar is left out too, and its room goes to the name.
  - the time never breaks on two lines.
- a row with `available` false → `aria-disabled="true"`, the `not-allowed` cursor, no hover style, the name in `--text-muted`, a grey Avatar, and one more line "Folder not found" in `--amber-400`. Its star and its menu work.
- an available row on hover → `--role-row-hover` background.
- the errors of the star and of the remove action → under the row they belong to.

Actions:
- typing in the search field → the rows update at each change.
- "Clear Search" → empties the text and puts the focus back in the field.
- a filter → `onFilter(filter)`. The text stays, and both apply.
- click, Enter or Space on an available row → `onChoose(project)`. On an unavailable row → nothing.
- click on the star or on the menu button → only that button acts.
- Tab → the search field, "Clear Search" when shown, the filters, then for each row the row button, its star and its menu button. Unavailable rows are included. The focused row shows the ring inside its edge.

Focus:
- a row that holds the focus leaves the list (removed, or unmarked with the filter `favorites`) → the focus goes to the next row still shown, else to the previous one, else to the list area.
- a row that holds the focus moves in the list (marked or unmarked) → the same control keeps the focus.
- the focus is not moved when it is already elsewhere, also when the user left the row with a click on an empty part of the page.

Motion:
- each mount → the rows of the first shown list enter in cascade through ListCascade (module app). Focus, clicks and keys work during it.
- a change of the text or of the filter → the rows update at once; a cascade still playing ends.
- a new list from the store → no cascade.

In the phone layout:
- the star always shows. It is at the right, directly before the menu button, in the middle of the row height. Both are 44 px square, and neither covers the texts, the other button or the middle of the row.
- the time goes on a line of its own in a list 330 px wide or less.

## Rules and invariants

- All text is in English.
- The rows keep their content and order while a new load runs: they change only when the store gives a new list or the search text changes.
- The search text stays while the store gives a new list.

## Dependencies

- ProjectListStore
- ProjectFavoriteButton, ProjectFilterBar, ProjectMenu
- ErrorMessage, HideListButton (module app)
- AreaState, IconSet (`FolderIcon`, `SearchIcon`, `XIcon`), ListStyles, ListCascade (module app)
- Avatar, `folderNameOf`, RelativeTime (module sessions)

## Requirements served

- `plan-recent_projects/REQ-6`, `plan-recent_projects/REQ-9`, `plan-recent_projects/REQ-10`, `plan-recent_projects/REQ-11`, `plan-recent_projects/REQ-12`, `plan-recent_projects/REQ-13`, `plan-recent_projects/REQ-14`, `plan-recent_projects/REQ-15`
- `plan-project_list_actions/REQ-1`, `plan-project_list_actions/REQ-2`, `plan-project_list_actions/REQ-3`, `plan-project_list_actions/REQ-4`, `plan-project_list_actions/REQ-5`, `plan-project_list_actions/REQ-6`, `plan-project_list_actions/REQ-8`, `plan-project_list_actions/REQ-9`, `plan-project_list_actions/REQ-10`, `plan-project_list_actions/REQ-11`
- `plan-project_list_actions/REQ-12`, `plan-project_list_actions/REQ-18`, `plan-project_list_actions/REQ-21`, `plan-project_list_actions/REQ-22`
- `plan-project_list_actions/REQ-23`, `plan-project_list_actions/REQ-24`, `plan-project_list_actions/REQ-27`, `plan-project_list_actions/REQ-30`, `plan-project_list_actions/REQ-31`, `plan-project_list_actions/REQ-32`
- `plan-ui_restyle/REQ-12`, `plan-ui_restyle/REQ-13`, `plan-ui_restyle/REQ-14`, `plan-ui_restyle/REQ-19`, `plan-ui_restyle/REQ-20`, `plan-ui_restyle/REQ-21`, `plan-ui_restyle/REQ-23`, `plan-ui_restyle/REQ-24`, `plan-ui_restyle/REQ-26`
- `plan-dark_blue_theme/REQ-3`, `plan-dark_blue_theme/REQ-44`, `plan-dark_blue_theme/REQ-46`, `plan-dark_blue_theme/REQ-48`, `plan-dark_blue_theme/REQ-49`
- `plan-ui_transitions/REQ-17`, `plan-ui_transitions/REQ-20`, `plan-ui_transitions/REQ-21`
- `plan-unified_ui/REQ-10`, `plan-unified_ui/REQ-37`, `plan-unified_ui/REQ-38`, `plan-unified_ui/REQ-39`, `plan-unified_ui/REQ-41`, `plan-unified_ui/REQ-42`, `plan-unified_ui/REQ-44`, `plan-unified_ui/REQ-88`, `plan-unified_ui/REQ-89`
- `plan-joined_list/REQ-2`, `plan-joined_list/REQ-3`, `plan-joined_list/REQ-4`, `plan-joined_list/REQ-6`, `plan-joined_list/REQ-10`, `plan-joined_list/REQ-15`
