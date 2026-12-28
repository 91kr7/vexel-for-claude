---
batch: look-and-settings
feature: Themes, shared style, windows and Settings (foundation)
closed_req: [REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-7, REQ-20, REQ-21, REQ-82, REQ-83, REQ-85]
depends: []
---

# Batch — Themes, windows and Settings

Requirements → `.wall-e/plans/plan-unified_ui/requirements.md`. This is the foundation: the other batches stand on its colours, shapes and window frame. The page layout does not change here.

**The mock gives look and layout only.** The behaviour of every existing function stays as the module specs say. Never infer it from the script of the mock.

## Mock to open

File: `.wall-e/mockups/unified_ui/mock.html`. The table "What in the mock does not hold" of `.wall-e/analysis/unified_ui.md` outranks it. Take measures and colours from the mock file.

| For | Selectors and functions | Pictures |
|-----|-------------------------|----------|
| Colours | `.ui`, `.ui[data-theme=blue]`, `.ui[data-theme=light]` | `desktop-and-phone.png`, `desktop-light-menu.png` |
| Shared shapes | `.ib`, `.btn` and its variants, `.pill`, `.dot`, `.bar`, `.chip`, `.find`, `.field`, `.card`, `.li`, `.rr`, `kbd`, `.sww`, `.toast`, `.none` | `desktop-and-phone.png` |
| Windows and sheets | `.ov`, `.sheet`, `.sh`, `.sb`, `.sf`; the same names inside `@container app (max-width:600px)`; place of a small menu in function `over` | `desktop-resume.png`, `phone.png` |
| Plan usage | `.quota`, `.lim`, `.ov.pop`; markup in `V.usage` | `desktop-light-menu.png` for the place |
| Settings | `.sw`, `.tabs`, `.pane`, `.th`; markup in `V.settings` | `phone.png`, fourth screen |

The mock's Settings has sections and fields that differ from today's. Only their look counts.

## Decisions

- **Tokens.** Keep the token names of ThemeTokens and change their values. So a screen that a later batch rebuilds already has the new colours.
- **Contrast.** Where a mock colour fails AA, change its lightness by the smallest step that passes, as ThemeTokens does today. Check first the white text on `.btn.pri` and the muted text on every surface.
- **Terminal colours.** The background and the text come from `--term` and `--tx` of the mock. In Light, every ANSI colour, the selection and the search marks reach 4.5:1 on the new background, or 3:1 for an outline. In Dark and Dark Blue, the xterm.js palette stays.
- **Windows 11 look.** It keeps its font, corners and window buttons, and takes the colours of the active theme.
- **Close button.** The X of the mock takes the place of "[Esc]", with the same accessible name and the same action. It also takes the place of the "Close" footer of Settings.
- **Small confirmations.** The mock has none. They keep today's width, in the new frame.
- **Plan usage.** On the PC interface it does not block the page, as today. On the phone interface it is a sheet with the dark layer. It closes with its close button and Esc only.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/theme/tokens.css` | Give the three themes the colours of the mock, with the terminal, ANSI, search, status and preview tokens. Update the shape and shadow tokens. The window dots keep their values. | REQ-1, REQ-2, REQ-87 | — |
| INT-2 | modify | `src/web/theme/windows11.css` | Remove the colours of the look. Keep font, corners and window buttons on the new shapes. | REQ-3 | INT-1 |
| INT-3 | modify | `src/web/styles.css` | Give the shared classes (buttons, icon buttons, fields, chips, cards, rows, scrollbars, focus ring) the shapes of the mock. | REQ-6, REQ-88 | INT-1 |
| INT-4 | modify | `src/web/dialogs/Dialog.tsx`, `src/web/dialogs/WarningDialog.tsx`, `src/web/phone-layout.css` | New frame, header, footer and dark layer with no blur. On the phone interface the window is a sheet that rises from the bottom, with its handle. | REQ-4, REQ-5, REQ-18, REQ-19 | INT-3 |
| INT-5 | modify | `src/web/PlanUsageButton.tsx`, `src/web/plan-usage/PlanUsagePopover.tsx`, `src/web/plan-usage/PlanLimitRow.tsx` | Button in the style of `.quota` with an icon and no figure. View near the button on the PC interface, sheet on the phone interface. | REQ-20, REQ-21, REQ-18, REQ-19 | INT-4 |
| INT-6 | modify | `src/web/settings/SettingsDialog.tsx`, `src/web/settings/SettingsPane.tsx` | New window with the section menu of the mock. The rules that show each section stay, on both interfaces. | REQ-82, REQ-83, REQ-85 | INT-4 |
| INT-7 | modify | `src/web/settings/ThemeSection.tsx`, `src/web/settings/ChoiceCard.tsx`, `src/web/settings/LookSection.tsx` | Theme and look cards in the style of the mock, with the new preview colours. | REQ-1, REQ-3, REQ-83 | INT-6 |
| INT-8 | modify | the other sections in `src/web/settings/`, and the section of module processes | New look of rows, switches and fields. Every field, text, rule and error stays. | REQ-83, REQ-85 | INT-6 |
| INT-9 | modify | `src/web/feedback/`, `src/web/EmptyState.tsx`, `src/web/NeedsInputSnackbar.tsx`, `src/web/ShortMessageToast.tsx`, `src/web/newer-version/NewerVersionNotice.tsx`, `src/web/remote/UnreachableMessage.tsx` | Same style for empty, loading and error states, notices and toasts. | REQ-7 | INT-3 |
| INT-10 | modify | `src/server/remote/login-page/` (style only) | Login page in the new style. It still loads nothing from another site and shows no session data. | REQ-7 | INT-1 |

## What must stay

- Dialog: focus trap, focus back on close, Enter and Esc, stacked windows, the busy primary button, no close on a click outside, the window buttons above the dark layer, the drag area of the desktop window.
- Glass on tooltips and notices, and the soft fill of rows and fields inside the glass in Light.
- Settings: arrow keys in the section menu, "Restore All", key editing, "Refresh", certificate steps for iPhone and Android, test notification, update result with "View Release". Updates stays last.
- Remote access shows only in the local client. Notifications shows only in the desktop window. The window look shows on the phone too.
- The first paint in the saved theme and look, and the cross-fade of a theme change.

## Tests that change by design

- Exact colours, radii, sizes and shadows of the three themes and of the Windows 11 look (e.g. `cool-slate-light`, `dark-blue-theme`, `studio-dark`, `colours-type`, `shared-shapes`, `visual-language`, `windows-look`, `light-terminal`).
- Size and place of the windows, "[Esc]" text replaced by the X, no "Close" footer in Settings (e.g. `dialogs`, `board-dialogs`, `popup-size`, `settings-layout`, `settings-popup`).
- Look of the plan usage button and view (e.g. `plan-usage`, `popover-transitions`).

Checks of contrast, focus, glass and reduced motion keep their meaning. Only their expected values can change. Tests of the content and of the actions of Settings pass unchanged.

## Quality to check here

REQ-87 to REQ-93 on Settings, the confirmations, the plan usage view, the login page and the notices, on both interfaces.

## Human acceptance

### Scenario: the user changes theme in the new Settings window

- REQ → REQ-1, REQ-2, REQ-4, REQ-5, REQ-82
- Given → Vexel is open on the PC with a session on screen
- When → the user opens Settings and chooses "Light"
- Then → the page and the terminal take the Light colours of the mock, with the same fonts
- And → Settings is a glass window over a dark layer with no blur, with today's sections

### Scenario: the Windows 11 look keeps its own character

- REQ → REQ-3
- Given → Settings is open on Appearance, in the desktop app
- When → the user chooses "Windows 11"
- Then → the font, the corners and the window buttons are those of Windows 11

### Scenario: every section of Settings still works

- REQ → REQ-83
- Given → Settings is open on the PC, on "Shortcuts"
- When → the user changes the keys of a shortcut
- Then → the new keys work, as before

### Scenario: Settings on the phone

- REQ → REQ-85
- Given → the user is logged in from the phone, in portrait
- When → the user opens Settings
- Then → a sheet rises from the bottom with the same sections and fields as before

### Scenario: the user reads the plan usage

- REQ → REQ-20, REQ-21
- Given → the top bar shows the plan usage button with no figure
- When → the user presses it
- Then → the view shows each limit with its percentage, bar and reset time

### Scenario: the login page has the new style

- REQ → REQ-7
- Given → the user opens the public address on a phone and is not logged in
- When → the user sends a wrong password
- Then → the page and its error have the style of the rest of Vexel
