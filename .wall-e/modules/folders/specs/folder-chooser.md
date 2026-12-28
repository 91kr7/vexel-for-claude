---
module: folders
component: FolderChooser
type: UI component
---

# FolderChooser

**Purpose** → a modal dialog to choose the project folder of a new session and start it. Its look is `.sheet`, `.field` and `.rr` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Description:
- a Dialog with the title "New Claude Code Session" and the description "Choose the project where Claude Code starts.". Its form is named "Choose the Project Folder".
- in the body, from top to bottom: the description, the field "Working Directory Path", then one scrolling area with "Recent" and "Folders". Then the footer with "Cancel" and "Start Session" (primary action).
- the path field has the focus on open.

Size:
- the dialog has the size and the place of ResumeDialog (module history), in the same window and at every window size, also after a resize while it is open: width, height rule (cap, minimum, backdrop limit) and centred place.
- at the cap → the header, the field and the footer stay in view. Only the scrolling area scrolls, and it keeps at least 56 px. The last row always scrolls fully into view, above the footer.

Props:
- `onStarted(sessionId)` → called after the session started.
- `onCancel()` → called when the user closes the dialog.

Shows:
- the field → `.field`: the label "Working Directory Path" above, then the mono input, with the look of WebEntry (module app). No icon. The label is in `--text-muted`. It is the accessible name of the input. The input holds the current folder as a full absolute path.
- the scrolling area → under the field, 8 px between its parts. When the content is taller than the dialog allows, only this area scrolls. A shown scrollbar is as far from the right edge of the rows as the dialog edge is from their left edge (ListStyles `.list-scroll`, module app).
- "Recent" → the heading, 14 px in `--text-muted`, then a `radiogroup` named "Recent Projects", rows 8 px apart. One row per folder of PastSessionListRoute, in the order of the route, each folder once, no maximum.
  - a row → a card of ListStyles (`.list-card`): padding 10 × 12 px, 10 px gaps: the Avatar, then the folder name (14 px, weight 600) above its full path (mono 11.5 px, `--text-muted`), then an 18 px round radio, a ring in `--role-accent` when checked.
  - the radio is named by the folder name and described by the path.
  - checked row → the active card of ListStyles (`.list-active`). A row is checked when its folder is the text of the field (trimmed).
  - the route answers with no folder, fails or is not loaded yet → no "Recent" heading and no group. The dialog works without it.
- "Folders" → the same heading, then the list of the current folder: ".." first unless the current folder is `/`, then the subfolders. Each entry is a button, a card of ListStyles (`.list-card`) like a "Recent" row: same fill, border, radius, padding, gaps and hover. Gatekeeper decision, 2026-11-20, on the human's request: the two lists look alike in every theme. It is laid out as a "Recent" row, with `FolderIcon` (`--text-secondary`) in a neutral square of the size of the Avatar, in its place, and no radio. It shows the name (`..` for the parent) and the full path it opens. The button is named by the name and described by the path.
- an unchecked row or entry under the pointer → the hover of ListStyles: `--role-row-hover`, `--text-primary`.
- long names and paths wrap. They are never cut.
- while a folder lists → a ProgressIndicator "Loading…" under the "Folders" list.
- while the start runs → "Start Session" is busy (Dialog `primaryBusy`): Spinner, disabled, same name.

Actions:
- choosing a "Recent" row (click, Space, arrow keys) → the field holds its folder at once and that row is checked. The folder becomes current as a subfolder click does: its listing loads.
- click on a subfolder or on ".." → that folder becomes current; the field and the list update.
- Enter in the path field, the field holds a folder other than the listed one → lists the typed folder.
- Enter in the path field, the field holds the listed folder → same as "Start Session".
- Enter on a "Recent" radio → same as "Start Session".
- "Start Session" → starts a session in the path of the field (StartSessionRoute). Success → `onStarted(id)`.
- "Cancel", the close button or Esc → `onCancel()`.

Focus:
- a new listing removes the folder button that had the focus → the focus moves to the first entry of the new list.

Errors (an ErrorMessage under the scrolling area, the dialog stays open):
- the folder does not exist → "The folder does not exist."
- the path is not absolute → "Enter an absolute path."
- the folder cannot be read → "The folder is not readable."
- any other failure of a listing → "Could not read the folder."
- any other failure of the start → "Could not start the session."

## Rules and invariants

- A failed start starts no session and does not call `onStarted`.
- "Start Session" is disabled while the start request runs.
- A path the user typed or chose under "Recent" is never replaced by a listing that started before.
- A recent folder that no longer exists stays in the field. Its listing shows "The folder does not exist.".
- The dialog sends `GET /api/past-sessions` once, on open. Its failure shows no error.

## Dependencies

- Dialog, ProgressIndicator, ErrorMessage, IconSet (`FolderIcon`), ThemeTokens, ListStyles, WebEntry (module app)
- Avatar, `folderNameOf` (module sessions)
- FolderRoute
- PastSessionListRoute (module history)
- StartSessionRoute (module sessions)

## Requirements served

- `plan-claude_sessions_client/REQ-1`
- `plan-claude_sessions_client-ui_redesign/REQ-25`, `plan-claude_sessions_client-ui_redesign/REQ-26`, `plan-claude_sessions_client-ui_redesign/REQ-27`, `plan-claude_sessions_client-ui_redesign/REQ-29`, `plan-claude_sessions_client-ui_redesign/REQ-30`, `plan-claude_sessions_client-ui_redesign/REQ-31`, `plan-claude_sessions_client-ui_redesign/REQ-32`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-12`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-46`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-3`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-4`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-5`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-9`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-13`
- `plan-new_session_popup/REQ-1`, `plan-new_session_popup/REQ-2`, `plan-new_session_popup/REQ-3`, `plan-new_session_popup/REQ-4`, `plan-new_session_popup/REQ-5`, `plan-new_session_popup/REQ-6`, `plan-new_session_popup/REQ-7`
- `plan-dark_blue_theme/REQ-44`, `plan-dark_blue_theme/REQ-45`, `plan-dark_blue_theme/REQ-46`, `plan-dark_blue_theme/REQ-47`, `plan-dark_blue_theme/REQ-49`
- `plan-unified_ui/REQ-6`, `plan-unified_ui/REQ-18`, `plan-unified_ui/REQ-19`, `plan-unified_ui/REQ-77`, `plan-unified_ui/REQ-78`, `plan-unified_ui/REQ-87`, `plan-unified_ui/REQ-90`
