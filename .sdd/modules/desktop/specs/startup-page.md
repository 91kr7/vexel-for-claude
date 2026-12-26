---
module: desktop
component: StartupPage
type: UI page
---

# StartupPage

**Purpose** → what the window shows before the client page: the wait for the backend, or the error when it cannot start.

## Contract

- `startupPageHtml(state) → string` → a complete HTML document.
- `startupPageUrl(state) → string` → the same document as a `data:text/html` URL.
- `state` → `{ kind: "loading" }` or `{ kind: "error", outputLines: string[] }`.

Description:
- a 44 px bar across the top, the height of the client top bar, then one centred column on the light background of the client. Title of the document: "Vexel for Claude".

Shows:
- both states → the top bar, in the light top bar colours (`#ffffff`, 1 px line `#d3dce8` at the bottom). It is a drag area (`-webkit-app-region: drag`): it moves the window, and a double click maximizes or restores it.
- both states → the three window buttons at the left of the bar, 20 px from the edge (the distance of the TopBar dots, module app) and centred in its height. Same look, symbols, names, rest glow, hover, press highlight and fades as the WindowButtons of the current look (module app), with the ThemeTokens values repeated: 14 px circles 9 px apart; fill, 0.5 px inset hairline and symbol red `#fa6e64`, `#c4241b`, `#9a0000`; yellow `#f9bb2c`, `#b0690a`, `#b03f00`; green `#62cc32`, `#23800a`, `#2a6a00`; the glow, rim, pressed, pressed glow, halo and pressed symbol shades of the `--window-*` ThemeTokens; shadow `rgb(0 0 0 / 0.1)`. Focus from the keyboard shows a 2 px `#2563eb` ring 2 px away. The group is not a drag area.
- at rest → the fill, the border, the rest glow (radial gradient at 50 % 80 % from the glow shade, to the fill at 55 %, to the rim at the edge) and the shadow `0 1px 1.5px` below; no symbol, no filter.
- pointer over the group → the three symbols of the dot glyphs (IconSet, module app) show: cross, minus, triangles. No glow, no filter.
- pressed with the pointer over the dot (`:active:hover`) → the `::before` layer becomes opaque (pressed glow to pressed fill, halo `0 0 3px 1px`), the dot grows with `scale(1.12)` above its neighbours, and the symbol takes the vivid pressed shade. No filter. Fade in 0.12 s; fade out 0.4 s on release or when the pointer leaves the dot while still down.
- inactive window → the group follows the window focus, as the WindowButtons of the current look: class `inactive` when `document.hasFocus()` is false at load and on window `blur`, removed on window `focus`. Inactive with the pointer away → flat grey dots, fill `#d4d4d4`, 0.5 px inset hairline `#b4b4b4` (the light `--window-inactive` tokens), no gradient, no shadow, no symbol. Pointer over the group → colours, rest glow, shadow, symbols and press highlight. Without the bridge too.
- loading → "Starting the backend…" with a rotating indicator.
- error → "The backend could not start." in the error colour. Below it, the output lines in a monospace block, one per row, in the order given.
- the output lines are shown as plain text: HTML in a line is never interpreted.

Actions (through `window.desktopBridge`, the DesktopBridge):
- red → `closeWindow()`. Yellow → `minimizeWindow()`. Green → `toggleMaximizeWindow()`.
- the green button asks `isWindowMaximized()` at load and follows `onWindowMaximizedChange`: maximized → name "Restore" and the triangles that point in; else "Maximize" and the triangles that point out.
- no bridge → the buttons show and do nothing.

## Rules and invariants

- English text. Always the client's light theme, whatever theme the client saved: canvas `#eef2f8`, text `#0f172a`, error `#be123c`, indicator in the accent `#2563eb` on a `#d3dce8` track. The other tones are light ThemeTokens values too. `color-scheme` is `light`.
- The page loads nothing: no network request. Its Content-Security-Policy allows inline styles and only the page's own inline script, by its SHA-256 hash. Any other script never runs.
- It does not import `src/web`.

## Dependencies

- DesktopBridge, as `window.desktopBridge`

## Requirements served

- `plan-desktop_app/REQ-7`
- `plan-light_theme/REQ-20`
- `plan-mac_title_bar/REQ-10`, `plan-mac_title_bar/REQ-23`
- `plan-ui_restyle/REQ-36`, `plan-ui_restyle/REQ-37`, `plan-ui_restyle/REQ-38`, `plan-ui_restyle/REQ-39`, `plan-ui_restyle/REQ-40`
- `plan-dark_blue_theme/REQ-6`, `plan-dark_blue_theme/REQ-8`
- `plan-cool_slate_light/REQ-9`, `plan-cool_slate_light/REQ-11`, `plan-cool_slate_light/REQ-12`
- `plan-golden_gate_dots/REQ-11`, `plan-golden_gate_dots/REQ-20`, `plan-golden_gate_dots/REQ-23`, `plan-golden_gate_dots/REQ-34`
- `plan-unified_ui/REQ-1`, `plan-unified_ui/REQ-7`
- `plan-unified_ui/REQ-10`
