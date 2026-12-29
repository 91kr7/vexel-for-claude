---
module: app
component: ThemeTokens
type: configuration
---

# ThemeTokens

**Purpose** → the shared CSS custom properties of the client: the Dark, Light and Dark Blue colour sets and the shapes of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

- The tokens are custom properties on `:root`. Every style of the client takes its colours from them.
- Three sets. The dark set is on `:root`. The light set overrides it when the root carries `data-theme="light"`, the Dark Blue set when it carries `data-theme="dark-blue"` (marks of ThemeStore). Any other mark, or none, gives the dark set.
- There is no `prefers-color-scheme` rule. The system theme changes nothing.

### Colours of the three sets

| Token | Mock name | Dark | Dark Blue | Light |
|-------|-----------|------|-----------|-------|
| `--bg-canvas` | bg | `#0b0e14` | `#0b1220` | `#eef2f8` |
| `--bg-surface-1` | surface | `#111620` | `#101a2e` | `#ffffff` |
| `--bg-surface-2` | up | `#171d29` | `#17243f` | `#f1f5fa` |
| `--bg-surface-3` | hover | `#1c2433` | `#1c2d4e` | `#e8eef7` |
| `--border-subtle`, `--border-strong` | line | `#232c3d` | `#243658` | `#d3dce8` |
| `--accent-text` (the accent as text) | | as `--accent-primary` | same | `#2361eb` (adjusted) |
| `--border-soft` | soft | white at 6 % | accent at 10 % | `#0f172a` at 8 % |
| `--text-primary` | tx | `#eef2f7` | as Dark | `#0f172a` |
| `--text-secondary` | tx2 | `#bcc7d6` | as Dark | `#334155` |
| `--text-muted` | mut | `#8796ad` | `#8a9cba` | `#5a667c` (adjusted) |
| `--accent-primary` | ac | `#58a6ff` | `#38bdf8` | `#2563eb` |
| `--accent-secondary` | ac2 | `#38bdf8` | as Dark | `#0284c7` |
| `--accent-glow` | tint | accent at 14 % | accent at 15 % | accent at 9 % |
| `--page-glow` (light at the top of the page) | glow | accent at 8 % | accent at 11 % | accent at 7 % |
| `--accent-border` / `--accent-selection` | | accent at 40 % / 30 % | same | same |
| `--on-accent` (text on an accent fill) | | `#06101d` | as Dark | `#ffffff` |
| `--role-card-active` | tint over surface | `#1b2a3f` | `#16324c` | `#ebf1fd` |
| `--emerald-400` (working) | ok | `#22c55e` | `#22c65e` (adjusted) | `#137337` (adjusted) |
| `--amber-400` (warning) | warn | `#f59e0b` | as Dark | `#a24a08` (adjusted) |
| `--rose-400` (danger) | bad | `#fb7185` | `--rose-400` `#fb7488` (adjusted) | `#be123c` |
| `--term-bg` | term | `#070a10` | `#060b16` | `#ffffff` |

- "Adjusted" → the mock colour fails 4.5:1. The value is the smallest lightness step that passes, with the same hue and saturation.
- Tints of a status colour: `-15` and `-20` are its soft fill, `-30` and `-40` its border (40 % of the text tone).
- `--orange-*` ("Interrupt") equal the `--amber-*` tokens of the same use. `--zinc-*` (idle, waiting, ended): text and dot in `--text-muted`, fill `--bg-surface-2`, border `--border-strong`.
- `--warning-fill`, `--danger-fill` → `--amber-400`, `--rose-400` of the set, for bars. They do not change on the popup glass.
- `--specular-top` is transparent: the mock has no top line.
- `--emerald-dot` → `--emerald-400`, `--zinc-dot` → `--zinc-400`.
- `--color-error` → `--rose-400`, `--color-focus-ring` → `--accent-primary`.
- `--color-backdrop` → black at 60 %; in Light `#0f172a` at 25 %.
- Fills with white text, the same in every set:
  - `--brand-fill` → 135° gradient from `#2563eb` to `#38bdf8`, for the logo mark and the "+" of the NavigationRail.
  - `--primary-fill` → 135° gradient from `#2563eb` to `#147cba` (the mock's `#1583c4`, adjusted). `--primary-fill-hover` starts at `#366fed`.
  - `--on-primary` → `#ffffff`.

### Terminal

- `--term-fg` is the main text colour of the set, `--term-cursor` the accent, `--term-selection` the accent at 30 % (20 % in Light). `--term-size` 12 px.
- Search tokens, in `#RRGGBB` form:

| Token | Dark | Dark Blue | Light |
|-------|------|-----------|-------|
| `--term-match-bg` | `#66450e` | `#664612` | `#fbd89d` |
| `--term-match-current-bg` | `#92400e` | `#92400e` | `#fcd34d` |
| `--term-match-current-border` | `#fcd34d` | `#fcd34d` | `#b45309` |

- Tool output block of external sessions: `--tool-output-bg` → `--role-canvas` (`#ffffff` in Light), `--tool-output-text` → `--text-secondary`, `--tool-output-line` → `--role-border-subtle`.
- ANSI tokens, set only in Light. Dark and Dark Blue keep the xterm.js palette:

| Colour | Token | Value | Bright token | Value |
|--------|-------|-------|--------------|-------|
| black | `--term-ansi-black` | `#0f172a` (strong text) | `--term-ansi-bright-black` | `#64748b` (muted text) |
| red | `--term-ansi-red` | `#b91c1c` | `--term-ansi-bright-red` | `#dc2626` |
| green | `--term-ansi-green` | `#15803d` | `--term-ansi-bright-green` | `#047857` |
| yellow | `--term-ansi-yellow` | `#b45309` | `--term-ansi-bright-yellow` | `#a16207` |
| blue | `--term-ansi-blue` | `#1d4ed8` (blue, links) | `--term-ansi-bright-blue` | `#2563eb` |
| magenta | `--term-ansi-magenta` | `#a21caf` | `--term-ansi-bright-magenta` | `#c026d3` |
| cyan | `--term-ansi-cyan` | `#0e7490` | `--term-ansi-bright-cyan` | `#0f766e` |
| white | `--term-ansi-white` | `#475569` (mid-grey) | `--term-ansi-bright-white` | `#5c6a7f` (mid-grey) |

### Role tokens

- One token per use. Each points to a level of the active set:

| Role token | Level |
|------------|-------|
| `--role-canvas` | `--bg-canvas` |
| `--role-chrome`, `--role-card`, `--role-list` | `--bg-surface-1` |
| `--role-raised`, `--role-pill`, `--role-row-hover` | `--bg-surface-2` |
| `--role-hover` | `--bg-surface-3` |
| `--role-track` | `--border-strong` |
| `--role-border-subtle`, `--role-border-strong` | the borders |
| `--role-accent`, `--role-accent-glow`, `--role-accent-border` | the accent |

- `--role-list` is `--role-canvas` in the phone layout.
- Light on the PC, on the card of the open session: `--role-card-active` → `#dbe6fd`, `--emerald-400` → `#0f682f`, `--amber-400` → `#934207`. The fill differs from the one of the other cards, and the texts keep 4.5:1 on it.
- Session card that needs input:
  - `--role-card-waiting` → `--amber-500` at 8 % over `--bg-surface-2`, in Light over `--bg-surface-1`.
  - `--role-card-waiting-border` → `--amber-500` at 60 % over `--border-subtle`.
  - `--request-pulse` → `--amber-500` at 65 %, the pulses of the card.
  - Light, PC and phone → `--amber-400` is `#934207` on the card.
- Popup glass: `--popup-glass-bg` → `--bg-surface-1` at 60 %, `--popup-glass-blur` → 8 px.
- `--waiting-glass-bg` → the popup glass of the NeedsInputSnackbar: `--amber-500` at 17 % over `--bg-surface-1`, then at 60 %.
- Light only, inside any `.vx-popup-glass`: `--bg-surface-2`, `--role-card`, `--role-raised` and `--field-bg` take `--popup-inner-fill` (white at 50 %), so cards, rows, fields and neutral buttons are a soft tint over the glass.
- Text tokens inside any `.vx-popup-glass`: the hue of the theme, with the lightness that the glass needs. Fills and outlines keep the colour of the set.

| Token | Dark | Dark Blue | Light |
|-------|------|-----------|-------|
| `--text-muted`, `--zinc-400` | `#99a6ba` | `#9aaac3` | `#343b48` |
| `--accent-text` | `#5da9ff` | `#38bdf8` | `#0d348a` |
| `--emerald-400` | `#25d565` | `#25d967` | `#0b4420` |
| `--amber-400`, `--orange-400` | `#f6a823` | `#f6ac2d` | `#602c05` |
| `--rose-400`, `--color-error` | `#fc8899` | `#fc8d9d` | `#770b25` |

- Native parts: `--scrollbar-thumb` → `--border-strong`, `--scrollbar-thumb-hover` → `--text-muted`, `--field-bg` → `--role-raised`, `--field-border` → `--role-border-strong`, `--field-focus-ring` → `--role-accent`.

### Shape tokens

| Token | Value | Use |
|-------|-------|-----|
| `--radius-pill` | 99 px | pills, chips, plan usage button |
| `--radius-key` | 6 px | keys, inline code |
| `--radius-icon-button` | 9 px | icon buttons, dense rows, menu items |
| `--radius-button` | 10 px | buttons |
| `--radius-field` | 11 px | fields |
| `--radius-row` | 12 px | list rows and settings rows |
| `--radius-choice` | 13 px | theme and look cards |
| `--radius-card` / `--radius-popover` | 14 px | cards / small floating panels |
| `--radius-frame` | 18 px | windows and notices |
| `--radius-sheet` | 22 px | top corners of a phone sheet |
| `--border-pill` | 1 px `--role-border-strong` | border of pills and buttons |
| `--shadow-frame` | `0 14px 36px`, black at 47 %; in Light `#0f172a` at 15 % | floating panels |
| `--shadow-window` | `0 30px 80px`, black at 60 % | windows and the plan usage view |
| `--shadow-card` | none | cards |

### Same in every set

- Theme preview, so each card of ThemeSection shows its own theme: `--preview-<theme>-canvas`, `-surface` and `-panel`. Light `#eef2f8`, `#ffffff`, `#cfe0ff`; Dark `#0b0e14`, `#1c2433`, `#111620`; Dark Blue `#0b1220`, `#243658`, `#101a2e`.
- `--font-ui` (Roboto Flex), `--font-mono` (Roboto Mono), `--focus-ring-width` and `--focus-ring-offset` (2 px).
- Window button tokens, the Golden Gate dots, the same in every set (fill, darker border shade, dark symbol shade):
  - red → `--window-close` `#fa6e64`, `--window-close-border` `#c4241b`, `--window-close-symbol` `#9a0000`
  - yellow → `--window-minimize` `#f9bb2c`, `--window-minimize-border` `#b0690a`, `--window-minimize-symbol` `#b03f00`
  - green → `--window-maximize` `#62cc32`, `--window-maximize-border` `#23800a`, `--window-maximize-symbol` `#2a6a00`
- Rest glow and press highlight of the dots, the same in every set: glow (light centre), rim (darker edge), pressed fill, pressed glow, halo, vivid pressed symbol:

  | Dot | `-glow` | `-rim` | `-pressed` | `-pressed-glow` | `-halo` | `-symbol-pressed` |
  |-----|---------|--------|------------|-----------------|---------|-------------------|
  | `--window-close-*` | `#fca39a` | `#e4554a` | `#ff9c90` | `#ffc4bc` | `rgb(255 120 110 / 0.55)` | `#d40000` |
  | `--window-minimize-*` | `#fdd862` | `#eaa21c` | `#fdf843` | `#fdfd78` | `rgb(250 230 60 / 0.6)` | `#ff5300` |
  | `--window-maximize-*` | `#a0e27a` | `#4cb522` | `#8eea5c` | `#c2f79e` | `rgb(120 220 80 / 0.55)` | `#1f9900` |

- Shadow below a dot at rest: `--window-shadow` `rgb(0 0 0 / 0.1)`.
- Grey dots of an inactive window: `--window-inactive` `#545459` and `--window-inactive-border` `#404045`; in Light `#d4d4d4` and `#b4b4b4`.
- Repository colours: `--repo-color-1` to `-6`, `#7dd3fc`, `#34d399`, `#fbbf24`, `#fb7185`, `#a3e635`, `#60a5fa`; in Light `#0369a1`, `#047857`, `#9a6700`, `#e11d48`, `#4d7c0f`, `#1d4ed8`.
- Avatar colours: `--avatar-color-1` to `-6`, `#38bdf8`, `#f59e0b`, `#22c55e`, `#c084fc`, `#fb7185`, `#a3b1c4` (mock `#94a3b8`, adjusted). The same in every set.

## Rules and invariants

- In each set, `--text-primary`, `--text-secondary` and `--text-muted` reach 4.5:1 on canvas, surfaces 1–3 and `--role-card-active`.
- In each set, the status text tones reach 4.5:1 on the same surfaces and on their own `-15` tint over them.
- `--accent-text` reaches 4.5:1 on the same surfaces. `--accent-primary` paints only fills, outlines and icons, and reaches 3:1.
- Inside `.vx-popup-glass` the text tokens reach 4.5:1 on the glass, and the status tones on their own `-15` tint over it too. This holds over every page surface, a primary button and dense terminal text, with and without the dark layer, and for a confirmation over a window.
- `--on-accent` on `--accent-primary`, and `--on-primary` on every point of `--primary-fill` and `--primary-fill-hover`, reach 4.5:1.
- `--term-fg` reaches 4.5:1 on `--term-bg`, on the selection and on both search marks. `--term-match-current-border` reaches 3:1 on `--term-bg`. In Light every ANSI token reaches 4.5:1 on `--term-bg`.
- Each `--window-*-symbol` reaches 3:1 on its own fill and on its own `-glow` shade. On the top bar, the fill of each dot reaches 6:1 in Dark and Dark Blue, and its border 3:1 in Light.
- `--font-ui` and `--font-mono` load the BundledFont files.

## Dependencies

- BundledFont

## Requirements served

- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-3`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-4`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-5`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-6`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-8`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-51`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-52`
- `plan-claude_sessions_client-ui_redesign/REQ-1`, `plan-claude_sessions_client-ui_redesign/REQ-3`
- `plan-mac_title_bar/REQ-22`, `plan-mac_title_bar/REQ-26`
- `plan-light_theme/REQ-6`, `plan-light_theme/REQ-7`, `plan-light_theme/REQ-8`, `plan-light_theme/REQ-9`, `plan-light_theme/REQ-10`, `plan-light_theme/REQ-12`, `plan-light_theme/REQ-13`, `plan-light_theme/REQ-14`, `plan-light_theme/REQ-15`, `plan-light_theme/REQ-16`
- `plan-terminal_addons/REQ-22`, `plan-terminal_addons/REQ-31`
- `plan-session_list_width/REQ-34`, `plan-session_list_width/REQ-35`
- `plan-ui_restyle/REQ-5`
- `plan-dark_blue_theme/REQ-1`, `plan-dark_blue_theme/REQ-2`, `plan-dark_blue_theme/REQ-3`, `plan-dark_blue_theme/REQ-5`
- `plan-dark_blue_theme/REQ-30`, `plan-dark_blue_theme/REQ-36`, `plan-dark_blue_theme/REQ-37`, `plan-dark_blue_theme/REQ-38`, `plan-dark_blue_theme/REQ-39`, `plan-dark_blue_theme/REQ-40`, `plan-dark_blue_theme/REQ-41`, `plan-dark_blue_theme/REQ-42`
- `plan-popup_glass/REQ-1`, `plan-popup_glass/REQ-2`, `plan-popup_glass/REQ-3`, `plan-popup_glass/REQ-4`, `plan-popup_glass/REQ-6`
- `plan-cool_slate_light/REQ-1`, `plan-cool_slate_light/REQ-2`, `plan-cool_slate_light/REQ-3`, `plan-cool_slate_light/REQ-4`, `plan-cool_slate_light/REQ-5`, `plan-cool_slate_light/REQ-6`, `plan-cool_slate_light/REQ-7`
- `plan-cool_slate_light/REQ-8`, `plan-cool_slate_light/REQ-10`, `plan-cool_slate_light/REQ-11`, `plan-cool_slate_light/REQ-13`, `plan-cool_slate_light/REQ-14`, `plan-cool_slate_light/REQ-15`, `plan-cool_slate_light/REQ-16`
- `plan-cool_slate_light/REQ-17` to `plan-cool_slate_light/REQ-22`, `plan-cool_slate_light/REQ-24`
- `plan-golden_gate_dots/REQ-1`, `plan-golden_gate_dots/REQ-5`, `plan-golden_gate_dots/REQ-9`, `plan-golden_gate_dots/REQ-16`, `plan-golden_gate_dots/REQ-19`, `plan-golden_gate_dots/REQ-25`, `plan-golden_gate_dots/REQ-26`, `plan-golden_gate_dots/REQ-27`, `plan-golden_gate_dots/REQ-29`, `plan-golden_gate_dots/REQ-30`
- `plan-unified_ui/REQ-1`, `plan-unified_ui/REQ-2`, `plan-unified_ui/REQ-4`, `plan-unified_ui/REQ-5`, `plan-unified_ui/REQ-87`
- `plan-joined_list/REQ-3`, `plan-joined_list/REQ-4`, `plan-joined_list/REQ-5`
- `plan-needs_input_signal/REQ-3`, `plan-needs_input_signal/REQ-8`, `plan-needs_input_signal/REQ-24`
