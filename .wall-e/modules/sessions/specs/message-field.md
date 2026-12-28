---
module: sessions
component: MessageField
type: UI component
---

# MessageField

**Purpose** → writes a message to Claude from the phone, as `.compose` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Props:
- `sessionId` → the session that gets the message.
- `held` → Claude waits for an answer or shows a panel (WritingPlace `isHeld`).
- `onSent()` → called after each sent message.
- `focusRef` → optional. Gets `{ focus() }`: puts the focus in the field, with the cursor at the end of its text.

Shows:
- a one-line field "Message Claude", 46 px high with round ends, and a round "Send" button of 46 px with an up arrow.
- the text of the draft of this session (MessageDraftStore).
- the problem of the draft above the field (`role="alert"`): `held` in the warning colour, `failed` as an ErrorMessage.

Actions:
- "Send", or Enter in the field → sends the draft. With an empty field it does nothing.
- while the message is being sent → the field takes no text and a second send does nothing.
- a tap on "Send" does not move the focus, so the on-screen keyboard stays as it is.
- typing → removes the problem.
- the hold ends → a `held` problem goes. The text stays, and nothing is sent by itself.

## Rules and invariants

- The server decides whether a message goes out. The field never blocks a send by itself.
- The field never types in the terminal.

## Dependencies

- MessageDraftStore, ErrorMessage, IconSet, PhoneLayout (module app)

## Requirements served

- `plan-unified_ui/REQ-69`, `plan-unified_ui/REQ-70`, `plan-unified_ui/REQ-71`, `plan-unified_ui/REQ-73`, `plan-unified_ui/REQ-74`, `plan-unified_ui/REQ-100`, `plan-unified_ui/REQ-101`, `plan-unified_ui/REQ-87` to `plan-unified_ui/REQ-89`
