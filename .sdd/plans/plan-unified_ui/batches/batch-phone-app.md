---
batch: phone-app
feature: Fix of the phone application
closed_req: [REQ-13, REQ-16, REQ-17, REQ-46, REQ-94, REQ-95, REQ-96, REQ-97, REQ-98, REQ-99]
depends: [projects-and-start]
---

# Batch — Fix of the phone application

Requirements → `.sdd/plans/plan-unified_ui/requirements.md`. This batch is a fix, on the phone only. REQ-13, REQ-16, REQ-17 and REQ-46 were closed before with another wording, and this batch closes them again.

## Mock to open

File: `.sdd/mockups/unified_ui/mock.html`. The table "What in the mock does not hold" of `.sdd/analysis/unified_ui.md` outranks it.

| For | Selectors | Picture | What the fix replaces |
|-----|-----------|---------|-----------------------|
| Bottom bar | `.nav` | `phone.png` | The space around the bar, its round corners and its frame. The entries, the icons and "+" stay. |
| Session header | `.mh` | `phone.png` | Search and "Interrupt" leave the header. |
| "⋯" menu | `.sheet`, `.li` | `phone.png` | Three more entries, in the style of `.li`. |

## What this batch builds

- **Status bar colour** → tells Chrome the colour of the top of the screen, for the Android status bar.
- **Portrait request** → asks the system to keep the installed app in portrait.

## Check Chrome on Android first

Read the current documentation, and write the results in the component specs:

1. When an open installed app takes a new `theme-color`.
2. Whether an installed app can lock the orientation outside full screen.
3. How Chrome draws the area of the gesture pill when the page covers it (`viewport-fit=cover`).

## Decisions

- **Which colour.** The colour really seen at the top edge: the top of the list in the list view, the session header in the session view, the page background on the login page. A sheet or its dark layer changes nothing.
- **When.** The script in the head sets the colour of the saved theme before the first paint. Then it follows the theme and the view. No reload is forced.
- **Where it applies.** On a device with touch as main pointer. On a PC the page declares no colour.
- **Manifest.** It is the same for everybody, so it cannot know the theme. Its two colours become today's page background of Dark Blue, the first theme. The page then replaces the colour.
- **Rotation.** The manifest asks for portrait. An app already installed keeps its old manifest for a time, so the page also asks for the lock when it runs installed on a phone. A refusal gives no message (gatekeeper).
- **Zoom.** Off for the gesture on a phone, on every screen, the terminal, the sheets and the login page included. The trackpad zoom and Ctrl with + or - of a PC browser stay (gatekeeper). A tablet follows the phone, because the page cannot tell them apart.
- **Bottom bar.** Its surface goes down to the edge of the screen, behind the gesture pill. The entries stay above the safe area.
- **Order of the "⋯" menu on the phone.** Label and path, "Interrupt", "Search", "Git changes", text size, tokens and cost, "Reload", "Rename session", "Terminate session". An entry with no use for the session is absent.
- **Reload.** The menu closes at the tap. While the check of the PC runs, the "⋯" button shows the spinner, as for "Terminate session".
- **Focus.** "Search" puts the focus in the search field and opens the on-screen keyboard. The return of the focus to the "⋯" button must not take it away. After "Interrupt" and after the close of the search, the focus is on the "⋯" button and never in the terminal. On the PC interface the focus rules stay.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | web, theme area | Status bar colour: declares the colour of the top of the screen, and follows the theme and the view. | REQ-94, REQ-95 | — |
| INT-2 | modify | `src/web/index.html` | The script in the head declares the colour of the saved theme before the first paint. The viewport refuses the zoom gesture. | REQ-94, REQ-95, REQ-97 | INT-1 |
| INT-3 | modify | `src/server/remote/login-page/` | Declare the colour of the login page, and refuse the zoom gesture there. | REQ-94, REQ-97 | — |
| INT-4 | modify | `src/server/remote/install-information.ts` | Manifest: portrait orientation, and the two colours of the first theme. | REQ-94, REQ-96 | — |
| INT-5 | create | web, remote area | Portrait request: one lock request when the page runs as the installed app on a phone. It ignores a refusal. | REQ-17, REQ-96 | — |
| INT-6 | modify | `src/web/AppLayout.tsx` | Use the status bar colour with the shown view, and the portrait request. | REQ-17, REQ-94, REQ-95, REQ-96 | INT-1, INT-5 |
| INT-7 | modify | `src/web/visible-height.ts`, `src/web/phone-layout.css`, `src/web/styles.css` | No zoom gesture on a touch screen. Replace the two `touch-action: pinch-zoom`. The change of the viewport tag for the safe areas keeps the refusal of the zoom. | REQ-97 | INT-2 |
| INT-8 | modify | `src/web/phone-layout.css`, and `src/web/NavigationRail.tsx` if needed | Bar at the full width, attached to the two sides and to the bottom, with the safe area under the entries. The last row of each list scrolls clear of it. | REQ-13, REQ-91 | — |
| INT-9 | modify | `src/web/sessions/SessionMenu.tsx` | On the phone interface, add "Interrupt", "Search" and "Reload" by the decisions above. | REQ-16, REQ-98, REQ-99 | — |
| INT-10 | modify | `src/web/sessions/SessionView.tsx`, `src/web/external/ConversationView.tsx` | On the phone interface, give the actions to the menu and remove their buttons. Apply the focus rule after "Interrupt" and after the search. | REQ-16, REQ-46, REQ-98, REQ-99 | INT-9 |
| INT-11 | modify | `src/web/sessions/SessionHeader.tsx` | Phone header with back, state dot, name, context percentage and "⋯". Reload leaves it. "Read-only" stays for an external session. | REQ-16, REQ-46 | INT-10 |

## What must stay

- The PC interface on a PC: header, search, "Interrupt", focus and zoom.
- The reload button in the top bar of the installed app, on the login page and in the message "Cannot reach the PC.".
- When "Interrupt" shows: every state except ended, also before the state is known.
- Search on an ended session, and its next, previous and count controls.
- The scroll by swipe of the terminal, the lists, the sheets, the history graph and the diffs, and the drag of a session card.
- The safe areas, the page height with the on-screen keyboard, and the bar hidden inside an open session.
- The installation, the login and the addresses open without a login.

## Tests that change by design

The file names come from the names only. The planner did not read the tests.

- Place and buttons of the phone header, entries of the "⋯" menu, and focus after the search (e.g. `phone-screen`, `installed-app`, `every-screen`, and the unit tests of the header, the menu and the two session views).
- Place of the bottom bar (e.g. `phone-screen`).
- Zoom with two fingers, and value of the viewport tag (e.g. the unit test of the visible height, `phone-screen`).
- Content of the manifest (e.g. `android-install`, and its unit test).

New tests cover functions only: each new entry does its action, no zoom, the last row free of the bar, the declared colour changes with the theme, a refused lock gives no error. No test checks exact colours, pixels or corners. A failing test on any other behaviour is a regression.

## Quality to check here

- REQ-87 to REQ-91 on the bar, the header and the menu, in the three themes. The gatekeeper compares screenshots with the mock.
- The real status bar, the rotation and the gesture pill need the human's phone. A new installation can be necessary there.

## Human acceptance

### Scenario: the user stops Claude from the "⋯" menu

- REQ → REQ-46, REQ-99
- Given → Claude works in a session open on the phone, and the header shows only back, the state dot, the name, the percentage and "⋯"
- When → the user taps "⋯" and then "Interrupt"
- Then → Claude stops

### Scenario: the user searches in the terminal

- REQ → REQ-98
- Given → a hosted session is open on the phone
- When → the user taps "⋯" and then "Search"
- Then → the search box is open and ready to type

### Scenario: the user reloads the installed app inside a session

- REQ → REQ-16
- Given → a session is open in the installed app, with no reload button in the header
- When → the user taps "⋯" and then "Reload"
- Then → the application loads again

### Scenario: the status bar follows the theme

- REQ → REQ-94, REQ-95
- Given → the installed app is open in Dark Blue
- When → the user chooses Light, then closes the app and opens it again
- Then → the status bar has the light colour of the top of the screen
- And → the clock and the icons are readable

### Scenario: the bottom bar is attached to the screen

- REQ → REQ-13
- Given → the session list is longer than the phone screen
- When → the user scrolls to the end
- Then → the bar touches the two sides and the bottom of the screen
- And → the last session is fully visible above it

### Scenario: the user turns the phone

- REQ → REQ-17, REQ-96
- Given → the rotation is on in Android
- When → the user turns the phone, first with the installed app and then with Vexel in a browser page
- Then → the installed app stays in portrait
- And → the browser page shows the PC interface

### Scenario: the user pinches the screen

- REQ → REQ-97
- Given → Vexel is open on the phone, in the installed app or in a browser page
- When → the user makes the zoom gesture on a list, on the terminal and on a sheet
- Then → the page keeps its size
