---
slug: golden_gate_dots
date: 2026-12-02
spec: .wall-e/analysis/golden_gate_dots.md
status: validated
---

# Requirements — Window dots with the macOS Golden Gate look

Words used below, as in the spec:

- "Dots" → the red, yellow and green window buttons of the macOS-style look (`plan-mac_title_bar` calls them "window buttons").
- "Group" → the three dots together.
- "Golden Gate" → macOS 27. "Golden Gate dots" are its native window dots.
- "Reference screenshot" → `.wall-e/mockups/golden_gate_dots/reference.png`, the screenshot of the request: the native Golden Gate dots above, the current Vexel dots below.
- "Startup screen" → what the desktop window shows while the backend starts, or when it cannot start (`plan-ui_restyle`).
- "Inactive window" → the desktop window does not have the focus.
- "Alignment screenshot" (fix of 2026-12-02) → `.wall-e/mockups/golden_gate_dots/alignment.png`: a native Golden Gate window above, Vexel below.
- "Distance from the edge" → the space between the left edge of the window and the left side of the first dot (red).
- "Press frames" (second fix of 2026-12-02) → `.wall-e/mockups/golden_gate_dots/press-frames.png`: native dots at 10 frames per second while pointed and pressed, read left to right, top to bottom.
- "Rest glow image" (second fix of 2026-12-02) → `.wall-e/mockups/golden_gate_dots/rest-glow.png`: native dots at rest.
- "Press highlight" → how a pressed dot lights up (REQ-27 to REQ-33). "Rest glow" → the inner glow of a dot at rest (REQ-25, REQ-26). Both words come from the request.

## Feature: Golden Gate look

| ID | Requirement |
|----|-------------|
| REQ-1 | Side by side with the reference screenshot, the dots match the Golden Gate dots in colour, border, depth, size and spacing. |
| REQ-2 | Each dot has a border in a darker shade of its own colour. **Replaced by REQ-25 and REQ-26** (second fix of 2026-12-02). |
| REQ-3 | At rest the dots show no symbol. |
| REQ-4 | With the pointer over the group, all three dots show their Golden Gate symbol: × on red, − on yellow, two triangles on green. |
| REQ-5 | Each symbol is dark, in a shade of the colour of its own dot. |
| REQ-6 | The green dot shows outward triangles when a click maximizes the window, and inward triangles when a click restores it. |
| REQ-7 | The dots show no glow on hover. |
| REQ-8 | A pressed dot gets darker. **Replaced by REQ-27 to REQ-33** (second fix of 2026-12-02). |
| REQ-9 | The dots and their symbols are readable on the top bar in the dark and in the light theme. |
| REQ-10 | The dots have the new look on macOS, on Ubuntu and on WSL. |
| REQ-11 | The dots of the startup screen have the same look as the dots of the top bar, at rest, on hover and when pressed. |
| REQ-12 | The Windows 11 look of the window buttons does not change. |
| REQ-13 | The red dot closes the window to the tray, the yellow dot minimizes it, and the green dot maximizes or restores it. |
| REQ-14 | The green dot never opens full screen. |
| REQ-15 | The accessible names and the keyboard focus of the dots do not change. |

## Feature: Inactive window

| ID | Requirement |
|----|-------------|
| REQ-16 | While the window is inactive, the three dots are grey. |
| REQ-17 | When the window becomes active again, the dots get their colours back. |
| REQ-18 | With the pointer over the group of an inactive window, the dots show their colours and their symbols. |
| REQ-19 | The grey dots are visible on the top bar in the dark and in the light theme. |
| REQ-20 | The dots of the startup screen follow REQ-16 to REQ-18 too. |

## Feature: Alignment (fix of 2026-12-02)

Today the first dot starts about 14 px from the left edge of the window. The native Golden Gate dots start about 20 px from it.

| ID | Requirement |
|----|-------------|
| REQ-21 | In the top bar, the distance from the edge of the dots is the one of the native Golden Gate dots in the alignment screenshot. |
| REQ-22 | The logo, the name and the rest of the top bar move right by the same amount as the dots: the space between the green dot and the logo does not change. |
| REQ-23 | On the startup screen, the distance from the edge of the dots is the same as in the top bar. |
| REQ-24 | In the Windows 11 look, the window buttons and the rest of the top bar keep their place. |

## Feature: Rest glow and press highlight (second fix of 2026-12-02)

Human decision: this feature goes into the batch `alignment`, which is reopened. It does not get a batch of its own.

| ID | Requirement |
|----|-------------|
| REQ-25 | At rest each dot has an inner glow, as in the rest glow image: lighter towards the bottom centre, with a darker rim of its own colour. |
| REQ-26 | At rest each dot has a faint soft shadow below it. |
| REQ-27 | A pressed dot has a lighter and brighter fill, as in the press frames: red turns light pink, yellow turns bright lemon, green turns a lighter, brighter green. |
| REQ-28 | A pressed dot is slightly larger than at rest. |
| REQ-29 | A pressed dot has a soft halo of its own colour around it. |
| REQ-30 | The symbol of a pressed dot is more vivid than on hover. |
| REQ-31 | The press highlight fades in when the dot is pressed, it does not appear at once. |
| REQ-32 | After release, the press highlight fades out in about 0.3 to 0.5 s. |
| REQ-33 | If the pointer leaves a pressed dot before release, the press highlight fades out and the dot runs no action. |
| REQ-34 | The dots of the startup screen have the same rest glow and the same press highlight as the dots of the top bar. |

## Assumptions

The gatekeeper validated REQ-1 to REQ-20 and the two features on 2026-12-02.

- **Values (REQ-1, REQ-2, REQ-5).** The request gives no exact values. The implementer takes colours, sizes and spacing from the reference screenshot. This comes from the spec.
- **Themes (REQ-9, REQ-19).** The colours of the dots and of their symbols are the same in both themes. Only the grey of an inactive window may follow the theme. This comes from the spec.
- **Hover on an inactive window (REQ-18).** The dots show colours and symbols, as the native Golden Gate dots do. This comes from the spec.
- **Startup screen (REQ-11, REQ-20).** The spec asks for the new look "wherever the app shows the macOS-style dots". The startup screen shows them, so it gets the same look and the same inactive state. The gatekeeper confirmed it.
- **Order of the features.** "Golden Gate look" comes first. "Inactive window" builds on its colours.

Fix of 2026-12-02. The gatekeeper validated REQ-21 to REQ-24 and confirmed the three assumptions on REQ-22, REQ-23 and REQ-24 on 2026-12-02.

- **Value (REQ-21).** The request gives no exact value. The implementer takes the distance from the alignment screenshot, about 20 px. This comes from the spec.
- **"The rest of the top bar" (REQ-22).** It means what follows the dots on the left: the logo, "Vexel", "for Claude" and the installed version. The plan usage button stays at the right end of the bar: it does not sit after the dots, and the spec does not move the right end.
- **Startup screen (REQ-23).** The spec asks for the new distance "wherever the app shows the macOS-style dots". The startup screen shows them, as for REQ-11 and REQ-20. It has no logo or name, so REQ-22 does not apply to it.
- **Windows 11 look (REQ-24).** The spec keeps the Windows 11 buttons in their place and leaves the Windows 11 look out of scope. The logo of that look has no dots before it, so it does not move either.
- **Browser.** The browser shows no dots, so its top bar does not move (`plan-mac_title_bar/REQ-25`). No new REQ.
- **Same size and gap.** Size and gap of the dots already match the alignment screenshot (spec). REQ-1 stays as it is.

Second fix of 2026-12-02. The gatekeeper validated REQ-25 to REQ-34 and confirmed the assumptions on the inactive window, the green press colour and REQ-33 on 2026-12-02.

- **What is replaced.** REQ-25 and REQ-26 replace the plain darker border of REQ-2. REQ-27 to REQ-33 replace the darker press of REQ-8. REQ-2 and REQ-8 keep their ids and are no longer in force. The "border" of REQ-1 is now the darker rim of REQ-25.
- **Values (REQ-25 to REQ-32).** The request gives no exact values. The implementer takes colours, glow, halo and size from the press frames and the rest glow image. The green press colour is not named by the spec: it follows the same rule as red and yellow, lighter and brighter. This comes from the spec.
- **Pointer leaves before release (REQ-33).** This is an assumption of the spec, as on macOS. It is written as a REQ because it can be checked.
- **Inactive window.** The grey dots of an inactive window (REQ-16) keep their current look: no rest glow, no shadow. On hover they take the active look (REQ-18), so they show the rest glow, and a press shows the press highlight. The native inactive dots of the alignment screenshot are flat grey circles.
- **Group and top bar stay still.** A pressed dot grows over its neighbours, it does not push them. The other dots, the logo and the distance from the edge (REQ-21, REQ-22) do not move during a press. Out of scope, as in the spec: the stretch or bounce animation of the native dots.
- **Themes and platforms.** The rest glow and the press highlight are the same in every theme (REQ-9) and on macOS, Ubuntu and WSL (REQ-10). The Windows 11 look does not change (REQ-12).

## Constraints on the whole plan

These are not REQs. They apply to every REQ above.

- This plan replaces the look set by `plan-ui_restyle/REQ-4` to `REQ-7`, `REQ-9`, and the matching parts of `REQ-37` to `REQ-39`. It also replaces the `plan-mac_title_bar` assumption that the dots keep their colours in an inactive window.
- Every other requirement of `plan-mac_title_bar`, `plan-ui_restyle` and `plan-macos_support` stays true.
- The browser client still shows no dots (`plan-mac_title_bar/REQ-25`).
- REQ-21 to REQ-23 replace the 14 px distance from the edge of the dots, in the top bar and on the startup screen.
- REQ-25 to REQ-34 replace the darker border and the darker press set by REQ-2 and REQ-8.
- Out of scope: drag, double click and resize; the stretch or bounce animation of the native dots; native macOS window buttons, full screen and the tiling menu; the vertical position of the dots and the height of the top bar; the rest of the top bar, apart from its shift to the right (REQ-22).
