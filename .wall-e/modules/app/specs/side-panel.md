---
module: app
component: SidePanel
type: UI component
---

# SidePanel

**Purpose** → the frame that Git and Subagents share: a panel beside the terminal on the PC, a sheet over the session in the phone layout. Its look comes from `.side`, `.sh`, `.sb` and `.sheet` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Props:
- `name` → the accessible name of the frame.
- `className` → class of the frame.
- `header` → the content of the header, before the close button.
- `onClose()` → optional. With it the header ends with the button "Close <name>".
- `children` → the content below the header. It fills the rest of the height.

Shows on the PC:
- a region (`section` with `aria-label`) at the right of the session content, on `--role-chrome`, with a 1 px `--role-border-subtle` left border.
- width → 44 % of the session content, at most 400 px. In a narrow session it does not go under 280 px or 60 % of the session, the smaller of the two, so both the panel and the terminal stay in view.
- the header → at least 48 px high, padding 10 px, 16 px at the left, a 1 px line below. The close button is an `.icon-button`, 32 × 32 px.

Shows in the phone layout (PhoneLayout):
- a sheet named `name` (role `dialog`, `aria-modal`), at the bottom of the visible height (VisibleHeight), full width and 90 % high, `--radius-sheet` top corners, the handle of Dialog, on the popup glass. The rest of the page is dimmed by `--color-backdrop`.
- the page behind keeps its size.
- the close button is 44 × 44 px. The bottom safe area stays free.

Actions:
- "Close <name>" → `onClose()`.
- phone layout → a tap on the dimmed page or Esc also calls `onClose()`. An Esc that the content handles itself stays there.

Focus:
- PC → the opening does not move the focus.
- phone layout → on open the sheet takes the focus. Tab and Shift+Tab stay inside it.
- on close, with the focus inside → it goes back to the element that had it before the opening, if that is still on the page.

Motion (MotionTokens):
- PC → it slides in from the right edge of the session content, which shrinks with it, and slides out on close. Its controls take clicks and keys from the first frame.
- phone layout → it rises from the bottom edge, and goes back down on close. The dim fades.
- leaving (`useLeaving()` of ExitPresence is `true`) → no pointer input, `aria-hidden`, not modal.
- reduced motion → no effect.

## Rules and invariants

- A change between the two layouts, e.g. a turn of the phone, keeps the content as it was: the open tab, file, commit or conversation.

## Dependencies

- Dialog (`keepFocusInside`), ExitPresence (`useLeaving`), IconSet, MotionTokens, PhoneLayout, ThemeTokens, WebEntry

## Requirements served

- `plan-unified_ui/REQ-57`, `plan-unified_ui/REQ-59`, `plan-unified_ui/REQ-87`, `plan-unified_ui/REQ-88`, `plan-unified_ui/REQ-89`, `plan-unified_ui/REQ-90`, `plan-unified_ui/REQ-91`, `plan-unified_ui/REQ-92`, `plan-unified_ui/REQ-93`
