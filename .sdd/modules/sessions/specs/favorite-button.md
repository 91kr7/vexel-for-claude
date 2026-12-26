---
module: sessions
component: FavoriteButton
type: UI component
---

# FavoriteButton

**Purpose** → the star button of a list entry that marks the session as favorite or removes the mark.

## Contract

Description:
- a bare star: a 20 px button with no background and no border, star icon 13 px; in the session list 32 px with a 15 px icon, 44 px in the phone layout. It has the look of ProjectFavoriteButton (module folders), from the shared star classes (`star-button`, with `marked` and `pop`). SessionList places it at the right end of the name row of the entry, beside the entry button, not inside it. ResumeDialog (module history) places it right after the label of each past session row. An error shows under the entry.

Props:
- `sessionId` → the id of the hosted or external session, or the Claude Code session id of a past session when `pastSession`.
- `favorite` → `true` when the session is marked. The star is filled when marked, an outline when not.
- `hidden` → `true` hides the button and its error. Optional, default `false`.
- `pastSession` → `true` sends the press to PastSessionFavoriteRoute (module history). Optional, default `false`.
- `onChanged(favorite)` → called with the new mark after a `2xx` answer. Optional.

Shows:
- accessible name and tooltip "Mark as Favorite", or "Remove Favorite" when `favorite`.
- marked → a filled star in the theme amber (`--amber-400`), always shown.
- not marked → an outline star in `--text-muted` at 70 % opacity, shown only while the pointer is over the entry, while the keyboard focus is visible on the entry or on a control of the entry, while the button has keyboard focus (full opacity), or while its request runs. Else it is hidden (opacity 0).
- marked and not marked differ by shape (filled or outline), not only by colour.
- hover → full opacity, amber colour, slightly larger. The focused button shows the focus ring.
- "pop" → a short scale-up with an amber glow (about 0.3 s). It plays once when `favorite` turns `true` after a press of this button that asked to mark. It never plays on mount, on unmark, after a failed request, or when the mark comes from elsewhere (e.g. another page). It does not play when the system asks for reduced motion.
- while a request runs → `aria-disabled="true"` and `aria-busy="true"`, and a click sends nothing more.
- an ErrorMessage "Could not change the favorite mark." under the entry after a failed request. A new press clears it.

Actions:
- press → `PUT /api/sessions/:id/favorite` with `{ favorite: !favorite }`. With `pastSession` → `PUT /api/past-sessions/:id/favorite`, same body.
  - any `2xx` answer → `onChanged(!favorite)` when given, else nothing more: in the session list the change reaches the entry through the `session` event.
  - any other answer, or a network error → the error above.
- Enter or Space on the focused button presses it.

## Rules and invariants

- The button does not change `favorite` by itself: the state comes from the props.
- It does not open the session and does not start a drag.

## Dependencies

- ErrorMessage, IconSet (`StarIcon`), WebEntry (shared star classes) (module app)
- FavoriteSessionRoute, PastSessionFavoriteRoute (module history)

## Requirements served

- `plan-favorite_session/REQ-1`, `plan-favorite_session/REQ-5`, `plan-favorite_session/REQ-12`, `plan-favorite_session/REQ-13`
- `plan-ui_restyle/REQ-30`, `plan-ui_restyle/REQ-33`
- `plan-resume_favorites/REQ-5`, `plan-resume_favorites/REQ-7`
- `plan-unified_ui/REQ-32`, `plan-unified_ui/REQ-89`
