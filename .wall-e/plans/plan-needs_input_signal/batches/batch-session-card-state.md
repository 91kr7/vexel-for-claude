---
batch: session-card-state
feature: State of a session on its card
closed_req: [REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11]
depends: [request-text]
---

# Batch — State of a session on its card

Requirements → `../requirements.md`. Open the mock first, in `.wall-e/mockups/needs_input_signal/`:
- `mock.html`, look "Proposta" → the comments "PROPOSAL 1" and "PROPOSAL 2" hold the sizes, the colours and the pulses.
- `proposal.png`, `proposal-light.png` → the look in Dark Blue and in Light.

The mock leaves out some parts of the card: the star, "Rename", "Resume", "Dismiss", the moving bar. They stay.

## What this batch builds

- **Request follower** → tells the page which requests arrived since it loaded, and in which order. The pulses use it now, and the notice of the batch window-notice uses it later.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/server/sessions/session-state-tracker.ts` | While a hosted session needs input, its summary has a mark that changes with each new request, and only then. | REQ-5, REQ-6 | — |
| INT-2 | create | frontend, sessions area | The request follower. A hosted session has a new request when its mark changes, an external one when it enters "Needs Input". Requests of the first loaded list do not count. | REQ-5, REQ-6 | INT-1 |
| INT-3 | modify | `src/web/AppLayout.tsx` | One request follower for the life of the page, whatever list shows. It gives the new requests to the session list. | REQ-6 | INT-2 |
| INT-4 | modify | `src/web/sessions/SessionList.tsx` | Every card tells the styles its state and whether it is open, in every variant. A new request plays the pulses once on the card. | REQ-1, REQ-3, REQ-4, REQ-5, REQ-6, REQ-10 | INT-3 |
| INT-5 | modify | `src/web/styles.css`, `src/web/theme/tokens.css`, `src/web/theme/windows11.css` | The band, the amber card with its hover and focus, and the pulses. No pulses with reduced motion. | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11 | INT-4 |
| INT-6 | modify | `src/web/phone-layout.css` | The phone cards take the same band and the same amber card, in place of their own bar. | REQ-1, REQ-2, REQ-3, REQ-4, REQ-7, REQ-8, REQ-11 | INT-5 |

## Points to watch

New request or not (INT-1):
- `openRequest.list` also grows when the screen shows another list for the same permission. The mark must not follow it.
- One question can give two events: `AskUserQuestion` before it runs, then its permission request. That is one request.
- A `permission_prompt` notification comes some seconds after the permission request. It speaks of the same request.
- After a "No", a second request can come while the state stays "Needs Input". That is a new request.

Pulses:
- A card that starts to need input changes group, so the page can build it again. The pulses must still play, and only once.
- A CSS animation starts again when its element comes back on the page. This happens with a filter, with the other list, with a hidden list and on the phone after "Back to the List". The played pulses must leave no trace that starts them again.
- If the card is not on screen when the request arrives, the pulses do not play later.
- The card can also play the list effects (enter, leave, cascade) and be dragged. The pulses must not stop these.

Look:
- The card variants are: hosted, hosted that needs input (`.session-card` with the button inside), external, external that needs input, ended. The band is on the outer card only.
- Contrast on the amber card concerns every text: name, label, request box, pill, figures (amber and rose levels too) and "Reply". Light needs darker tones, as the open card already has.
- The mock keeps the amber border under the pointer. REQ-7 still needs a visible change, e.g. in the fill or in the strength of the border.
- The list can be 180 px wide. The band takes some room at the left, and nothing may be cut or covered because of it.
- The pulses go past the edge of the card. The list must not show a scrollbar for them.

## Notes for the tester

- No test on colours, widths or keyframes. The gatekeeper compares screenshots with the mock, on the PC and on the phone.
- Worth a test: a new mark for each new request and none for the same one, which requests count as new, no second play after a filter or a change of list, reduced motion, text contrast on the amber card.
- `e2e/light-theme.spec.ts` checks the contrast of the list rows in every state. It is the first candidate for REQ-8.

## Human acceptance

### Scenario: A session that starts to wait turns amber and pulses

- REQ → REQ-1, REQ-2, REQ-3, REQ-5, REQ-8
- Given → a session works with a green band, and another session is open
- When → Claude asks for something in the first session
- Then → its card becomes amber with a wider amber band, and still says "Needs Input"
- And → it pulses three times, then stays still

### Scenario: The user reads the state of every session

- REQ → REQ-1, REQ-11
- Given → sessions that work, wait, are idle and have ended, in Vexel and in another terminal
- When → the user makes the list as narrow as possible
- Then → every card has the band of its state, and no part of a card is cut or covered by it

### Scenario: The open session starts to wait

- REQ → REQ-4, REQ-6
- Given → a session is open and works
- When → Claude asks for something in it
- Then → its card keeps its fill and its blue border, takes the amber band and does not pulse

### Scenario: The pulses do not come back

- REQ → REQ-6
- Given → a card has already pulsed and its session still waits
- When → the user hides the list and shows it again
- Then → the card is amber and does not pulse

### Scenario: A second request pulses again

- REQ → REQ-5
- Given → a session that is not open waits for a permission, and its card is still
- When → the permission gets an answer from another device, and Claude asks for the next one
- Then → the card pulses three times again

### Scenario: The user points at a waiting card while it pulses

- REQ → REQ-7, REQ-10
- Given → a waiting card pulses
- When → the user moves the pointer over it and clicks
- Then → the card shows that the pointer is over it, and its session opens at once

### Scenario: The user has reduced motion

- REQ → REQ-9
- Given → the system asks for reduced motion
- When → a session that is not open starts to wait
- Then → its card becomes amber with the amber band, with no pulses
