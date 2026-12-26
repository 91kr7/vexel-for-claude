---
module: app
component: VisibleHeight
type: frontend service
---

# VisibleHeight

**Purpose** → gives the page the height that the on-screen keyboard leaves free. iOS does not shrink the page when the keyboard opens.

## Contract

- `useVisibleHeight(active)` → React hook. With `active` `true`:
  - `--visible-height` on the root element is the height of the visual viewport, in whole px. It follows each change: the keyboard opens or closes, the browser bars move, the phone rotates.
  - `data-keyboard` on the root element while the visible height is more than 120 px under the page height of the browser. Else the attribute is absent.
  - after a change of the height, a focused `input` scrolls into view inside its own scroll area.
  - when the browser moves the page up, the page goes back to its top.
  - the viewport meta has `viewport-fit=cover`, so the safe areas have a value and the page goes down to the edge of the screen. The rest of its value stays, the refusal of the zoom included.
- `active` `false`, or the component goes → the property and the attribute go, and the viewport meta has its first value again.
- no visual viewport in the browser → no property and no attribute.

## Rules and invariants

- A zoom that the browser forces, e.g. for accessibility, does not change the height and does not move the page.
- `active` `false` → the hook changes nothing on the page.

## Chrome on Android (checked on 2026-12-26)

- With `viewport-fit=cover` the page also covers the area of the gesture pill, and Chrome draws no bar of its own there. The pill stays over the page. The page keeps its controls free with the bottom safe area.

## Requirements served

- `plan-remote_access/REQ-41`, `plan-remote_access/REQ-42`, `plan-remote_access/REQ-45`
- `plan-unified_ui/REQ-97`
