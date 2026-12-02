---
slug: golden_gate_dots
date: 2026-12-02
spec: .sdd/analysis/golden_gate_dots.md
status: validated
---

# Requirements — Window dots with the macOS Golden Gate look

Words used below, as in the spec:

- "Dots" → the red, yellow and green window buttons of the macOS-style look (`plan-mac_title_bar` calls them "window buttons").
- "Group" → the three dots together.
- "Golden Gate" → macOS 27. "Golden Gate dots" are its native window dots.
- "Reference screenshot" → `.sdd/mockups/golden_gate_dots/reference.png`, the screenshot of the request: the native Golden Gate dots above, the current Vexel dots below.
- "Startup screen" → what the desktop window shows while the backend starts, or when it cannot start (`plan-ui_restyle`).
- "Inactive window" → the desktop window does not have the focus.

## Feature: Golden Gate look

| ID | Requirement |
|----|-------------|
| REQ-1 | Side by side with the reference screenshot, the dots match the Golden Gate dots in colour, border, depth, size and spacing. |
| REQ-2 | Each dot has a border in a darker shade of its own colour. |
| REQ-3 | At rest the dots show no symbol. |
| REQ-4 | With the pointer over the group, all three dots show their Golden Gate symbol: × on red, − on yellow, two triangles on green. |
| REQ-5 | Each symbol is dark, in a shade of the colour of its own dot. |
| REQ-6 | The green dot shows outward triangles when a click maximizes the window, and inward triangles when a click restores it. |
| REQ-7 | The dots show no glow on hover. |
| REQ-8 | A pressed dot gets darker. |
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

## Assumptions

The gatekeeper validated REQ-1 to REQ-20 and the two features on 2026-12-02.

- **Values (REQ-1, REQ-2, REQ-5).** The request gives no exact values. The implementer takes colours, sizes and spacing from the reference screenshot. This comes from the spec.
- **Themes (REQ-9, REQ-19).** The colours of the dots and of their symbols are the same in both themes. Only the grey of an inactive window may follow the theme. This comes from the spec.
- **Hover on an inactive window (REQ-18).** The dots show colours and symbols, as the native Golden Gate dots do. This comes from the spec.
- **Startup screen (REQ-11, REQ-20).** The spec asks for the new look "wherever the app shows the macOS-style dots". The startup screen shows them, so it gets the same look and the same inactive state. The gatekeeper confirmed it.
- **Order of the features.** "Golden Gate look" comes first. "Inactive window" builds on its colours.

## Constraints on the whole plan

These are not REQs. They apply to every REQ above.

- This plan replaces the look set by `plan-ui_restyle/REQ-4` to `REQ-7`, `REQ-9`, and the matching parts of `REQ-37` to `REQ-39`. It also replaces the `plan-mac_title_bar` assumption that the dots keep their colours in an inactive window.
- Every other requirement of `plan-mac_title_bar`, `plan-ui_restyle` and `plan-macos_support` stays true.
- The browser client still shows no dots (`plan-mac_title_bar/REQ-25`).
- Out of scope: drag, double click and resize; the stretch or bounce animation of the native dots; native macOS window buttons, full screen and the tiling menu; the rest of the top bar.
