---
batch: phone-screen
feature: Phone screen
closed_req: REQ-41, REQ-42, REQ-43, REQ-44, REQ-45
depends: any-router-port
---

# Batch — Phone screen

The main flow fits an iPhone in portrait. The user sees either the list or the open session, and has touch keys for the terminal. The PC keeps its layout.

## What this batch builds

- **Phone layout rule** (web frontend, app area) → tells the styles and the components when the phone layout is active.
- **Visible height** (web frontend, app area) → the height of the page that the on-screen keyboard leaves free.
- **Terminal key bar** (web frontend, sessions area) → touch keys for Esc, the arrows and Ctrl+C.

## Decisions

- **When the phone layout is active (gatekeeper decision of 2026-12-25).** The window is at most 600 px wide and its main pointer is touch. Every phone rule is inside this one condition. So a narrow window on the PC does not change (REQ-45).
- **Reference size.** The main flow works from 375 px of width. No element of the main flow goes past the right edge.
- **One view at a time.** The list, or the open session. An opened session takes the page. "Back to the List" in its header returns to the list and does not close the session.
- **Rail.** With the list on screen, the navigation rail is a bar at the bottom, with all its buttons, "Log Out" included. With a session on screen it is hidden. Its buttons are at least 44 × 44 px.
- **Session header.** Two rows. First row: back, folder name and state. Second row: the actions, as icons with their accessible names when the text does not fit.
- **Terminal.** The gap and the padding of the frame become smaller, to leave more columns. A vertical swipe scrolls the terminal text. The text size controls stay in the footer.
- **Text typed on iOS.** Autocorrection, automatic capitals and suggestions are off in the terminal. Each typed text reaches the session once.
- **No zoom.** Every field has at least 16 px text in the phone layout, because iOS zooms on smaller fields. The user can still zoom by hand.
- **On-screen keyboard.** iOS does not shrink the page when the keyboard opens. The page height follows the visible height, so the terminal fits again above the keyboard.
- **Key bar.** "Esc", "←", "↑", "↓", "→" and "Ctrl+C", between the terminal and the footer, at least 44 px high.
  - Esc sends `\x1b` and Ctrl+C sends `\x03`. The arrows send the code that the terminal expects in its current cursor mode.
  - A tap keeps the focus and the keyboard as they are.
  - The bar shows only in the phone layout and only for a hosted session that has not ended.
- **Side panels.** The git explorer and the Subagents panel cover the session content, with their own close button.
- **Dialogs.** A dialog uses the width of the phone and its body scrolls. The menu of the settings popup sits above its panel, in one row that scrolls sideways inside itself.
- **Other screens.** They are reachable and can scroll. They get no redesign.
- **Tests.**
  - The Playwright phone tests use an iPhone size with touch in chromium, in the default e2e group. They check that the page has no sideways scroll at each step of the main flow, login page included.
  - A test with a smaller visible height stands in for the on-screen keyboard. Chromium has no real one.
  - The existing layout tests at PC sizes stay unchanged and green. One new test checks a 600 px wide window with a mouse.
  - Real iOS behaviour is a manual check of the user.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | web frontend, app area | Phone layout rule of decision "When the phone layout is active", for styles and components. | REQ-41, REQ-45 | — |
| INT-2 | modify | `src/web/AppLayout.tsx` | One view at a time in the phone layout. The list panel takes the full width, with no resize edge. The snackbar and the toast do not cover the key bar. | REQ-41, REQ-44 | INT-1 |
| INT-3 | modify | `src/web/NavigationRail.tsx` | Bottom bar of decision "Rail" in the phone layout. | REQ-41, REQ-44 | INT-1 |
| INT-4 | modify | `src/web/sessions/SessionHeader.tsx` | "Back to the List" and the two rows of decision "Session header". | REQ-41, REQ-44 | INT-2 |
| INT-5 | create | web frontend, app area | Visible height: follows the free height while the keyboard opens and closes, and keeps the page at its top. | REQ-42 | INT-1 |
| INT-6 | modify | `src/web/index.html`, `src/web/styles.css` | Page height from INT-5, 16 px fields and no sideways scroll, in the phone layout only. | REQ-41, REQ-42 | INT-1, INT-5 |
| INT-7 | create | web frontend, sessions area | Terminal key bar of decision "Key bar". | REQ-43 | INT-1 |
| INT-8 | modify | `src/web/sessions/SessionView.tsx` | Show the key bar and send its keys as `input`. Decisions "Terminal", "Text typed on iOS" and "On-screen keyboard". | REQ-41, REQ-42, REQ-43 | INT-5, INT-7 |
| INT-9 | modify | `src/web/sessions/SessionFooter.tsx` | Fit the phone width: the path is cut first, and the text size controls stay whole. | REQ-41 | INT-1 |
| INT-10 | modify | `src/web/external/ConversationView.tsx` | Fit the phone width, with "Back to the List" and "Resume Here" reachable. | REQ-44 | INT-4 |
| INT-11 | modify | `src/web/git/GitExplorerPanel.tsx`, `src/web/activity/TurnPanel.tsx` | Cover the session content in the phone layout, with no minimum width, and a close button in reach. | REQ-44 | INT-1 |
| INT-12 | modify | `src/web/dialogs/Dialog.tsx` | Fit the phone width and the visible height, with a body that scrolls. | REQ-44 | INT-5 |
| INT-13 | modify | `src/web/settings/SettingsDialog.tsx` | Menu above the panel in the phone layout. The order of the items does not change. | REQ-44 | INT-12 |

The developer writes the specs of the three new components and updates the specs of the modified ones and the indexes.

## Human acceptance

### Scenario: The user answers a permission from the iPhone in portrait

- REQ → REQ-41, REQ-43
- Given → the user is logged in from the iPhone in portrait, and a session waits for a permission
- When → the user taps the session in the list and answers with the arrow keys of the key bar and Return
- Then → the session continues, and the page never zoomed or scrolled sideways

### Scenario: The keyboard does not hide the text

- REQ → REQ-42
- Given → a session is open on the iPhone
- When → the user taps the terminal and types a message
- Then → the line where the user types stays visible above the keyboard

### Scenario: The phone sends the keys its keyboard does not have

- REQ → REQ-43
- Given → a session is working and open on the iPhone
- When → the user taps "Esc"
- Then → Claude stops the current turn

### Scenario: The other screens open on the phone

- REQ → REQ-44
- Given → the user is logged in from the iPhone
- When → the user opens "Projects", "Resume", "Settings" and the git explorer of a session, one after the other
- Then → each one opens, can be scrolled and can be closed

### Scenario: The PC looks the same

- REQ → REQ-45
- Given → Vexel is open on the PC
- When → the user opens a session and makes the browser window narrow
- Then → the page looks as it did before this version, with no key bar and no bottom bar
