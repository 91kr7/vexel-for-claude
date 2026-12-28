---
module: app
component: Windows11Look
type: configuration
---

# Windows11Look

**Purpose** → the styles of the Windows 11 look: Segoe UI, 4 px and 8 px corners, and the Windows-style WindowButtons. They apply on top of the active set of ThemeTokens when the root carries `data-look="windows11"` (the mark of LookStore).

## Contract

- WebEntry loads it with the global styles, right after ThemeTokens.
- `--font-ui` → Segoe UI Variable Text, Segoe UI Variable, Segoe UI, Selawik, then `system-ui` and `sans-serif`.
- `--radius-control` 4 px, `--radius-overlay` 8 px. The shape tokens of ThemeTokens follow them:
  - `--radius-control` → pill, key, icon button, button, field, row.
  - `--radius-overlay` → choice card, card, popover, frame, sheet.
- `--caption-close` `#c42b1c`, `--caption-close-pressed` `#b3261a`. `--caption-hover` / `--caption-pressed` → white at 8 % / 5 % in Dark and Dark Blue, black at 5 % / 3 % in Light.
- the parts with a corner of their own (tooltips, logo mark, rail buttons, session cards, the label chip of the session header, the NavigationRail) take one of the two radii too.
- "Vexel" in the top bar → no negative letter spacing.
- `.caption-buttons`, `.caption-button`, `.caption-close`, `.caption-glyph` → the Windows-style WindowButtons, described in that spec.

## Rules and invariants

- Every colour is the one of the active theme: the look changes no colour token.
- With any other `data-look`, or none, nothing here applies.
- A theme change keeps the look.
- `--font-mono` and the terminal tokens do not change.
- No font file is bundled. Where Segoe UI is not installed (Linux by default), the next font of the list shows.
- The app reads no Windows accent colour and no wallpaper.

## Dependencies

- ThemeTokens, LookStore (the mark), WebEntry (loads it), WindowButtons (the caption classes), ListStyles

## Requirements served

- `plan-settings_dialog/REQ-57`, `plan-settings_dialog/REQ-60`
- `plan-dark_blue_theme/REQ-2`
- `plan-wsl_support/REQ-17`, `plan-wsl_support/REQ-25`, `plan-wsl_support/REQ-26`, `plan-wsl_support/REQ-27`, `plan-wsl_support/REQ-34`, `plan-wsl_support/REQ-36`, `plan-wsl_support/REQ-37`, `plan-wsl_support/REQ-38`
- `plan-dark_blue_theme/REQ-44`, `plan-dark_blue_theme/REQ-47`
- `plan-dark_blue_theme/REQ-36`
- `plan-cool_slate_light/REQ-11`, `plan-cool_slate_light/REQ-13`
- `plan-unified_ui/REQ-3`
- `plan-joined_list/REQ-3`
