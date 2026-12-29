---
module: sessions
component: SessionList
type: UI component
---

# SessionList

**Purpose** → the grouped entries of every hosted and external session, in the look of `.rows` and `.card` of `.wall-e/mockups/unified_ui/mock.html`. A filter can narrow them.

## Contract

Description:
- a vertical, scrolling column inside the list panel of AppLayout, 8 px between its blocks. It is not a landmark: the list panel carries the label "Session List".

Props:
- `sessions` → the list from LiveSessionStore.
- `openSessionId` → the session shown in the open-session area, or `null`.
- `onOpen(id)` → opens a session.
- `status` → the load status from LiveSessionStore: `loading`, `ready` or `error`. Default `ready`.
- `requests` → the requests that arrived since the page loaded, from RequestFollower. Default: none.
- `filter` → the SessionFilter of the page. Default `all`.
- `order` → the order of the sessions inside each group, from SessionOrderStore. Default: no order, so each group is in latest-activity order.
- `onReorder(sessionId, groupId, index)` → moves a session to place `index` (0-based) of its group, as SessionOrderStore `move`. Optional.
- `onResumed(id)` → a session was resumed from an ended entry; `id` is the new hosted session. Optional.
- `listHidden` → the list is hidden: it shows no entry, and only the shortcut commands below stay. Default `false`.
- `onHiddenError(message)` → gets the error of a shortcut `resume` or `dismiss` while `listHidden`. Optional.

Shows:
- `loading` → a compact AreaState `loading` "Loading…" in place of the entries.
- `error` → a compact AreaState `error` "Connection to the server lost. Reload the page." (rose tile) above the entries. The entries already received stay.
- `ready`, no session → a compact AreaState `empty` "No sessions.". With `error` and no session, only the error block shows.
- sessions, but none in the filter → a compact AreaState `empty` "No sessions here.".
- a filter → only its sessions (`matchesFilter`), in their groups and in the same order. A group with none goes. A card whose name is in edit stays until the edit ends.
- the groups of `groupSessions` with `order`, in its order. Each group is a level-2 heading with the group title (12 px, weight 600, `--text-muted`), 8 px above a list with one item per session. Cards are 8 px apart.

Card (every entry): `--radius-card` corners, a 1 px `--role-border-subtle` border, the `--role-raised` surface, 12 px of room around its rows (17 px at the left, for the band), 7 px between them. So every session stands out from the list, open or not. The pill of a neutral state (idle, ended) takes `--bg-surface-1`, to stand out from the card.
- hover → the border takes a tint of the accent, and the surface does not change. Open → `--role-card-active` and a `--role-accent` border, also under the pointer. Keyboard focus → the focus ring inside its edge.
- phone layout → the `--role-card` surface, and `--role-row-hover` on hover with the same border. The band, the amber card and the pulses are the same as on the PC.

State band, on the left edge of every card, inside its border, in the look of "PROPOSAL 1" of `.wall-e/mockups/needs_input_signal/mock.html`:

| State | Band |
|-------|------|
| `working` | 4 px, emerald, with a soft glow |
| `needs_input` | 6 px, amber, with a soft glow |
| `idle`, `ended` | 4 px, neutral |

- it follows the state at once. It is under the content and the focus ring, and covers neither.
- the needs-input card has one band, on the block.

Amber card ("PROPOSAL 2" of the same mock) → a card in `needs_input`, hosted or external, that is not open: `--role-card-waiting` surface and `--role-card-waiting-border` border.
- hover → a full amber border, twice as thick, on the same surface. Keyboard focus → the focus ring, as on every card.
- open → the open surface and the accent border, with the amber band.

Pulses → a new request of `requests` plays three amber pulses around its card, 1.1 s each (`--motion-pulse-cycle`), then the card is still.
- they play only when the card is on screen at the arrival and the session is not open. Otherwise they do not play later.
- each request plays them once. A second request of the same session plays them again from the start.
- they end at once when the session opens or no longer needs input, or when the card leaves the page. They do not come back with it.
- a refresh, a change of order, filter, list or theme never starts them again. The requests already in `requests` when the list mounts play none.
- they change no size and no scroll. Clicks, keys, drags, the focus and the list effects work as at rest.
- reduced motion → none.

Rows of a card, from the top. A card is a button with the class `session-entry`:

| Row | Content | Shows |
|-----|---------|-------|
| name | StateBadge `dot`, folder name (14 px, weight 600, tooltip: the full path), StateBadge `inline`, the chip "External", the star at the right end | the chip only on an external session that needs input |
| label | the label (12.5 px, tooltip: the full label), "Rename" at the right end | always |
| latest text | "<subagentType>: " in weight 600 when present, the text, " · " and the ElapsedTime since `at` when present. Tooltip: prefix and text | `liveActivity.atWork` with a `latestText`, in a state other than `needs_input` and `ended` |
| tool | "<name>: <argument>", or "<name>", then "+<others>" when `others` > 0. Tooltip: the whole line | state `working` with a `runningTool` |
| no activity | ClockIcon and `stallText(now - lastEventAt, waitingFor)`, in amber. Tooltip: the whole text | `liveActivity.atWork`, from 5 minutes after a valid `lastEventAt`, in a state other than `needs_input` and `ended` |
| moving bar | ProgressBar | hosted and `working` |
| figures | context bar, context percentage, estimated cost, and at the right end the RelativeTime of the last activity | always; with no usage, only the time |

- latest text → mono 12 px, two lines at most, cut with an ellipsis. Its time is never cut.
- tool, no activity and figures → mono 11.5 px. The two texts stay on one line, cut with an ellipsis. "+<others>" is never cut.
- the no-activity row uses the shared timer of ElapsedTime (`useNow`): it shows at 5 minutes and its time counts up. A new `lastEventAt` less than 5 minutes old hides it at once.
- context → only when the summary has `usage.context`: "<percent>%" by `percentOf`, after a 52 px bar (decorative) filled by the same percentage. Colours by `usageLevelOf`: `normal` → muted text and accent fill, `warning` → amber, `error` → rose. No `usage.context` → neither, never "0%". Every state shows it, ended included.
- estimated cost → only when the summary has `usage.cost`: `costText(usage.cost.usd)`, e.g. "$1.27", "<$0.01", or "—" with no `usd`. Tooltip: "Estimated cost at API list prices". Every state shows it, ended included.
  - `usage.cost.incomplete` → an amber "*" right after, with the tooltip and the accessible name "Incomplete: the price of a model is unknown".

Entry variants:

| Entry | Classes | Differences |
|-------|---------|-------------|
| open | — | `aria-current="true"` |
| ended | `ended` | quieter name and label; EndedEntryActions in the last row |
| external | `external` | no moving bar, the same card as every other entry |
| external, `needs_input` | `external needs-input` | the request box in place of the label: "Permission for **<tool>**", or the label when `waitingTool` is not known; no "Reply" |

Hosted needs-input card: a block with the class `session-card`. It holds the button (`session-entry needs-input`, with the name and label rows), then:
- the request box → "<RequestText> · <time>", e.g. "Claude has a question · Just now". `<time>` is the RelativeTime of the last activity. The box describes the card button (`aria-describedby`).
- the last row → the figures with no time, only when the summary has `usage.context` or `usage.cost`, and "Reply" at the right end (`.button-primary`, 30 px high, scaled to 95 % while pressed).
- a click anywhere on the card opens the session.

The request box is mono 12 px, amber on `--amber-500-15`, 8 px radius.
- its text wraps on three lines at most, then is cut with an ellipsis.
- the time follows a text that leaves it room on the same line. Otherwise it has a line of its own, under the text. It is never cut.

Width, at every list panel width from 180 to 480 px:
- the folder name is cut with an ellipsis before the state name. The state name, the percentage, the cost and the time are never cut.
- a narrow card puts the state name (and the "External" chip) under the folder name, and "Reply" under the figures. An external card that needs input does the first at 316 px too.
- figures and time that do not fit on one row → the time goes under the figures.
- the "Resume" and "Dismiss" of an ended card never cover a figure, and the card keeps its height when they show.

In the phone layout, the star, "Rename", "Resume", "Dismiss" and "Reply" have a touch area 44 px high, and no two areas overlap.

Session star (every entry, rows and the needs-input card, in every group):
- FavoriteButton, "Remove Favorite" when the entry has `favorite: true`. It sits at the right end of the name row, in its own room, in a row and in the needs-input card. It is a sibling of the entry button, never inside it.
- the star never meets "Rename", which is under it on the label row.
- a marked entry shows the filled star always; an unmarked entry shows the outline star only on hover or visible keyboard focus (FavoriteButton). The entry keeps its place and its group.
- Tab order of a row: entry, FavoriteButton, EndedEntryActions, "Rename". Of the needs-input card: entry, FavoriteButton, "Reply", "Rename".
- it is hidden with "Rename" during a rename. Its error shows under the entry; in the needs-input card, at the bottom of the card.

"Rename" (every entry, rows and the needs-input card):
- a 24 px square icon button (pencil icon, 14 px), with the accessible name and the tooltip "Rename". It sits beside the entry button, not inside it, after the EndedEntryActions in the tab order.
- place → the right end of the label row, under the star. The label row always keeps room for it: a longer label is cut before it. During the edit that room goes to the editor.
- hidden (opacity 0) until the pointer is over the entry or the focus inside the entry is visible from the keyboard. Hover → `--role-track` and `--text-primary`. The focused button shows the focus ring.
- pressed → the entry shows SessionNameEditor in place of its label on the label row. Only one entry edits at a time. The other parts of the entry stay.
- during the edit → the entry is no longer a button: a click on it opens nothing and it cannot be dragged. "Rename" is hidden.
- the edit ends with Enter or Esc → the label comes back and the focus goes to "Rename". It ends with a blur → the label comes back and the focus stays where the user put it.

Actions:
- click on an entry row → `onOpen(id)`. Ended and external sessions too.
- click anywhere on the hosted needs-input card → `onOpen(id)`, once.
- "Reply" → `onOpen(id)`, once.
- "Resume" and "Dismiss" of an ended entry, hosted or external → EndedEntryActions. A resume calls `onResumed(id)` with the new session id. They do not call `onOpen`.
- "Mark as Favorite" and "Remove Favorite" → FavoriteButton. They do not call `onOpen` or `onReorder`.
- "Rename" → opens the name editor of the entry (above). It does not call `onOpen` or `onReorder`.
- shortcut command `rename` (ShortcutChannel), only when the list has the entry of `openSessionId` → opens the name editor of that entry, as "Rename" does. The entry scrolls into view and the focus is in the "Session Name" field. When that entry already edits, nothing changes. Another entry that was editing ends its edit.
  - the filter hides that entry, or `listHidden` → the RenameSessionDialog opens instead.
- shortcut commands `resume` and `dismiss` when the filter hides the ended open entry → an EndedEntryActions with no buttons runs them, with the same warning. Its error shows at the top of the list. With `listHidden` the same runs, and the error goes to `onHiddenError`.
- EndedEntryActions of an ended entry get `open` → `true` only for the entry of `openSessionId`.
- with the filter `all`, every entry, row or card, is draggable with the mouse. With another filter none is. A click with no drag still opens the session.
- drag over an entry of the dragged session's own group → the upper half of the entry means "before it", the lower half means "after it".
- drop on an entry of the own group → `onReorder(id, group, index)` once. `index` is the place the session takes in the group without it:

```
slot  = index of the entry under the pointer, +1 on its lower half
index = slot - 1  if slot is after the session's current place
        slot      otherwise
```

  A drop on the session's own entry, or on the half next to it, gives its current place.
- drop elsewhere inside the own group (its heading, the gaps between its entries) → the landing place of the line shown, if one shows.
- drop anywhere else (another group, the gap between groups, outside the list) → no `onReorder`.
- the own group is the group of the session when the drag started. If a live update moves the session to another group during the drag, the drag ends for the list: the line and the dimming disappear, also if the session later comes back, and the drop calls no `onReorder`.

Motion (ListCascade, ListPresence, module app):
- first appearance of the entries (the first render after `loading`, or each mount, e.g. when the Sessions view shows) → the entries enter in cascade, in display order, through ListCascade. Focus, clicks and keys work during the cascade.
- after the first appearance, a new entry, hosted or external → slides in from the left (class `is-entering`, `--motion-duration-enter`).
- a removed entry (e.g. "Dismiss") → stays in its place and fades out (class `is-leaving`, `--motion-duration-exit`), then is gone. While it leaves it is inert and hidden from assistive technology: it takes no click, no focus and cannot be dragged. The other entries keep their keys and focus.
- live refreshes, group moves, drag reorders and a change of filter play nothing.
- a dragged entry plays no list effect: its drag dimming shows at once, also during the cascade.
- during the cascade, any change of the shown order or groups (new, removed, moved or reordered entry) ends the cascade at once: every entry shows in full, and a moved entry never plays the cascade again.
- a leaving entry counts for no drag rule: it is not a drop target, it takes no slot or line, and the slot, `index` and the "own group" are computed on the other entries only. A drop during a fade lands where it would land with no effect.
- with reduced motion → no cascade, no slide and no fade: entries show and go at once.

Drag feedback (the mock has no drag state):
- while the pointer is over an entry of the own group → a 2 px `--accent-primary` line, as wide as the entries, in the middle of the 8 px gap at the landing place: above the entry for "before", below it for "after".
- the dragged entry → dimmed to 40 % opacity while it is in the own group.
- no line over another group, over the gap between groups, or outside the list.
- drop, end of the drag, or the session leaving its own group → the line and the dimming disappear.

## Rules and invariants

- No entry text wraps, except the latest text and the request box.
- A filter never changes the saved order, and never closes the open session.
- The list scrolls with ListStyles `.list-scroll` (module app): a shown scrollbar is as far from the right edge of the cards as the panel edge is from their left edge. The scrollbar stays clear of the resize handle of the panel.
- Only `working` entries show a tool line.
- The stall signal changes nothing that `groupSessions` or `orderSessions` read: the entry keeps its state, its group and its place.
- Every text on an amber card reaches 4.5:1 in the three themes and in both looks.
- Only the open session's button has `aria-current="true"`.
- Only the entries of ended sessions, hosted or external, show "Dismiss" or "Resume". Working, needs-input and idle entries, hosted or external, show neither.
- Every entry, hosted or external, in any state, has "Rename".
- Every entry, hosted or external, in any state, has the favorite button.
- Marking or unmarking never moves an entry or changes its group.
- Renaming never moves an entry: the order comes from `order` and the last activity, not from the label.
- The needs-input entries are the most visible of the list: amber, first group.
- An external entry is told apart without colour: its group heading, and the "External" chip when it needs input. Its card is the same as every other one.
- The state of an entry is readable without colour: its name is always shown.
- The existing star pop and status-dot pulse stay as they are.

## Assumptions

- Progress bar on hosted entries only (gatekeeper decision of the previous plan).
- The state names and the group titles keep their capital letters ("Needs Input", "In Other Terminals"), as in the header of the open session. The mock writes them in sentence case.

## Dependencies

- groupSessions, SessionOrderStore (`SessionOrder`), usage format (`percentOf`, `usageLevelOf`, `costText`, `INCOMPLETE_COST_TEXT`), StateBadge, RelativeTime, ProgressBar, Avatar (`folderNameOf`), EndedEntryActions, SessionNameEditor, RenameSessionDialog, FavoriteButton, SessionFilter, RequestText, RequestFollower
- AreaState, ListStyles, IconSet, ShortcutChannel, ThemeTokens, WebEntry, ListCascade, ListPresence, MotionTokens (module app)
- ElapsedTime (`useNow` included), stallText (module activity)

## Requirements served

- `plan-claude_sessions_client/REQ-11`, `plan-claude_sessions_client/REQ-12`, `plan-claude_sessions_client/REQ-16`, `plan-claude_sessions_client/REQ-22`, `plan-claude_sessions_client/REQ-29`, `plan-claude_sessions_client/REQ-30`
- `plan-claude_sessions_client-ui_redesign/REQ-11`, `plan-claude_sessions_client-ui_redesign/REQ-12`, `plan-claude_sessions_client-ui_redesign/REQ-13`, `plan-claude_sessions_client-ui_redesign/REQ-15`, `plan-claude_sessions_client-ui_redesign/REQ-16`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-11`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-12`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-23` to `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-29`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-50`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-3`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-5`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-15`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-6`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-7`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-8`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-10`
- `plan-session_list_improvements/REQ-1`, `plan-session_list_improvements/REQ-2`, `plan-session_list_improvements/REQ-3`, `plan-session_list_improvements/REQ-13`
- `plan-session_list_improvements/REQ-14` to `plan-session_list_improvements/REQ-17`, `plan-session_list_improvements/REQ-19`, `plan-session_list_improvements/REQ-22`, `plan-session_list_improvements/REQ-23`
- `plan-session_list_improvements/REQ-25`, `plan-session_list_improvements/REQ-38`, `plan-session_list_improvements/REQ-39`
- `plan-session_usage/REQ-1`, `plan-session_usage/REQ-8`, `plan-session_usage/REQ-9`, `plan-session_usage/REQ-10`
- `plan-session_usage/REQ-22`, `plan-session_usage/REQ-29`, `plan-session_usage/REQ-30`, `plan-session_usage/REQ-33`, `plan-session_usage/REQ-34`
- `plan-session_list_width/REQ-10`
- `plan-favorite_session/REQ-1`, `plan-favorite_session/REQ-2`, `plan-favorite_session/REQ-3`, `plan-favorite_session/REQ-8`, `plan-favorite_session/REQ-9`, `plan-favorite_session/REQ-13`
- `plan-keyboard_shortcuts/REQ-16`, `plan-keyboard_shortcuts/REQ-17`, `plan-keyboard_shortcuts/REQ-18`
- `plan-wsl_support/REQ-9`, `plan-wsl_support/REQ-10`
- `plan-ui_restyle/REQ-29`, `plan-ui_restyle/REQ-31`, `plan-ui_restyle/REQ-32`
- `plan-dark_blue_theme/REQ-1`, `plan-dark_blue_theme/REQ-2`, `plan-dark_blue_theme/REQ-18` to `plan-dark_blue_theme/REQ-22`, `plan-dark_blue_theme/REQ-43`, `plan-dark_blue_theme/REQ-49`, `plan-dark_blue_theme/REQ-50`, `plan-dark_blue_theme/REQ-53`
- `plan-ui_transitions/REQ-16`, `plan-ui_transitions/REQ-18`, `plan-ui_transitions/REQ-19`, `plan-ui_transitions/REQ-20`, `plan-ui_transitions/REQ-21`, `plan-ui_transitions/REQ-26`
- `plan-session_activity/REQ-2`, `plan-session_activity/REQ-4`, `plan-session_activity/REQ-7`, `plan-session_activity/REQ-8`, `plan-session_activity/REQ-9`, `plan-session_activity/REQ-11`, `plan-session_activity/REQ-13`
- `plan-session_activity/REQ-16`, `plan-session_activity/REQ-21`, `plan-session_activity/REQ-22`, `plan-session_activity/REQ-23`, `plan-session_activity/REQ-24`, `plan-session_activity/REQ-25`
- `plan-unified_ui/REQ-24`, `plan-unified_ui/REQ-25`, `plan-unified_ui/REQ-28`, `plan-unified_ui/REQ-30` to `plan-unified_ui/REQ-35`, `plan-unified_ui/REQ-89`
- `plan-joined_list/REQ-2`, `plan-joined_list/REQ-3`, `plan-joined_list/REQ-4`, `plan-joined_list/REQ-5`, `plan-joined_list/REQ-11`, `plan-joined_list/REQ-15`
- `plan-needs_input_signal/REQ-1` to `plan-needs_input_signal/REQ-15`
