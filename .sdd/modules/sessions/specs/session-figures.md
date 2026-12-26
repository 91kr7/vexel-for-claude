---
module: sessions
component: SessionFigures
type: UI component
---

# SessionFigures

**Purpose** → the figures of a session summary: context occupancy, total tokens and estimated cost, for the footer, the phone header and the phone menu.

## Contract

Props:
- `usage` → the `usage` of the session summary. Optional.

`SessionFigures` shows, in this order, 14 px apart, as plain text of the footer:
- with `usage.context` → the context figure: a bar 80 × 4 px on `--role-track`, filled up to `percent` % (kept between 0 and 100), then "<percent>% of <window>", e.g. "23% of 200k". `window` in short form (`shortTokens`), `percent` by `percentOf`.
  - fill → `--role-accent` at level `normal`, `--warning-fill` at `warning`, `--danger-fill` at `error` (`usageLevelOf`). The bar is decorative.
  - tooltip (`title`) → "Context: <used> / <window>".
- with `usage.tokens` → the tokens figure: "<total> tokens", e.g. "1.3M tokens". `total` = input + output + cacheWrite + cacheRead, in short form.
  - it is focusable with the keyboard (Tab).
  - hover or keyboard focus → a tooltip above the figure, aligned to its right edge: four rows "Input", "Output", "Cache write", "Cache read", each with its count in short form, on the popup glass (`.vx-popup-glass` of WebEntry, module app). The tooltip is the figure's description (`role="tooltip"`, `aria-describedby`).
  - pointer away and focus elsewhere → no tooltip.
- with `usage.cost` → the cost: the amount `costText(usage.cost.usd)`, with the tooltip (`title`) "Estimated cost at API list prices", the same as the list entry. "<$0.01" below one cent, "—" when there is no `usd`.
  - `usage.cost.incomplete` → the amber-400 word "incomplete" right after the amount. Its tooltip and accessible name: "Incomplete: the price of a model is unknown".
- a missing figure does not show: never "0%", "0 tokens" or "$0.00". No `usage` → nothing.

`ContextPill` (phone header) → "<percent>%" in a pill, `--accent-text` on `--role-accent-glow`; amber at `warning`, rose at `error`. Its accessible text starts with "Context". No `usage.context` → nothing.

`TokensAndCost` (phone menu) → "<total> · <cost>", e.g. "3.7M · $1.94", or the one that exists, with the same "incomplete" word.

## Rules and invariants

- The figures never wrap and are never cut. A narrow footer hides whole figures (SessionFooter).
- The tokens tooltip floats over the content: it never changes the height of the row that holds the figures.

## Dependencies

- usage format (`shortTokens`, `percentOf`, `usageLevelOf`, `costText`, `INCOMPLETE_COST_TEXT`)
- ThemeTokens, WebEntry (module app)

## Requirements served

- `plan-session_list_width/REQ-20`, `plan-session_list_width/REQ-23`, `plan-session_list_width/REQ-24`, `plan-session_list_width/REQ-26`, `plan-session_list_width/REQ-27`
- `plan-session_usage/REQ-2`, `plan-session_usage/REQ-8`, `plan-session_usage/REQ-9`, `plan-session_usage/REQ-11`, `plan-session_usage/REQ-13`, `plan-session_usage/REQ-18`
- `plan-session_usage/REQ-23`, `plan-session_usage/REQ-29`, `plan-session_usage/REQ-30`, `plan-session_usage/REQ-32`, `plan-session_usage/REQ-33`, `plan-session_usage/REQ-34`
- `plan-dark_blue_theme/REQ-12`, `plan-dark_blue_theme/REQ-13`, `plan-dark_blue_theme/REQ-14`
- `plan-popup_glass/REQ-1`, `plan-popup_glass/REQ-2`
- `plan-cool_slate_light/REQ-2`
- `plan-unified_ui/REQ-46`, `plan-unified_ui/REQ-50`, `plan-unified_ui/REQ-53`, `plan-unified_ui/REQ-87`
