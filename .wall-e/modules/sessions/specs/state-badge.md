---
module: sessions
component: StateBadge
type: UI component
---

# StateBadge

**Purpose** → the state of one session as a coloured dot, a pill with the name alone or a pill with a dot (`.dot` and `.pill` of `.wall-e/mockups/unified_ui/mock.html`).

## Contract

Props:
- `state` → `working`, `needs_input`, `idle` or `ended`.
- `variant` → `dot`, `inline` (default) or `chip`.

| `state` | Name | Colour | Dot pulses |
|---------|------|--------|-----------|
| `working` | "Running" | emerald | yes |
| `needs_input` | "Needs Input" | amber | no |
| `idle` | "Idle" | zinc | no |
| `ended` | "Ended" | zinc | no |

"Colour" is the 400 tone for the dot and the text, the `-15` tint of ThemeTokens for a fill.

Shows:
- `dot` → a decorative round 7 px dot (`aria-hidden`) in the colour. When the table says so it pulses: a ring of the colour grows around it and fades out, again and again.
- `inline` → the `.status-pill` with the name in the colour. No dot: the caller shows the dot apart.
- `chip` → an inline pill: the `.status-pill` of WebEntry (module app), no border, the name in the colour, after a 6 px dot.
- `StateDot({ state })` → the dot alone, exported.

## Rules and invariants

- The name is never cut and never wraps.
- Every variant but `dot` shows the name, so the state is readable without colour. The `dot` variant is used only next to a text that names the state.
- With `prefers-reduced-motion: reduce` the dot does not pulse.

## Dependencies

- ThemeTokens, WebEntry (module app)

## Requirements served

- `plan-claude_sessions_client-ui_redesign/REQ-12`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-8`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-9`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-11`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-31`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-2`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-13`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-15`
- `plan-dark_blue_theme/REQ-23`, `plan-dark_blue_theme/REQ-24`
