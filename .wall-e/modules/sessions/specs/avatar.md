---
module: sessions
component: Avatar
type: UI component
---

# Avatar

**Purpose** → the project badge of the project rows and of the windows: the folder initials in a coloured square, as `.av` of `.wall-e/mockups/unified_ui/mock.html`. Also the folder-name helpers.

## Contract

Props:
- `folder` → the project folder, full path.

Shows:
- one decorative element (`aria-hidden="true"`) with the class `avatar`: a 32 px square, `--radius-icon-button`, the initials (`initialsOf`) in 11 px weight 700. In the folder headings of the ResumeDialog it is 26 px, 8 px radius, 10 px text.
- one colour of the six `--avatar-color-*` (ThemeTokens): fill at 15 %, border at 32 %, initials in the full colour. In Light the initials are the colour mixed with `--text-primary`.

Functions:
- `avatarColor(folder) → string` → the colour token of the folder path. The same path always gives the same one, in every place and after a reload.
- `folderNameOf(folder) → string` → the last non-empty segment of the path (`/home/u/web-dashboard/` → `web-dashboard`). A path with no segment gives the path itself.
- `initialsOf(folder) → string` → from the folder name: words split on `-`, `_` and spaces, empty words dropped.
  - two or more words → the first letter of the first two words.
  - one word → its first two letters.
  - no word → empty text.
  - always upper case. Letters are whole characters, also outside ASCII.
  - examples: `web-dashboard` → `WD`, `infra_terraform` → `IT`, `docs site` → `DS`, `billing` → `BI`, `x` → `X`.

## Rules and invariants

- The colour depends on the folder path only, not on a state. Two projects can share a colour: the initials and the name tell them apart.
- The initials reach 4.5:1 in every theme, on a card, on an active row and on the popup glass.
- The avatar adds nothing to the accessible name of its container.

## Dependencies

- ThemeTokens (module app)

## Requirements served

- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-4`
- `plan-unified_ui/REQ-6`, `plan-unified_ui/REQ-39`, `plan-unified_ui/REQ-87`
