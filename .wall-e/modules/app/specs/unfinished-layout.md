---
module: app
component: UnfinishedLayout
type: frontend function
---

# UnfinishedLayout

**Purpose** → says when a layout must not be measured yet, because the page is between two window sizes.

The styles take a new window size at once. The components take it from the events of the window, which can come a frame later. A phone that rotates shows the case: the PC styles are on, and the list panel has no width yet. The main area is then too narrow.

## Contract

- `unfinishedLayout() → Promise<void> | undefined`
  - `undefined` → the components already have the window size: the layout is finished.
  - a promise → the window has a new size with no `resize` event yet. It resolves in the next frame, when the layout is finished.

## Rules and invariants

- it never waits more than one frame, also when the browser sends no `resize` event.

## Requirements served

- `plan-android_install/REQ-5`
