---
module: app
component: PhoneLayout
type: frontend service
---

# PhoneLayout

**Purpose** → the one rule that says when the phone layout is active, for the components and for the styles.

## Contract

- `PHONE_LAYOUT_QUERY` → `(max-width: 600px) and (pointer: coarse)`.
- `isPhoneLayout() → boolean` → whether the window matches the query now. No window or no `matchMedia` → `false`.
- `usePhoneLayout() → boolean` → React hook: the same value. The component renders again after each change. A server render gives `false`.
- the phone style sheet → every rule sits in one media block with the same query. Only the `vx-phone-*` keyframes sit outside it: only its rules use them, so they have no effect on the PC. It loads after WebEntry's styles, so it wins over them.

Styles of the lists in the phone layout: session cards keep their border, their surface and the state band of the PC, and the project rows stay in one framed card with lines.

Styles common to every screen in the phone layout:
- the page has the visible height (VisibleHeight) and no sideways scroll. From 320 px of width, no element of the main flow goes past the right edge.
- every text field has 16 px text, the hidden field of the terminal included, so iOS does not zoom the page.
- neither a double tap nor the zoom gesture enlarges the page (WebEntry). On the terminal the browser takes no gesture at all: SessionView scrolls it.
- a tap opens no tooltip: the tooltips of the rail, of the footer figures and of the terminal links never show.
- the buttons that need a hover on the PC (favorite, rename, resume, dismiss) always show.
- every window (Dialog) is a sheet that rises from the bottom.
- an `.icon-button` is 44 px square and a field 44 px high. "Clear Search" of a search bar is 44 px square too.
- the safe areas of the iPhone stay free: the top one above the page, the bottom one under the entries of the navigation bar, the session view and the dialogs. The surface of the navigation bar covers it. With the on-screen keyboard open the bottom one is 0.

## Rules and invariants

- A window with a mouse as main pointer never gets the phone layout, whatever its width.
- A touch window wider than 600 px, e.g. a phone in landscape, has the layout of the PC.
- The query is written twice: in the constant and in the style sheet. The two must stay the same.

## Requirements served

- `plan-remote_access/REQ-41`, `plan-remote_access/REQ-42`, `plan-remote_access/REQ-44`, `plan-remote_access/REQ-45`
- `plan-unified_ui/REQ-18`, `plan-unified_ui/REQ-19`, `plan-unified_ui/REQ-88`
- `plan-unified_ui/REQ-13`, `plan-unified_ui/REQ-17`, `plan-unified_ui/REQ-90`, `plan-unified_ui/REQ-91`
- `plan-unified_ui/REQ-46`, `plan-unified_ui/REQ-50`, `plan-unified_ui/REQ-89`
- `plan-unified_ui/REQ-97`
- `plan-joined_list/REQ-15`
- `plan-needs_input_signal/REQ-1`
