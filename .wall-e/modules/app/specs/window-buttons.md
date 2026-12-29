---
module: app
component: WindowButtons
type: UI component
---

# WindowButtons

**Purpose** → the window buttons of the desktop window: the red, yellow and green round buttons (macOS buttons) in the current look, the Windows-style buttons in the Windows 11 look. They close the window to the tray, minimize it, and maximize or restore it.

## Contract

Props:
- `look` → `'vexel'` or `'windows11'` (LookStore `Look`). Default: `'vexel'`.

Current look shows (the Golden Gate dots of `.wall-e/mockups/golden_gate_dots/reference.png`):
- a row of three 14 px circles, 9 px apart, in this order: red, yellow, green. 2 px of extra space before the red one and 8 px after the green one.
- each dot, by its tokens (ThemeTokens):

  | Dot | Fill | Border | Glow | Rim | Symbol |
  |-----|------|--------|------|-----|--------|
  | red (close) | `--window-close` | `--window-close-border` | `--window-close-glow` | `--window-close-rim` | `--window-close-symbol` |
  | yellow (minimize) | `--window-minimize` | `--window-minimize-border` | `--window-minimize-glow` | `--window-minimize-rim` | `--window-minimize-symbol` |
  | green (maximize) | `--window-maximize` | `--window-maximize-border` | `--window-maximize-glow` | `--window-maximize-rim` | `--window-maximize-symbol` |

  Press tokens, per dot `<dot>` = `close`, `minimize`, `maximize`: `--window-<dot>-pressed` (fill), `--window-<dot>-pressed-glow`, `--window-<dot>-halo`, `--window-<dot>-symbol-pressed`.

- at rest → the rest glow of `.wall-e/mockups/golden_gate_dots/rest-glow.png`: over the fill, a radial gradient centred at 50 % 80 % (bottom centre), from the glow shade, to the fill at 55 %, to the rim shade at the edge; a 0.5 px hairline (an inset `box-shadow`, not a CSS border, which Chromium draws as 1 px) in the darker shade; a faint soft shadow below (`0 1px 1.5px` `--window-shadow`). No symbol, no filter.
- each button holds an 8 px symbol in its own symbol shade:
  - red → a cross (`DotCloseGlyph`). Yellow → a minus (`DotMinimizeGlyph`).
  - green, window not maximized → two filled triangles that point out (`DotMaximizeGlyph`). Maximized → two filled triangles that point in (`DotRestoreGlyph`).
- pointer over the group, gaps included → all three symbols are visible.
- pointer away from the group → the symbols are hidden. Keyboard focus does not show them.
- hovered button → no glow and no filter: it looks as at rest, plus the symbols.
- pressed with the pointer over it (`:active:hover`) → the press highlight of `.wall-e/mockups/golden_gate_dots/press-frames.png`:
  - a layer over the dot (`::before`, border included) becomes opaque: a radial gradient from the pressed glow (bottom centre) to the pressed fill at 70 %, with a halo `0 0 3px 1px` in the halo shade.
  - the button grows with `transform: scale(1.12)` and is drawn above its neighbours (`z-index: 1`); the other dots and the logo keep their place.
  - the symbol takes the vivid pressed shade, drawn above the layer.
  - no filter.
- fades → fade in on press in 0.12 s (opacity of the layer, transform, symbol colour). Fade out in 0.4 s on release, and when the pointer leaves the dot while the button is still down. A release away from the dot is no click: no action.

Current look, inactive window:
- the group follows the window focus: `document.hasFocus()` at mount, then the `focus` and `blur` events of `window`. While the window has no focus the group carries the class `inactive`; `focus` removes it.
- inactive, pointer away from the group → the three dots are flat grey: fill `--window-inactive`, 0.5 px inset hairline `--window-inactive-border`, no gradient, no shadow, no symbol.
- inactive, pointer over the group → the dots show their colours, rest glow, shadow and symbols, and a press shows the highlight, as in an active window.
- window focused again → the dots get their colours back.

Windows 11 look shows:
- a row of three buttons, in this order: minimize, maximize or restore, close. Each is 46 px wide and as high as the top bar (44 px), with no gap and no radius. The row ends flush with the right edge of the window at every window width, and never shrinks. It looks like the top bar over the page, its glass and the `--page-glow` light included, so no edge shows between the two. It is opaque: nothing shows through it.
- each button holds a 10 px glyph with a 1 px line in `--text-primary`, always visible: a line (minimize), a square (maximize), two overlapping squares (restore, when maximized), a cross (close).
- hover → `--caption-hover` background. Pressed → `--caption-pressed`.
- close: hover → `--caption-close` background and a white glyph. Pressed → `--caption-close-pressed`.

Actions:
- red, or close → `closeWindow()`. Yellow, or minimize → `minimizeWindow()`. Green, or maximize/restore → `toggleMaximizeWindow()` (useDesktopBridge).
- a click does not take the focus: the focus stays where it was.

Accessible names:
- "Close", "Minimize", and "Maximize" or "Restore" by the window state (`useWindowMaximized`), in both looks.

Keyboard:
- the three are buttons in the Tab order. Enter and Space act as a click. Focus from the keyboard shows the focus ring of the page (`:focus-visible`), drawn inside the button in the Windows 11 look.

## Rules and invariants

- The group is never a drag area (`-webkit-app-region: no-drag`), also in the gaps between the buttons.
- The group sits above the dialog backdrop (z-index 120, above 100 and 110): visible and clickable while a dialog is open.
- Current look: all the dot shades (fill, border, glow, rim, press, halo, symbols, shadow) are the same in every theme. Each symbol has at least 3:1 contrast on its fill and on its glow shade.
- Current look: the grey of an inactive window follows the theme and stays visible on the top bar in Light, Dark and Dark Blue.
- Windows 11 look: the window focus changes nothing.
- Current look: one look on every platform (macOS, Ubuntu, WSL): no platform branch.
- Current look styles never reach the Windows 11 buttons: these keep their own look.
- Windows 11 look: the glyph and hover colours follow the theme. The close red is the same in both.

## Dependencies

- useDesktopBridge (`closeWindow`, `minimizeWindow`, `toggleMaximizeWindow`, `useWindowMaximized`)
- IconSet (`DotCloseGlyph`, `DotMinimizeGlyph`, `DotMaximizeGlyph`, `DotRestoreGlyph`, `CaptionMinimizeGlyph`, `CaptionMaximizeGlyph`, `CaptionRestoreGlyph`, `CaptionCloseGlyph`), ThemeTokens, Windows11Look

## Requirements served

- `plan-mac_title_bar/REQ-15`, `plan-mac_title_bar/REQ-16`, `plan-mac_title_bar/REQ-17`, `plan-mac_title_bar/REQ-18`, `plan-mac_title_bar/REQ-19`, `plan-mac_title_bar/REQ-20`, `plan-mac_title_bar/REQ-21`, `plan-mac_title_bar/REQ-22`, `plan-mac_title_bar/REQ-24`, `plan-mac_title_bar/REQ-26`, `plan-mac_title_bar/REQ-27`, `plan-mac_title_bar/REQ-28`
- `plan-wsl_support/REQ-28`, `plan-wsl_support/REQ-29`, `plan-wsl_support/REQ-30`, `plan-wsl_support/REQ-31`, `plan-wsl_support/REQ-34`, `plan-wsl_support/REQ-39`, `plan-wsl_support/REQ-40`
- `plan-ui_restyle/REQ-4`, `plan-ui_restyle/REQ-5`, `plan-ui_restyle/REQ-6`, `plan-ui_restyle/REQ-7`, `plan-ui_restyle/REQ-8`, `plan-ui_restyle/REQ-9`, `plan-ui_restyle/REQ-10`, `plan-ui_restyle/REQ-11`
- `plan-dark_blue_theme/REQ-7`, `plan-dark_blue_theme/REQ-8`
- `plan-golden_gate_dots/REQ-1`, `plan-golden_gate_dots/REQ-3`, `plan-golden_gate_dots/REQ-4`, `plan-golden_gate_dots/REQ-5`, `plan-golden_gate_dots/REQ-6`, `plan-golden_gate_dots/REQ-7`, `plan-golden_gate_dots/REQ-9`, `plan-golden_gate_dots/REQ-10`, `plan-golden_gate_dots/REQ-12`, `plan-golden_gate_dots/REQ-13`, `plan-golden_gate_dots/REQ-14`, `plan-golden_gate_dots/REQ-15`, `plan-golden_gate_dots/REQ-16`, `plan-golden_gate_dots/REQ-17`, `plan-golden_gate_dots/REQ-18`, `plan-golden_gate_dots/REQ-19`, `plan-golden_gate_dots/REQ-21`, `plan-golden_gate_dots/REQ-22`, `plan-golden_gate_dots/REQ-25`, `plan-golden_gate_dots/REQ-26`, `plan-golden_gate_dots/REQ-27`, `plan-golden_gate_dots/REQ-28`, `plan-golden_gate_dots/REQ-29`, `plan-golden_gate_dots/REQ-30`, `plan-golden_gate_dots/REQ-31`, `plan-golden_gate_dots/REQ-32`, `plan-golden_gate_dots/REQ-33`
- `plan-unified_ui/REQ-3`, `plan-unified_ui/REQ-10`
