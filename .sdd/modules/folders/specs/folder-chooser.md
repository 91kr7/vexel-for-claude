---
module: folders
component: FolderChooser
type: UI component
---

# FolderChooser

**Purpose** → a modal dialog to choose the project folder of a new session and start it. It is `#modal-new-session` of `.sdd/mockups/studio-dark/mock.html`, with only the folder field.

## Contract

Description:
- a Dialog with the title "New Claude Code Session" and the description "Choose the project where Claude Code starts.". Its form is named "Choose the Project Folder".
- in the body, from top to bottom: the description, on a Windows backend the field "Environment", the field "Working Directory Path", then one scrolling area with "Recent" and "Folders". Then the footer with "Cancel" and "Start Session" (primary action).
- the path field has the focus on open.

Size:
- the dialog has the size and the place of ResumeDialog (module history), in the same window and at every window size, also after a resize while it is open: width, height rule (cap, minimum, backdrop limit) and centred place.
- at the cap → the header, the field and the footer stay in view. Only the scrolling area scrolls, and it keeps at least 56 px.

Props:
- `onStarted(sessionId)` → called after the session started.
- `onCancel()` → called when the user closes the dialog.

Shows:
- "Environment" (Windows backend only, PagePlatform `isWindowsBackend`) → a `.field` with a select named "Environment", one option per entry of EnvironmentListRoute (module wsl), in its order: "Windows", then each distribution. An option shows the name, then "(default)" for the default distribution, "(stopped)" for a stopped one, "(default, stopped)" for both. "Windows" is selected on open. The field shows only when the route gives more than "Windows"; a failed route hides it.
- the field → `.field`: the label "Working Directory Path" above (mono 11 px, `--text-secondary`), then the mono input on the canvas with the subtle border, and the accent border on focus. No icon. The label is the accessible name of the input. The input holds the current folder as a full absolute path.
- the scrolling area → under the field, 10 px between its parts. When the content is taller than the dialog allows, only this area scrolls. A shown scrollbar is as far from the right edge of the rows as the dialog edge is from their left edge (ListStyles `.list-scroll`, module app).
- "Recent" → the heading in `.section-label`, then a `radiogroup` named "Recent Projects", rows 6 px apart. One row per folder of PastSessionListRoute, in the order of the route, each folder once, no maximum.
  - a row → a card of ListStyles (`.list-card`): padding 6 × 10 px, 8 px gaps, `--text-secondary`: the Avatar (24 px neutral square), then the folder name (12/18 px) above its full path (mono 11 px, `--text-muted`), then a 14 px radio in `--accent-primary`.
  - the radio is named by the folder name and described by the path.
  - checked row → the active card of ListStyles (`.list-active`), weight 600; the path in `--text-secondary`, mono 500. A row is checked when its folder is the text of the field (trimmed) and its environment ("Windows" when it has none) is the selected one.
  - a group of the route with `environment` (Windows backend) → its row ends with a mono chip with the environment, `title` "Environment: <name>". The same folder in two environments is two rows. A `stopped` group gives no row.
  - the route answers with no folder, fails or is not loaded yet → no "Recent" heading and no group. The dialog works without it.
- "Folders" → the same heading, then the list of the current folder: ".." first unless the listed folder has no parent (FolderRoute `parent: null`), then the subfolders. Each entry is a button, a card of ListStyles (`.list-card`) like a "Recent" row: same fill, border, radius, padding 6 × 10 px, 6 px apart, same hover. Gatekeeper decision, 2026-11-20, on the human's request: the two lists look alike in every theme. It is laid out as a "Recent" row, with `FolderIcon` (14 px, `--text-secondary`) in a 24 px `.vx-surface-3` square with 6 px radius in place of the Avatar, and no radio. It shows the name (`..` for the parent) and the full path it opens. The button is named by the name and described by the path.
- an unchecked row or entry under the pointer → the hover of ListStyles: `--role-hover`, `--role-border-strong` border, `--text-primary`.
- long names and paths wrap. They are never cut.
- while a folder lists → a ProgressIndicator "Loading…" under the "Folders" list.
- while the start runs → "Start Session" is busy (Dialog `primaryBusy`): Spinner, disabled, same name.

Actions:
- choosing an environment → the field empties and the listing of that environment's home loads (FolderRoute with `environment`; none for "Windows"). The first listing of a stopped distribution starts it: the user picked it.
- every listing on a Windows backend sends the selected environment (none for "Windows"); the environment of its answer (or "Windows" when it has none) becomes the selected one. So a typed `\\wsl.localhost\<d>\...` path lists inside `<d>` and selects it.
- choosing a "Recent" row (click, Space, arrow keys) → the field holds its folder at once, its environment ("Windows" when it has none) is selected and that row is checked. The folder becomes current as a subfolder click does: its listing loads.
- click on a subfolder or on ".." → that folder becomes current; the field and the list update.
- Enter in the path field, the field holds a folder other than the listed one → lists the typed folder.
- Enter in the path field, the field holds the listed folder → same as "Start Session".
- Enter on a "Recent" radio → same as "Start Session".
- "Start Session" → starts a session in the path of the field (StartSessionRoute), on a Windows backend with the selected `environment`. Success → `onStarted(id)`.
- "Cancel", "[Esc]" or Esc → `onCancel()`.

Focus:
- a new listing removes the folder button that had the focus → the focus moves to the first entry of the new list.

Errors (an ErrorMessage under the scrolling area, the dialog stays open):
- the folder does not exist → "The folder does not exist."
- the path is not absolute → "Enter an absolute path."
- the folder cannot be read → "The folder is not readable."
- the environment is not valid → "Choose an environment."
- any other failure of a listing → "Could not read the folder."
- any other failure of the start → "Could not start the session."

## Rules and invariants

- A failed start starts no session and does not call `onStarted`.
- "Start Session" is disabled while the start request runs.
- A path the user typed or chose under "Recent" is never replaced by a listing that started before.
- A recent folder that no longer exists stays in the field. Its listing shows "The folder does not exist.".
- The dialog sends `GET /api/past-sessions` once, on open, and on a Windows backend `GET /api/environments` once, on open. Their failures show no error.

## Dependencies

- Dialog, ProgressIndicator, ErrorMessage, IconSet (`FolderIcon`), ThemeTokens, ListStyles, WebEntry (module app)
- Avatar, `folderNameOf` (module sessions)
- FolderRoute
- PastSessionListRoute (module history)
- EnvironmentListRoute (module wsl), PagePlatform (module app)
- StartSessionRoute (module sessions)

## Requirements served

- `plan-claude_sessions_client/REQ-1`
- `plan-claude_sessions_client-ui_redesign/REQ-25`, `plan-claude_sessions_client-ui_redesign/REQ-26`, `plan-claude_sessions_client-ui_redesign/REQ-27`, `plan-claude_sessions_client-ui_redesign/REQ-29`, `plan-claude_sessions_client-ui_redesign/REQ-30`, `plan-claude_sessions_client-ui_redesign/REQ-31`, `plan-claude_sessions_client-ui_redesign/REQ-32`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-12`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-46`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-3`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-4`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-5`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-9`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-13`
- `plan-new_session_popup/REQ-1`, `plan-new_session_popup/REQ-2`, `plan-new_session_popup/REQ-3`, `plan-new_session_popup/REQ-4`, `plan-new_session_popup/REQ-5`, `plan-new_session_popup/REQ-6`, `plan-new_session_popup/REQ-7`
- `plan-windows_native/REQ-8`
- `plan-dark_blue_theme/REQ-44`, `plan-dark_blue_theme/REQ-45`, `plan-dark_blue_theme/REQ-46`, `plan-dark_blue_theme/REQ-47`, `plan-dark_blue_theme/REQ-49`
- `plan-windows_native/REQ-67`, `plan-windows_native/REQ-68`, `plan-windows_native/REQ-74`, `plan-windows_native/REQ-77`
