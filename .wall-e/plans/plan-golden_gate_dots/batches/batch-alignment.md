---
batch: alignment
feature: Alignment; Rest glow and press highlight (fixes of 2026-12-02)
closed_req: [REQ-21, REQ-22, REQ-23, REQ-24, REQ-25, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30, REQ-31, REQ-32, REQ-33, REQ-34]
depends: [golden-gate-look, inactive-window]
---

# Batch alignment

Requirements: `.wall-e/plans/plan-golden_gate_dots/requirements.md`. Visual references, in `.wall-e/mockups/golden_gate_dots/`. They set the look only, never the scope, and give no exact values.

- `alignment.png` → a native Golden Gate window above, Vexel below. The native dots start about 20 px from the left edge of the window, the Vexel dots about 14 px. The native dots of an inactive window are flat grey circles.
- `rest-glow.png` → native dots at rest: the rest glow.
- `press-frames.png` → native dots at 10 frames per second while pointed and pressed, left to right, top to bottom: the press highlight, its fade in and its fade out.

"Dots" are the window buttons of the current look (`look: 'vexel'`). The Windows 11 look (`src/web/theme/windows11.css`) does not change.

Human decision (second fix of 2026-12-02): this batch is reopened for the rest glow and the press highlight. INT-1 and INT-2 are done and certified; INT-3 to INT-7 are new.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/styles.css` (`.window-buttons`, current look only) | Move the group right, so the red dot starts at the distance of the alignment screenshot. The logo and the brand follow, with the same gap after the green dot. Keep the 14 px side padding of `.top-bar`, so the browser and the Windows 11 look do not move. | REQ-21, REQ-22, REQ-24 | — |
| INT-2 | modify | `src/desktop/startup-page.ts` | Start the dots at the distance of INT-1, not 14 px. Change the inline style only: the script and its Content-Security-Policy hash stay as they are. | REQ-23 | INT-1 |
| INT-3 | modify | `src/web/theme/tokens.css` (`--window-*`) | For each dot, add the shades of the rest glow (light centre, darker rim) and of the press highlight (lighter fill, halo, vivid symbol), from the two images. Same values in every theme. | REQ-25, REQ-27, REQ-29, REQ-30 | — |
| INT-4 | modify | `src/web/styles.css` (`.window-button`, current look only) | At rest: replace the plain border and the top-to-bottom gradient with the rest glow of INT-3, lighter towards the bottom centre, with the darker rim. Add a faint soft shadow below. The grey dots of an inactive group stay flat: no glow, no shadow. | REQ-25, REQ-26 | INT-3 |
| INT-5 | modify | `src/web/styles.css` (`.window-button`, current look only) | Pressed with the pointer still over it: the lighter fill, the halo and the vivid symbol of INT-3, and slightly larger with a transform, so no other dot or the logo moves. Drop `brightness(0.85)`. The halo and the larger dot are drawn above the neighbours and are not clipped. | REQ-27, REQ-28, REQ-29, REQ-30 | INT-3, INT-4 |
| INT-6 | modify | `src/web/styles.css` (`.window-button`, current look only) | Fade the highlight of INT-5 in on press, and out in about 0.3 to 0.5 s on release. It also fades out when the pointer leaves the dot before release. | REQ-31, REQ-32, REQ-33 | INT-5 |
| INT-7 | modify | `src/desktop/startup-page.ts` | Give the startup page dots the rest glow, the press highlight and the fades of INT-3 to INT-6, with the values repeated. Change the inline style only: the script and its hash stay as they are. | REQ-34 | INT-3, INT-4, INT-5, INT-6 |

Notes:
- The plan usage button stays at the right end of the top bar (requirements, assumptions of the first fix).
- One code path on macOS, Ubuntu and WSL. Ubuntu changes only by the new distance, the rest glow and the press highlight (knowledge base `wsl-keeps-ubuntu-working`).
- The startup page does not import `src/web`, so it repeats the distance and the values of INT-1 and INT-3.
- REQ-33, "no action": the dots act on click (WindowButtons spec, "Enter and Space act as a click"). A release away from the dot gives no click, so no action code changes. Only the highlight must fade out (INT-6). Today a pressed state can stay on while the pointer is away, so INT-5 applies it only while the pointer is over the dot.
- Inactive window: grey dots stay flat (requirements, gatekeeper decision). Under the pointer they take the active look, so they show the rest glow, and a press shows the highlight (REQ-18).
- Tests are written by the tester, after development. Guidance:
  - `e2e/window-buttons.spec.ts` → in the current look, the red dot starts at the new distance from the left edge, and the gap between the green dot and the logo is the same as before (REQ-21, REQ-22).
  - `e2e/windows-look.spec.ts` → in the Windows 11 look, the window buttons stay flush with the right edge and the logo keeps its place, and their styles do not change (REQ-24, REQ-12).
  - `e2e/window-buttons.spec.ts` → computed styles at rest: the rest glow, the darker rim and the shadow below, in every theme; inactive group with the pointer away: flat grey, no glow, no shadow (REQ-25, REQ-26, REQ-16).
  - `e2e/window-buttons.spec.ts` → mouse down on each dot: lighter fill, scale above 1, a halo in the colour of the dot, a symbol more vivid than on hover. The other dots and the logo keep their place (REQ-27 to REQ-30, REQ-21, REQ-22).
  - `e2e/window-buttons.spec.ts` → the fades: read the transition durations from the computed style, a fade in above 0 and a fade out between 0.3 and 0.5 s. Do not measure the fade with a clock (knowledge base `e2e-load-proof-time-limits`) (REQ-31, REQ-32).
  - `e2e/window-buttons.spec.ts` → mouse down on a dot, move away, mouse up: the highlight is off and the bridge receives no call (REQ-33).
  - `src/desktop/startup-page.test.ts` → the dots start at the new distance; the inline style holds the rest glow, the press highlight and the fades; the script hash is still valid (REQ-23, REQ-34).
  - The existing check that the browser shows no dots and keeps its bar (`plan-mac_title_bar/REQ-25`) keeps its expected values.
  - Only these checks get new expected values: the 14 px distance, the logo place in the current look, the "darker border" and the "darker on press" (`brightness(0.85)`). Every other assertion that runs on Linux today still runs there with the same meaning (knowledge base `macos-keeps-linux-tests`).
  - Each test stays in its current group. A new test that launches Electron goes only in the Electron group (knowledge base `electron-e2e-separate`).
- Update the TopBar, WindowButtons, StartupPage and ThemeTokens specs with the new distance, the rest glow and the press highlight. REQ-2 and REQ-8 are replaced: remove them from "Requirements served", and add REQ-25 to REQ-34.

## Human acceptance

### Scenario: The dots start at the native distance from the edge

- REQ → REQ-21, REQ-22
- Given → the desktop app is open in the macOS look, next to a native Golden Gate window, as in the alignment screenshot
- When → the user compares the left end of the two title bars
- Then → the red dot starts at the same distance from the left edge in both windows
- And → the logo, "Vexel" and the version have moved right with the dots, and the gap between the green dot and the logo is as before

### Scenario: The startup screen dots start at the same distance

- REQ → REQ-23
- Given → the desktop app starts and shows "Starting the backend…"
- When → the user looks at the dots at the left of the bar
- Then → they start at the same distance from the left edge as the dots of the top bar

### Scenario: The Windows 11 top bar does not move

- REQ → REQ-24
- Given → the desktop app is open in the Windows 11 look
- When → the user looks at the two ends of the top bar
- Then → the logo and the window buttons are where they were before this change

### Scenario: A pressed dot lights up like the native one

- REQ → REQ-25, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30, REQ-31, REQ-32
- Given → the desktop app is open in the macOS look, next to the rest glow image and the press frames
- When → the user looks at the dots, then holds the mouse button down on the yellow dot and releases it
- Then → at rest each dot is lighter towards the bottom centre, with a darker rim and a faint shadow below. While held, the yellow dot fades in to a bright lemon, slightly larger, with a yellow halo and a vivid minus, and the other dots do not move
- And → after release the highlight fades out in about half a second, and the window minimizes

### Scenario: Leaving a pressed dot cancels it

- REQ → REQ-33
- Given → the desktop app is open in the macOS look
- When → the user holds the mouse button down on the red dot, moves the pointer away from it, and releases
- Then → the highlight fades out and the window stays open

### Scenario: The startup screen dots glow and light up too

- REQ → REQ-34
- Given → the desktop app starts and shows "Starting the backend…"
- When → the user looks at the dots, then holds the mouse button down on the green dot and moves the pointer away before release
- Then → the dots have the same rest glow and the same press highlight as the dots of the top bar
