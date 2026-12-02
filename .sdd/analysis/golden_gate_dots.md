---
request_slug: golden_gate_dots
date: 2026-12-02
type: evolution
size: narrow
reference: .sdd/analysis/ui_restyle.md
---

# Analysis — Window dots with the macOS Golden Gate look

## Request

> usando il workflow sdd puoi farmi il semaforo come su golden gate? nello screen hai il confronto! attenzione che le incone nel semaforo compaiono solo quando ci andiamo sopra [screenshot: /Users/christianmariani/Desktop/Screenshot 2026-12-02 alle 10.25.59.png]

The screenshot shows the native Golden Gate dots at the top, with the pointer over them, and the current Vexel dots below.

## Reference

[ui_restyle.md](ui_restyle.md) (lines 50-58) gave the three window dots a flat look. They are 12px circles with the colours `#e0443c`, `#e8b616` and `#25b033`. They have no gloss and no shadow, and they show a glow on hover. The behaviour comes from [mac_title_bar.md](mac_title_bar.md) (lines 39-46).

Changes:
- The dots take the look of the native macOS Golden Gate dots in place of the flat look.
- The dots turn grey while the window is not active.
- The hover glow goes away.

## Summary

Make the red, yellow and green window dots of Vexel look like the native dots of macOS Golden Gate, as in the reference screenshot. Symbols show only on hover.

## Requirements

### Functional

Look
- The dots must match the Golden Gate dots of the screenshot in colour, border, depth, size and spacing, when the two are compared side by side.
- Each dot must have a border in a darker shade of its own colour, as in the screenshot.
- At rest the dots must show no symbol.
- With the pointer over the group, all three dots must show their Golden Gate symbol: × on red, − on yellow, two triangles on green.
- The symbols must be dark, in the shade of their dot, as in the screenshot.
- The green dot must show outward triangles when a click maximizes, and inward triangles when a click restores.
- The dots must show no glow on hover. A pressed dot must get darker, as today.

Inactive window
- While the window is not active, the three dots must be grey.
- When the window becomes active again, the dots must get their colours back.
- With the pointer over the group of an inactive window, the dots must show their colours and symbols, as on Golden Gate.

Platforms and behaviour
- The new look must apply wherever the app shows the macOS-style dots: macOS, Ubuntu and WSL.
- The Windows 11 look of the window buttons must not change.
- The dots must keep their actions: close to the tray, minimize, maximize or restore. The green dot must never open full screen.

### Non-functional

- The dots and their symbols must be readable on the top bar in the dark and in the light theme.
- The accessible names and the keyboard focus of the dots must not change.

## Assumptions

- The screenshot is the visual reference for colours and sizes. No exact values were given.
- The inactive window shows colours on hover, as the native Golden Gate dots do.
- The colours stay the same in the light and in the dark theme. Only the grey of the inactive state may follow the theme.

## Market trends

- macOS 27 Golden Gate beta 6 replaced the flat dots of Tahoe. The new dots have a slight border, 3D depth and a glass effect ([iThinkDiff](https://www.ithinkdiff.com/macos-27-golden-gate-beta-6-window-controls/), [Daring Fireball](https://daringfireball.net/linked/2026/08/18/golden-gate-27-window-controls), [anderegg.ca](https://anderegg.ca/2026/08/18/golden-gate-beta-6-more-unflattening-please)).

## Scope

In scope:
- The look of the three dots at rest, on hover, when pressed and in an inactive window.
- The Golden Gate symbols on hover.

Out of scope:
- The actions of the dots, drag, double click and resize.
- The stretch or bounce animation of the native Golden Gate dots.
- Native macOS window buttons, full screen and the tiling menu.
- The Windows 11 look and the rest of the top bar.
