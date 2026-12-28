---
module: app
component: ListHiddenState
type: frontend hook
---

# ListHiddenState

**Purpose** → holds whether the user hid the list panel, and saves it in the browser.

## Contract

- `LIST_HIDDEN_KEY` → `'ai-client.list-hidden'`, the storage key.
- `useListHidden() → [hidden, setHidden]`
  - `hidden` in the first render → `true` only when the saved text is `"true"`. No value, any other text, or a storage that cannot be read → `false`.
  - `setHidden(hidden)` → `hidden` changes, and the key gets `"true"` or `"false"`. A storage that cannot be written → `hidden` still changes for this page.

## Rules and invariants

- It never reads or writes the list width (ListWidthStore).
- Each browser profile, and the desktop window, keeps its own choice. An open page does not follow a change made in another one.

## Requirements served

- `plan-joined_list/REQ-13`
