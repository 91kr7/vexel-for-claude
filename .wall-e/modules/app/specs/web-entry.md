---
module: app
component: WebEntry
type: UI entry point
---

# WebEntry

**Purpose** → the HTML page, the script that mounts the React app, and the global styles with the shared classes of the mock.

## Contract

- the page has `lang="en"` and the title "Vexel for Claude".
- `color-scheme` on `:root` follows the active theme: `light` when the root carries `data-theme="light"`, `dark` in Dark and Dark Blue. Scrollbars and native controls render in the active theme, whatever the system theme.
- before the first paint, an inline script in the head, before the styles, reads `localStorage` key `ai-client.theme` (ThemeStore `THEME_KEY`):
  - value `light`, `dark` or `dark-blue` → that theme. A valid saved theme always wins.
  - anything else, missing, or storage not reachable → `dark-blue`, the first-start theme.
  - effect: `data-theme` on the root carries that theme; the `color-scheme` meta is `light` for Light, `dark` for Dark and Dark Blue. The page never paints another theme first.
- the same script reads `localStorage` key `ai-client.look` (LookStore `LOOK_KEY`):
  - value `vexel` or `windows11` → that look.
  - anything else, missing, or storage not reachable → `vexel`.
  - effect: `data-look` on the root carries that look. The page never paints the other look first.
- the same script gives the `theme-color` meta the colour of the TopBar in the active theme, as one opaque colour per theme. Then StatusBarColor keeps it. The meta has the media query `(pointer: coarse)`, so a PC browser ignores it.
  - these three colours are the only copy outside ThemeTokens: no style is loaded yet. A change of `--bg-glass` or `--bg-canvas` changes them too.
- the viewport meta refuses the zoom gesture (`user-scalable=no`). PC browsers ignore it.
- with touch as main pointer, at every width → the page takes the scroll gestures in both directions, and no zoom gesture or double-tap zoom. With a mouse as main pointer nothing changes.
- the `color-scheme` meta is `dark` in the HTML file, so a first start shows no light flash. It only applies before the styles load: the `:root` value overrides it.
- the script renders AppLayout in `#root`, with the global styles. The global styles load ThemeTokens, then Windows11Look.
- body → `--bg-canvas` background, `--text-primary` text, Roboto Flex 14 px, line height 1.5.
- selected text → `--accent-selection` background.
- scrollbars → 5 px, transparent track, `--scrollbar-thumb` thumb with full rounding, `--scrollbar-thumb-hover` on hover. Browsers without `::-webkit-scrollbar` get `scrollbar-width: thin` in the thumb colour.
- the element with the keyboard focus, when focused from the keyboard, shows a 2 px `--accent-primary` ring 2 px away. A control at the edge of a list that scrolls shows the ring inside its own edge, so the list does not cut it. In Dark Blue, an active entry with an accent border (session entry, session card, ListStyles card or row) shows the ring 4 px inside its edge, so a gap keeps it apart from the border.
- buttons have no look of their own until a class gives one. A disabled button is dimmed to 55 % and shows the not-allowed cursor.
- `.icon` → 16 px, no fill, stroke in the text colour, width 2, round caps and joins.

Mock classes, the same as the `<style>` block of the mock:

| Class | Look |
|-------|------|
| `.vx-surface-1` / `-2` | `--role-chrome` / `--role-raised`, 1 px `--role-border-subtle` border |
| `.vx-glass` | `--bg-glass`, 14 px backdrop blur, 1 px `--border-strong` border and `0 12px 32px -8px` black at 35 % |
| `.vx-popup-glass` | the popup glass: `--popup-glass-bg` background and a `--popup-glass-blur` backdrop blur, nothing else. Without backdrop blur the background stays at 60 %. In Light, the raised, card and field fills of its content take `--popup-inner-fill` (ThemeTokens). On the Dialog frame the glass and the border sit on a layer behind the content, so a blur inside the frame also sees the page; it looks the same |
| `.kbd-badge` | mono 12 px, padding 2 × 7 px, `--radius-key`, `--role-chrome`, `--border-pill`, `--accent-text` |

Client classes, with the shapes of `.wall-e/mockups/unified_ui/mock.html`:

| Class | Look |
|-------|-------------------|
| `.section-label` | mono 10 px, uppercase, letter spacing 0.05em, `--text-muted` ("Orchestrated Sessions") |
| `.mono-chip` | pill in mono 11 px, padding 2 × 8 px, `--radius-pill`, `--role-pill`, no visible border, `--text-muted` |
| `.button-neutral` | 36 px high, padding 0 × 14 px, `--radius-button`, 13.5 px weight 500, 14 px icon, `--role-raised`, `--border-pill`, `--text-primary`; hover → `--role-hover` |
| `.button-primary` | the same shape, weight 600, `--primary-fill`, `--on-primary` text, no border; hover → `--primary-fill-hover` |
| `.button-danger` | the same shape: rose-500 at 15 % fill, rose-400 text, 1 px `--rose-500-30` border; hover → border in the text colour |
| `.button-attn` | `.button-danger` in amber |
| `.button-interrupt` | `.button-danger` in the warning colours. "Interrupt" of SessionView |
| `.icon-button` | 32 px square, `--radius-icon-button`, 17 px icon in `--text-secondary`, no fill; hover → `--role-hover` and `--text-primary`. 44 px in the phone layout |
| `.status-pill` | 11 px weight 600, padding 2 × 8 px, `--radius-pill`, tint and text of the state, no border |
| `.state-dot` | 7 px; the dot of a working session pulses, any other is still |
| `.progress-bar` | 4 px high, full rounding, `--role-track` |
| `.field`, `.field-label`, `.field-input` | label 14 px `--text-muted`, 6 px above the input. Input 38 px high (44 in the phone layout), mono 12.5 px, padding 0 × 12 px, `--radius-field`, `--field-bg`, 1 px `--field-border` border; on focus the border becomes `--role-accent` with a 1 px `--field-focus-ring` ring around it |

- the font is Roboto Mono wherever the mock uses JetBrains Mono, and Roboto Flex wherever it uses Plus Jakarta Sans or Instrument Serif. Where the mock asks mono 600 or 700, the client uses 500.
- with `prefers-reduced-motion: reduce`, the spinner and the progress bar do not move, no style change has a transition, and the motion durations (MotionTokens) are 0 ms.

- the phone styles of PhoneLayout load after the global styles.

## Rules and invariants

- No style loads a file from another server. The Tailwind CDN and the Google fonts of the mock are not used.
- The Material 3 type classes (`.label-l`, `.body-m`, …), `.brand`, `.btn`, `.chip` and `.mono` no longer exist.

## Dependencies

- AppLayout
- ThemeTokens
- ThemeStore (takes over the first mark)
- LookStore (takes over the first look mark), Windows11Look
- StatusBarColor (takes over the `theme-color` meta)
- BundledFont
- MotionTokens
- PhoneLayout

## Requirements served

- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-2`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-3`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-4`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-7`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-9`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-10`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-11`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-12`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-32`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-46`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-47`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-52`
- `plan-claude_sessions_client/REQ-1`, `plan-claude_sessions_client-ui_redesign/REQ-1`
- `plan-light_theme/REQ-11`, `plan-light_theme/REQ-13`, `plan-light_theme/REQ-18`, `plan-light_theme/REQ-19`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-10`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-11`
- `plan-session_list_width/REQ-32`, `plan-session_list_width/REQ-34`, `plan-session_list_width/REQ-35`, `plan-session_list_width/REQ-36`
- `plan-wsl_support/REQ-17`, `plan-wsl_support/REQ-23`, `plan-wsl_support/REQ-24`, `plan-wsl_support/REQ-34`
- `plan-dark_blue_theme/REQ-1`, `plan-dark_blue_theme/REQ-3`, `plan-dark_blue_theme/REQ-4`
- `plan-dark_blue_theme/REQ-32`, `plan-dark_blue_theme/REQ-33`, `plan-dark_blue_theme/REQ-35`, `plan-dark_blue_theme/REQ-40`, `plan-dark_blue_theme/REQ-42`
- `plan-ui_transitions/REQ-25`, `plan-ui_transitions/REQ-30`
- `plan-popup_glass/REQ-1`, `plan-popup_glass/REQ-2`, `plan-popup_glass/REQ-5`, `plan-popup_glass/REQ-7`
- `plan-remote_access/REQ-41`
- `plan-unified_ui/REQ-2`, `plan-unified_ui/REQ-4`, `plan-unified_ui/REQ-6`, `plan-unified_ui/REQ-88`
- `plan-unified_ui/REQ-94`, `plan-unified_ui/REQ-95`, `plan-unified_ui/REQ-97`
