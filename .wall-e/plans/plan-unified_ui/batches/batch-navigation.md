---
batch: navigation
feature: Structure and navigation
closed_req: [REQ-8, REQ-9, REQ-10, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15, REQ-17, REQ-86]
depends: [look-and-settings]
---

# Batch — Structure and navigation

Requirements → `.wall-e/plans/plan-unified_ui/requirements.md`. This batch changes the frame around the lists and the open session. The content of the lists and of the session stays as it is.

**The mock gives look and layout only.** The behaviour of every existing function stays as the module specs say. Never infer it from the script of the mock.

## Mock to open

File: `.wall-e/mockups/unified_ui/mock.html`. The table "What in the mock does not hold" of `.wall-e/analysis/unified_ui.md` outranks it.

| For | Selectors and functions | Pictures |
|-----|-------------------------|----------|
| Page grid | `.ui`, `.main` (frame only), `.list`, `.lh` | `desktop-and-phone.png`, `desktop-projects.png` |
| Top bar | `.top`, `.vx`, `.top h1`, `.only-tel`, `.only-desk`; the header markup in `App` | `desktop-and-phone.png` |
| Navigation | `.nav`, `.nav .plus`, `.nav .set`, `.nav b`; markup in function `nav` | `desktop-and-phone.png` |
| Phone views | `.ui[data-view=term]` rules inside `@container app (max-width:600px)` | `phone.png`, first and second screen |

## Decisions

- **Phone rule.** `PHONE_LAYOUT_QUERY` does not change. It is written in the constant and in the style sheet, and the two stay the same. The mock uses the width only: do not copy that.
- **Navigation names.** The entries have a visible text under the icon, except "+". The accessible names and the actions stay. A tooltip that repeats the visible text goes. The tooltip of Settings with its shortcut stays.
- **"Log Out".** On the PC interface of a remote client it stays directly above "Settings", in the style of the other entries. On the phone interface it moves to Appearance, because the bar has five entries. The action and its error message do not change.
- **List width.** The range stays 180-480px and the default becomes 316px. The limit that keeps 700px for the main area counts the new column width and margins.
- **Head of the lists.** Each list has its title. The "N need input" pill stays until batch session-list brings the filters.
- **Reload.** In the top bar it shows in the installed app only, as today. The mock draws its look and place.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/AppLayout.tsx`, `src/web/styles.css` | Page grid of the mock: top bar, column, list, framed main area. A change of list leaves the open session mounted. | REQ-10, REQ-11 | — |
| INT-2 | modify | `src/web/NavigationRail.tsx`, `src/web/SettingsButton.tsx` | Column with "+" first, three entries with icon and text, "Settings" at the bottom, and the badge. "Log Out" stays above "Settings" on the PC interface only. | REQ-8, REQ-9, REQ-86 | INT-1 |
| INT-3 | modify | `src/web/list-width-store.ts`, `src/web/ListPanelEdge.tsx` | New default width, and new column width in the limit. A saved width stays. | REQ-12 | INT-1 |
| INT-4 | modify | `src/web/TopBar.tsx`, `src/web/WindowButtons.tsx`, `src/web/icons/Icons.tsx` | New height and brand. On the phone interface: logo, title of the shown list, reload in the installed app, plan usage. | REQ-10, REQ-16 | INT-1 |
| INT-5 | modify | `src/web/phone-layout.css` | Floating bottom bar with five entries and "+" in the middle, free of the safe area. The list keeps room under its last row. | REQ-13, REQ-14, REQ-15, REQ-91 | INT-2 |
| INT-6 | create | web, settings area | "Log Out" row of Appearance, on the phone interface of a remote client only. It calls the action that the column calls today. | REQ-86 | INT-2 |
| INT-7 | modify | `src/web/AppLayout.tsx`, `src/web/settings/SettingsDialog.tsx` | Give the logout to Appearance. Keep one open session through a rotation, between the two interfaces. | REQ-17, REQ-86 | INT-6 |

## What must stay

- In the desktop window: the drag area, the double click on the bar, the window dots with today's colours, the Windows-style buttons on the right.
- The installed version after the brand, on the PC interface.
- The focus moves of "Sessions" and "Projects", and every shortcut.
- The empty state with "New Session" and "Resume Session", the needs-input notice, the newer version notice, the toast and the message "Cannot reach the PC.".
- The cross-fade of a session change on the PC interface, and none on the phone.
- The open session stays mounted when the phone shows the list.
- In the installed app in landscape, the header and the footer hide while the keyboard is open.

## Tests that change by design

- Heights, widths and places of the top bar, column and list (e.g. `layout`, `page-frame`, `top-bar`, `title-bar`).
- Default list width and its limit (e.g. `list-width`, and `desktop-list-width` in the Electron group).
- Visible texts, order and tooltips of the navigation entries (e.g. `studio-dark`).
- Place of "Log Out" on the phone (e.g. `phone-screen`, `remote-use`, `installed-app`).
- Look of the bottom bar and of the phone top bar (e.g. `phone-screen`).

A saved width, the resize by drag and by arrows, the session kept after a list change, the rule of the reload button and the logout itself must pass unchanged.

## Quality to check here

REQ-87 to REQ-93 on the frame, on both interfaces. Check at 320px and 390px of width, and check the rotation.

## Human acceptance

### Scenario: the user moves between the lists with a session open

- REQ → REQ-8, REQ-10, REQ-11
- Given → a session is open on the PC
- When → the user presses "Projects" in the left column
- Then → the list shows the projects, and the session stays open beside it

### Scenario: the badge counts the sessions that need input

- REQ → REQ-9
- Given → one session needs input, and the badge on "Sessions" shows 1
- When → the user answers its request and Claude goes on
- Then → the badge disappears

### Scenario: the user resizes the list

- REQ → REQ-12
- Given → the user never changed the width, and the list is 316px wide
- When → the user drags its right edge and reloads the page
- Then → the list has the chosen width

### Scenario: the user opens a session on the phone and goes back

- REQ → REQ-13, REQ-14, REQ-15
- Given → the phone is in portrait and shows the list with the bottom bar
- When → the user taps a session
- Then → the session fills the screen with no bottom bar, and its back button returns to the list

### Scenario: the user logs out from the phone

- REQ → REQ-86
- Given → the user is logged in from the phone, and the bottom bar has five entries
- When → the user opens Settings and taps "Log Out" in Appearance
- Then → the login page shows

### Scenario: the user turns the phone

- REQ → REQ-17, REQ-86
- Given → a session is open on the phone in portrait
- When → the user turns the phone to landscape
- Then → the PC interface shows, with the same session open and "Log Out" in the column
