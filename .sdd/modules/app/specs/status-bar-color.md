---
module: app
component: StatusBarColor
type: frontend hook
---

# StatusBarColor

**Purpose** → tells Chrome on Android the colour of the top of the screen, so the status bar has the same colour.

## Contract

- `useStatusBarColor(view)` → React hook, used once, by AppLayout. `view` is what shows at the top of the page:
  - `list` → the TopBar.
  - `session` → the SessionHeader of the open session.
- effect: the `theme-color` meta of the page gets the colour seen there, as an opaque `rgb(r, g, b)`. A translucent surface is mixed with the surfaces behind it.
- it follows each change of `view`, of the theme and of the look. No reload.
- WebEntry gives the meta its first value, before the first paint.
- the meta counts only with touch as main pointer. On a PC the page declares no colour.

## Rules and invariants

- a sheet, its dark layer, a notice or a message does not change the colour.
- the colours are read from the page. ThemeTokens is their only source here.
- it reads the computed forms `rgb(…)`, `rgba(…)` and `color(srgb …)`. A colour in another form, no opaque colour, or no meta on the page → nothing changes.
- the soft light of the page behind the TopBar is left out: it moves a channel by about 1 %.

## Chrome on Android (checked on 2026-12-26)

- `theme-color` takes plain colours, with no transparency.
- a change of the meta reaches the status bar of an open installed app at once (Chromium source: the web app activity observes the theme colour of its tab).
- an installed app may use bright colours, also when Android is in dark mode. A browser page may not: there Chrome keeps its own colour.
- Chrome takes dark or light clock and icons from the contrast of the colour.

## Dependencies

- WebEntry (the meta and its first value), ThemeStore, LookStore, TopBar
- SessionHeader (module sessions)

## Requirements served

- `plan-unified_ui/REQ-94`, `plan-unified_ui/REQ-95`
