---
batch: one-place-to-write
feature: Fix of the writing from the phone
closed_req: [REQ-74, REQ-75, REQ-100, REQ-101, REQ-102, REQ-103]
depends: [phone-app]
---

# Batch — Fix of the writing from the phone

Requirements → `.wall-e/plans/plan-unified_ui/requirements.md`. This batch is a fix, on the phone interface only. REQ-74 and REQ-75 were closed by batch phone-writing with another wording, and this batch closes them again. This is the last batch of the plan.

## Mock to open

File: `.wall-e/mockups/unified_ui/mock.html`. The table "What in the mock does not hold" of `.wall-e/analysis/unified_ui.md` outranks it.

| For | Selectors | Picture |
|-----|-----------|---------|
| Message field | `.compose`, `.compose input`, `.compose .btn` | `phone.png` |
| Key row | `.keys`, `.keys button` | `phone.png` |

The look does not change in this batch.

## What this batch builds

- **Send hold** → the one server rule that says whether the field cannot send, and why: an open request or an open panel.
- **Writing place** → the page rule that says where typed text goes, the field or the terminal.

## Try the real Claude Code first

Use a temporary project, a temporary data directory and a port of your own. Do not touch the Vexel that the human is using. Stop each process you started by its PID. Write the results in the component specs.

1. Open and close `/resume`, `/config` and `/help`, and answer the folder trust question. Note how long after the last output the screen shows the panel, and shows the prompt again.
2. Count how often the hold changes during a long answer of Claude. It must not change when no list and no panel is there.

## Decisions

- **One rule.** The hold is a request, a panel or nothing. The message route refuses by this rule, and the page gets the result of the same rule. The route still reads the screen at the moment of the send, twice, as today.
- **Same path to the page.** The open panel travels with the session, as the open request does today: in the list at load, and in its events. The page asks nothing more, and has no timer for it (gatekeeper).
- **When the server looks.** After new output of a session, with close outputs grouped in one look. It sends an event only when the hold changes. An idle session costs nothing.
- **A panel is no request.** It changes no state, no notification, no last activity and no answer key.
- **A late page.** The refusal `panel_open` or `request_open` of a send marks the hold in the page at once, so the next tap on the terminal types there. The mark ends with the next event of that session or with the next sent message.
- **A late server.** When a refusal finds a hold that the page was not told about, the server also sends the event.
- **Writing place.** With a hold → a tap on the terminal gives it the focus. With no hold, or before the page knows the session → the tap gives the focus to the field, with the cursor at the end of its text, and the on-screen keyboard opens.
- **What the terminal refuses.** With no hold it takes no typed or pasted text, from the on-screen keyboard or from a real one. The key row, the swipe and the automatic reports of the terminal still pass.
- **End of a hold.** If the terminal has the focus, it moves to the field and the on-screen keyboard stays open. If something else has the focus, nothing moves. A hold closes about 0.5 s after the answer, as today, and text typed in that time still goes to the terminal.
- **Start of a hold.** The focus stays where it is, and the text stays in the field. Only a tap moves the writing.
- **Shortcut "focus the main view".** On the phone interface it follows the writing place.
- **Where the field is not.** An ended session, an external session and the PC interface keep today's rules. This includes the installed app when the system still turns it.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | server, sessions area | Send hold: from the open request and the screen of a session, gives request, panel or nothing. | REQ-71, REQ-75, REQ-101 | — |
| INT-2 | modify | `src/server/sessions/session-registry.ts` | A session tells its listeners that its screen changed, once for close outputs, after the terminal copy holds them. | REQ-75, REQ-101 | — |
| INT-3 | modify | `src/server/sessions/session-state-tracker.ts` | Keep the open panel of each session by the send hold, looked at after a screen change. Notify each change of it, and nothing else. | REQ-75, REQ-101 | INT-1, INT-2 |
| INT-4 | modify | `src/server/sessions/message-route.ts` | Refuse by the send hold, with the same answers as today. After a refusal, bring the tracker up to date. | REQ-71, REQ-75 | INT-1, INT-3 |
| INT-5 | modify | `src/server/sessions/session-list-route.ts`, `src/server/sessions/session-events-route.ts`, `src/web/sessions/live-session-store.ts` | Carry the open panel to the page, as the open request. The store also takes the mark of a refusal. | REQ-75, REQ-101 | INT-3 |
| INT-6 | modify | `src/web/sessions/message-draft-store.ts` | Pass the refusal of a held message on to the session store. The draft stays as today. | REQ-74, REQ-75 | INT-5 |
| INT-7 | create | web, sessions area | Writing place: gives field or terminal from the hold of the session, on the phone interface. | REQ-75, REQ-100 | INT-5 |
| INT-8 | modify | `src/web/sessions/MessageField.tsx` | Let the session view give the focus to the field, with the cursor at the end of the text. | REQ-100, REQ-101 | — |
| INT-9 | modify | `src/web/sessions/SessionView.tsx` | Apply the writing place to a tap, to the typed text and to the end of a hold. The key row keeps its path to the terminal. | REQ-75, REQ-100, REQ-101, REQ-102, REQ-103 | INT-7, INT-8 |

## What must stay

- The messages of the field, the numbered keys and the rules that open and close a request.
- One draft for each session, kept through a rotation in a browser page, the list and another session.
- The states, the notifications, the badge, the groups and the filters of the sessions.
- The key row leaves the focus and the on-screen keyboard as they are.
- With a hold, typing in the terminal as today: each text arrives once, with the cursor row on screen and the autocorrection off.
- A swipe scrolls the terminal and opens no keyboard.
- The search box: its text goes to neither the field nor the session.
- Typing in the terminal on the PC interface, on every platform.

## Tests that change by design

The file names come from the names only. The planner did not read the tests.

- Typing in the terminal of a phone with no request open. The tests now type in the field, or open a request first (e.g. `phone-screen`, `installed-app`, `remote-use`, and the unit test of the session view).
- Shape of a session in the list and in its events, which has one more value (unit tests of the tracker, the routes and the store).

New tests cover functions only. They use a simulated session, as the existing ones do:
- the tap with no hold, with a request and with a panel;
- the end of a hold with the focus in the terminal, in the field and elsewhere;
- a request that arrives during the writing;
- a refusal before the page knows the panel;
- the key row with a text in the field;
- the same answer of the rule for the refusal and for the page.

The tests of the states, the notifications and the terminal on the PC must pass unchanged.

## Closing check

- REQ-71 and REQ-91 again, with the keyboard open and closed.
- The complete browser e2e suite and the whole unit suites run here, once. The Electron group is left to the human.
- The on-screen keyboard at the change of focus needs the human's real phone.

## Human acceptance

### Scenario: the user taps the terminal and writes a message

- REQ → REQ-100
- Given → a hosted session with no question of Claude is open on the phone
- When → the user taps the terminal and types
- Then → the text appears in the "Message Claude" field, and nothing appears in the terminal

### Scenario: the user answers a question with free text

- REQ → REQ-75, REQ-101
- Given → Claude asks a question that takes a free answer
- When → the user taps the terminal, types the answer and confirms it
- Then → Claude receives the answer
- And → the next text that the user types appears in the field

### Scenario: the user searches in a panel of Claude Code

- REQ → REQ-75, REQ-101
- Given → the user sent "/resume" from the field, and its panel is open
- When → the user taps the terminal, types a word and closes the panel with "Esc"
- Then → the panel searched that word
- And → after the panel, typed text appears in the field

### Scenario: a panel that the phone did not know yet

- REQ → REQ-75
- Given → a panel is open, and the field says that the message cannot go out
- When → the user taps the terminal and types
- Then → the text goes to the panel, and the message stays in the field

### Scenario: a permission request arrives while the user writes

- REQ → REQ-102
- Given → the user is writing a message in the field
- When → Claude asks for a permission and the user continues to type
- Then → the text continues in the field, and the request stays open

### Scenario: the user uses the keys with a text in the field

- REQ → REQ-103
- Given → the field holds a text, and Claude Code shows a list of choices
- When → the user taps "↓" and then "Enter"
- Then → the second choice is taken
- And → the text in the field is the same

### Scenario: the user leaves a message half written

- REQ → REQ-74
- Given → the field of a session holds a text that was not sent
- When → the user goes to another session and comes back, or turns the phone in a browser page and turns it back
- Then → the text is there again, and it never showed in the other session
