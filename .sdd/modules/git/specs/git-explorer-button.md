---
module: git
component: GitExplorerButton
type: UI component
---

# GitExplorerButton

**Purpose** → the session header icon button that opens and closes the git explorer panel.

## Contract

Props:
- `lookup` → the state of useRepositoryLookup.
- `open` → whether the panel is open.
- `onToggle()` → called on each click.

Shows:
- nothing while `lookup` is `loading` or `none`.
- with `repositories` (at least one) or `error` → an `.icon-button` with the `git-branch` icon, as "Search" of the header: accessible name "Git Explorer", tooltip "Git Explorer", the global focus ring on keyboard focus.
- `aria-expanded` follows `open`. While open, the button has the accent glow, line and colour.
- `hasGitExplorer(lookup)` → whether the button shows. The phone layout uses it for "Git changes" of the SessionMenu.

Actions:
- click → `onToggle()`.
- the phone layout has no such button: "Git changes" of the SessionMenu opens the panel.

## Rules and invariants

- With `error` the button stays, so the panel can show the git message (`plan-git_explorer/REQ-6`).

## Dependencies

- useRepositoryLookup
- IconSet (module app)

## Requirements served

- `plan-git_explorer/REQ-3`
- `plan-multi_repo_workspace/REQ-5`, `plan-multi_repo_workspace/REQ-6`
- `plan-unified_ui/REQ-45`, `plan-unified_ui/REQ-50`
- `plan-unified_ui/REQ-60`
