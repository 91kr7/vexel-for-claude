---
batch: phone-writing
feature: Writing from the phone
closed_req: [REQ-66, REQ-67, REQ-68, REQ-69, REQ-70, REQ-71, REQ-72, REQ-73, REQ-74, REQ-75, REQ-76]
depends: [open-session]
---

# Batch — Writing from the phone

Requirements → `.wall-e/plans/plan-unified_ui/requirements.md`. This is a new function, and the only batch that changes the server. It is also the riskiest one: a wrong send can accept a permission.

## Mock to open

File: `.wall-e/mockups/unified_ui/mock.html`. The table "What in the mock does not hold" of `.wall-e/analysis/unified_ui.md` outranks it.

| For | Selectors and functions | Pictures |
|-----|-------------------------|----------|
| Key row | `.keys`, `.keys button`, `.keys .an`; function `main`, group "Terminal keys" | `phone.png`, second and third screen |
| Message field | `.compose`, `.compose input`, `.compose .btn`; the `submit` listener | `phone.png`, second, third and sixth screen |

The mock has no "Enter" key and no hold of the message. Both are needed.

## What this batch builds

- **Open request** → the server's knowledge that Claude asks something and has no answer yet, sent to the page with the session.
- **Screen check** → the server's test of whether the screen of a session shows a list of answers.
- **Message route** → the server entry that sends one message to a session, or refuses it.
- **Message field** → the "Message Claude" field with its send button.

## Try the real Claude Code first

Before writing the rules, try the points below and write the results in the component specs. Use a temporary folder as project, a temporary data directory and a port of your own. Do not touch the Vexel that the human is using. Stop each process you started by its PID.

1. The events, the screen and the time between them, for a permission answered with 1, 2, 3, Enter on an option, and Esc.
2. The same for a question of Claude (`AskUserQuestion`), with one and with several questions, and for a plan approval.
3. Two permission requests in a row, or at the same time.
4. A permission with two options only: what the key 3 does.
5. A message sent as a paste and then Enter: one line, several lines, a slash command, a text that starts with "1", while Claude is idle and while it works.
6. Whether a session can show "Needs input" while it only waits for the next message.

## Decisions

- **A request opens** on the events that give "Needs input" today: `PermissionRequest`, `PreToolUse` of `AskUserQuestion`, and the notifications `permission_prompt` and `elicitation_dialog`. The tracker knows them all. A `PermissionRequest` or a `permission_prompt` is a permission, except for the tool `AskUserQuestion`. The others are questions.
- **A request closes** at the first of these:
  - the state leaves "Needs input", by any event;
  - an input that can answer (a digit, Enter, Esc, Ctrl+C) reached the session, and the screen of the session no longer shows the list of answers.
- **Every device counts.** All typed input passes through the tracker, from the PC and from the phone. So an answer given anywhere closes the request.
- **The screen check** uses the terminal copy that the server keeps for each session. It avoids a wrong close when a second request or a second question follows at once.
- **Doubt after an answer.** If the check cannot recognize the screen after such an input, the request closes. A hold that never ends is worse here (gatekeeper).
- **The state does not change.** After the key 3 the session can still show "Needs input", by today's rules. The open request is a separate value, and only it drives the keys 1, 2, 3 and the field. This also covers a session that only waits for the next message: it has no open request.
- **The server decides the send.** The page asks to send a message. The server checks the open request at that moment, and answers sent or refused. So a request that opens while the user writes cannot be answered by accident. The page never sends the message as typed keys.
- **One message.** The text goes to the session as a paste, then Enter. It is added to a text already typed in the prompt of Claude Code.
- **Terminal size.** A message counts as use of the phone's terminal, as typed input does today.
- **Where the text lives.** The page keeps one draft per session, outside the phone view. A rotation, the list and another session do not lose or move it. It is not saved after a reload.

- **Numbered keys** (gatekeeper, after the trials). One key for each option on the screen. With four options, 3 is "switch to auto mode" and 4 is "No": keys 1, 2, 3 alone would hide the refusal. Where this file says "the keys 1, 2, 3", read "the numbered keys".

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | server, sessions area | Screen check: says whether the terminal copy of a session shows a list of answers. | REQ-71, REQ-72 | — |
| INT-2 | modify | `src/server/sessions/session-state-tracker.ts` | Keep the open request of each session with its kind, permission or question. Open and close it by the rules above, and notify each change. The states do not change. | REQ-67, REQ-71, REQ-72 | INT-1 |
| INT-3 | modify | `src/server/sessions/session-list-route.ts`, `src/server/sessions/session-events-route.ts`, `src/web/sessions/live-session-store.ts` | Carry the open request to the page, at load and at each change. | REQ-67, REQ-71 | INT-2 |
| INT-4 | create | server, sessions area | Message route for a hosted session: sent; refused for an open request; refused for an ended or unknown session. An empty text is refused too. | REQ-69, REQ-70, REQ-71, REQ-73 | INT-2 |
| INT-5 | modify | `src/server/application-routes.ts` | Register the route on the local and on the remote listener. The login and Origin checks of the remote listener apply to it. | REQ-69 | INT-4 |
| INT-6 | modify | `src/web/sessions/TerminalKeyBar.tsx` | Row with Esc, Tab, Enter, the arrows and Ctrl+C. The keys 1, 2, 3 come first while a permission is open. A tap does not move the focus. | REQ-66, REQ-67, REQ-68 | INT-3 |
| INT-7 | create | web, sessions area | Message field with send button and one draft per session. It empties only after "sent". A refusal or a failure keeps the text and says why. | REQ-69, REQ-70, REQ-71, REQ-73, REQ-74 | INT-4 |
| INT-8 | modify | `src/web/sessions/SessionView.tsx`, `src/web/phone-layout.css` | Place the row and the field under the terminal, on a hosted session that has not ended, on the phone interface only. The terminal still takes typed text. | REQ-75, REQ-76, REQ-91, REQ-92 | INT-6, INT-7 |

## What must stay

- A tap on the terminal opens the keyboard, and typed text reaches the session once. Autocorrection stays off there.
- The arrows follow the application cursor mode of the terminal.
- The swipe, the cursor row on screen with the keyboard open, and the input kept while the connection opens.
- Notifications, badge, groups and states of the sessions, and the content of the cards.
- The attach route adds nothing to what the user types.
- On the PC interface nothing changes, the landscape of the installed app included.

## Tests that change by design

- Order and number of the keys of the phone row (e.g. `phone-screen`, and the unit test of the key bar).
- Height of the terminal on the phone, because the field takes room (e.g. `phone-screen`, `installed-app`).
- Shape of a session in the list and in its events, which has one more value (unit tests of the tracker, the routes and the store).

Tests of the states and of the notifications must pass unchanged.

## Quality to check here

- REQ-87 to REQ-93 on the key row and the field, with the keyboard open and closed.
- The tests use a simulated session, as the existing ones do. They cover each close rule and a request that opens just before the send.

## Human acceptance

### Scenario: the user refuses a permission and tells Claude what to do

- REQ → REQ-67, REQ-68, REQ-72
- Given → Claude asks for a permission, and the row on the phone starts with 1, 2 and 3
- When → the user taps the key of "No", writes what to do instead and sends it
- Then → the numbered keys disappear, and Claude receives the message

### Scenario: the user sends a message

- REQ → REQ-69, REQ-70
- Given → an idle hosted session is open on the phone
- When → the user writes "/help" in the field and taps send
- Then → Claude Code runs the command and the field is empty
- And → a tap on send with an empty field does nothing

### Scenario: a message does not answer a permission

- REQ → REQ-71
- Given → Claude asks for a permission
- When → the user writes "1 file is missing" in the field and taps send
- Then → the request stays open, the text stays in the field, and a message says that Claude waits for an answer

### Scenario: an answer on the PC frees the field

- REQ → REQ-71
- Given → Claude asks for a permission, and the phone holds a message in the field
- When → the user answers the request on the PC
- Then → the message can be sent from the phone

### Scenario: the PC cannot be reached

- REQ → REQ-73
- Given → the user wrote a message on the phone, and the connection is lost
- When → the user taps send
- Then → an error shows, and the text stays in the field

### Scenario: the user turns the phone while writing

- REQ → REQ-74, REQ-76
- Given → the field holds a text that was not sent
- When → the user turns the phone to landscape and back
- Then → the PC interface shows no field, and the text is there again in portrait

### Scenario: the user uses the keys and the terminal

- REQ → REQ-66, REQ-75
- Given → Claude Code shows a list of choices on the phone
- When → the user taps "↓" and then "Enter"
- Then → the second choice is taken
- And → a tap on the terminal still opens the keyboard to type there
