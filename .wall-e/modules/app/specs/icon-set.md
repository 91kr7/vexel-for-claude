---
module: app
component: IconSet
type: UI component
---

# IconSet

**Purpose** → the Lucide icons of the client, as local React SVG components.

## Contract

Shows:
- one inline SVG with the class `icon`, 16 px unless its container sets another size, drawn in the current text colour.

Components and where the client uses them today:
- `PlusIcon` → "New Session" in the top bar and the EmptyState, "New Claude Code Session" in the rail, "Larger text" in the TerminalZoomControls
- `MinusIcon` → "Smaller text" in the TerminalZoomControls
- `PanelLeftCloseIcon` (drawn as in the mock) → "Hide the list"
- `HistoryIcon` → "Resume Session" in the EmptyState, "Resume" in the rail, "Resume session" in a very narrow footer, the empty state of the ResumeDialog
- `SquareTerminalIcon` → the tile of an empty AreaState
- `LogInIcon` → "Resume Here"
- `LogOutIcon` (Lucide "log-out") → "Log Out" in the rail and in the SettingsDialog
- `LoaderCircleIcon`, rotating → the ProgressIndicator and its Spinner
- `CircleXIcon` → the ErrorMessage and the tile of an error AreaState
- `TerminalIcon` → "Sessions" in the rail, the pill "Running in a terminal" of the ResumeDialog
- `LockIcon` → the "Read-only" chip of the external view
- `ArrowDownIcon` → the "N new messages" button
- `ArrowUpIcon` (Lucide "arrow-up") → "Send" of the MessageField (module sessions)
- `ArrowLeftIcon` (Lucide "arrow-left") → "Back" of the SubagentConversation (module activity)
- `TriangleAlertIcon` → the amber banner of a WarningDialog (RunningElsewhereWarning)
- `FolderIcon` → the "Folders" rows of the FolderChooser
- `SearchIcon` → the search bar of the ResumeDialog, "Search" of the SessionView, the TerminalSearchBox
- `XIcon` → "Clear Search" in the search bar of the ResumeDialog, "Close search" in the TerminalSearchBox
- `ChevronUpIcon`, `ChevronDownIcon` → "Previous match" and "Next match" in the TerminalSearchBox
- `DotCloseGlyph`, `DotMinimizeGlyph`, `DotMaximizeGlyph`, `DotRestoreGlyph` → the red, yellow and green WindowButtons dots in the current look. Drawn for the client after the Golden Gate symbols, on an 8 × 8 grid, class `dot-glyph` instead of `icon`: a cross and a minus with a 1.75 line and round ends; two filled right triangles on the diagonal, with their right angles at the outer corners (maximize, they point out) or at the centre (restore, they point in)
- `CaptionMinimizeGlyph`, `CaptionMaximizeGlyph`, `CaptionRestoreGlyph`, `CaptionCloseGlyph` → the WindowButtons in the Windows 11 look. Drawn for the client on a 10 × 10 grid with a 1 px line, class `caption-glyph` instead of `icon`
- `GaugeIcon` → the PlanUsageButton
- `SettingsIcon` (two sliders, drawn by `.wall-e/mockups/unified_ui/mock.html`) → the SettingsButton
- `GitBranchIcon` → the GitExplorerButton, "Git changes" of the SessionMenu
- `RotateCwIcon` (Lucide "rotate-cw", path of `.wall-e/mockups/unified_ui/mock.html`) → the ReloadButton (module remote)
- `RefreshCwIcon` → "Refresh" in the GitExplorerPanel (module git)
- `NetworkIcon` (path of `.wall-e/mockups/unified_ui/mock.html`) → the TurnPanelButton (module activity) and the SessionMenu (module sessions)
- `EllipsisIcon` (path of the same mock) → "More actions" of the SessionMenu, "Actions for <project>" of the ProjectMenu
- `StopIcon` (a filled square, same mock) → "Interrupt" of the SessionView and "Terminate session" of the SessionMenu
- `PencilIcon` → "Rename" of a list entry, "Change Keys" of a ShortcutsSection row
- `RotateCcwIcon` (Lucide "rotate-ccw") → "Restore Default" of a ShortcutsSection row
- `SunIcon`, `MoonIcon`, `MoonStarIcon` → the "Light", "Dark" and "Dark Blue" cards of ThemeSection; `MacWindowIcon`, `WindowsLogoIcon` → the "macOS" and "Windows 11" cards of LookSection
- `MacWindowIcon` and `WindowsLogoIcon` are drawn for the client, not Lucide icons: a window with three dots, and four rounded squares.
- `CheckIcon` → the mark of the active card in ThemeSection and LookSection
- `StarIcon` → "Mark as Favorite" and "Remove Favorite" of a list entry (FavoriteButton) and of a project (ProjectFavoriteButton, ProjectMenu), and the FavoriteIndicator. It has a filled variant (`filled`): the SVG has the class `icon-filled` and its computed `fill` is `currentColor`; the other icons keep `fill: none`
- `ClockIcon` (Lucide "clock") → the stall signal of a list entry (SessionList, module sessions)
- no user since the unified UI → `CirclePauseIcon`, `ListTreeIcon`
- no user since the Golden Gate dots → `Maximize2Icon`, `Minimize2Icon`
- no user since the dark Studio restyle → `FolderPlusIcon`, `CircleStopIcon`, `PowerIcon`, `CircleAlertIcon`, `CircleOffIcon`, `CircleMinusIcon`, `WrenchIcon`, `ChevronRightIcon`, and `SparkIcon` (the ember four-point star, mock artwork and not a Lucide icon: a filled shape with the class `spark`, painted with `currentColor`)

## Rules and invariants

- Each icon is decorative: `aria-hidden="true"` and not focusable. It never changes the accessible name of the button that holds it.
- The SVG is inline, so an icon makes no network request.
- Only the icons the client uses are added to the set. A new icon is copied from the same Lucide version (except the look, dot and caption glyphs above, drawn for the client), cited in `THIRD-PARTY-NOTICES.md`. When a board of `.wall-e/mockups/vexel-material3/` draws the icon, its path data comes from the board.
- The Lucide licence file sits next to the components.

## Requirements served

- `plan-claude_sessions_client-ui_redesign/REQ-1`
- `plan-claude_sessions_client-ui_redesign/REQ-6`
- `plan-claude_sessions_client-ui_redesign/REQ-7`
- `plan-claude_sessions_client-ui_redesign/REQ-9`
- `plan-claude_sessions_client-ui_redesign/REQ-30`
- `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-20`
- `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-37`, `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-39`, `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-40`, `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-41`
- `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-44`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search/REQ-9`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search/REQ-17`
- `plan-light_theme/REQ-2`
- `plan-mac_title_bar/REQ-19`, `plan-mac_title_bar/REQ-21`
- `plan-terminal_addons/REQ-25`, `plan-terminal_addons/REQ-35`
- `plan-usage_limits/REQ-1`
- `plan-git_explorer/REQ-1`, `plan-git_explorer/REQ-24`
- `plan-favorite_session/REQ-3`, `plan-favorite_session/REQ-4`, `plan-favorite_session/REQ-11`
- `plan-wsl_support/REQ-19`, `plan-wsl_support/REQ-28`
- `plan-settings_dialog/REQ-1`, `plan-settings_dialog/REQ-24`, `plan-settings_dialog/REQ-57`, `plan-settings_dialog/REQ-58`
- `plan-session_activity/REQ-24`, `plan-session_activity/REQ-27`, `plan-session_activity/REQ-54`
- `plan-golden_gate_dots/REQ-4`, `plan-golden_gate_dots/REQ-6`
- `plan-unified_ui/REQ-8`, `plan-unified_ui/REQ-16`
- `plan-unified_ui/REQ-45`, `plan-unified_ui/REQ-46`
- `plan-joined_list/REQ-6`
