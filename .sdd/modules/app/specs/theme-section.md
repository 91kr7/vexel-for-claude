---
module: app
component: ThemeSection
type: UI component
---

# ThemeSection

**Purpose** → the "Theme" section of the settings popup: a choice between the Light, Dark and Dark Blue themes.

## Contract

Props:
- `store` → optional ThemeStore. Default: the page store (`pageThemeStore()`).

Shows:
- a group named "Theme" (`fieldset` with its legend as heading) with three cards side by side, in this order: "Light", "Dark", "Dark Blue".
- each card is a radio named by its text. It shows a small preview of its theme (a thin bar, a list and a panel in fixed preview tokens: each card shows its own theme, whatever the active one), then its text, centred.
- each card (ChoiceCard, also used by LookSection) → one third of the width, `--radius-choice`, `--role-raised` fill, 1.5 px `--role-border-subtle` border.
- the card of the active theme is checked: `--role-accent` border and `--role-card-active` fill. It follows the store, also when the theme changes from elsewhere (e.g. Alt+A).

Actions:
- choosing a card that is not checked (click, Space, arrow keys) → `store.setTheme(<its theme>)` once. The theme applies to the whole page at once and is saved (ThemeStore).
- choosing the checked card → nothing.

Keyboard:
- the group is one Tab stop: the checked radio. Keyboard focus shows the focus ring of the page around the card.

## Dependencies

- ThemeStore (`useTheme`), ThemeTokens (preview tokens)

## Requirements served

- `plan-settings_dialog/REQ-12`, `plan-settings_dialog/REQ-14`, `plan-settings_dialog/REQ-15`, `plan-settings_dialog/REQ-57`
- `plan-dark_blue_theme/REQ-3`, `plan-dark_blue_theme/REQ-30`, `plan-dark_blue_theme/REQ-31`
- `plan-unified_ui/REQ-1`, `plan-unified_ui/REQ-83`
