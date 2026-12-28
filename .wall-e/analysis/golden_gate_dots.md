---
request_slug: golden_gate_dots
date: 2026-12-02
type: evolution
size: narrow
reference: .wall-e/analysis/ui_restyle.md
---

# Analysis — Window dots with the macOS Golden Gate look

## Request

> usando il workflow sdd puoi farmi il semaforo come su golden gate? nello screen hai il confronto! attenzione che le incone nel semaforo compaiono solo quando ci andiamo sopra [screenshot: /Users/christianmariani/Desktop/Screenshot 2026-12-02 alle 10.25.59.png]

The screenshot shows the native Golden Gate dots at the top, with the pointer over them, and the current Vexel dots below.

Fix request, same day: "vi è un disallineamento in merito agli allineamenti [screenshot: /Users/christianmariani/Desktop/Screenshot 2026-12-02 alle 12.13.13.png]". This screenshot shows a native Golden Gate window above and Vexel below. Size and gap of the dots match. The Vexel dots start about 14 px from the left edge of the window, the native ones about 20 px. The human decided to move the Vexel dots right.

Second fix request, same day: "riesci ad analizzare questo video? vorrei lo stesso effetto al click sui semafori! se noti hanno tipo un effetto highlight. inoltre se analizzi bene l'immagine c'è una sorta di effetto glow che mi piacerebbe implementassi mediante flusso /sdd-auto riaprendo l'ultimo batch! [video: /Users/christianmariani/Movies/2026-12-02 14-02-47.mov; still image: /Users/christianmariani/Desktop/Screenshot 2026-12-02 alle 14.04.00.png]". In the video a pressed native dot lights up, with a halo, and fades back after release. In the still image each dot at rest has an inner glow.

## Reference

[ui_restyle.md](ui_restyle.md) (lines 50-58) gave the dots a flat look: 12px circles in `#e0443c`, `#e8b616` and `#25b033`, with no gloss, no shadow and a glow on hover. Their behaviour comes from [mac_title_bar.md](mac_title_bar.md) (lines 39-46). Changes: the Golden Gate look replaces the flat look, the dots turn grey in an inactive window, the hover glow goes away, and the dots start at the native distance from the window edge. Each dot gets an inner glow at rest, and a pressed dot lights up instead of getting darker.

## Summary

Make the red, yellow and green window dots of Vexel look like the native dots of macOS Golden Gate, as in the reference screenshot. Symbols show only on hover.

## Requirements

### Functional

Look
- The dots must match the Golden Gate dots of the screenshot in colour, border, depth, size and spacing, when the two are compared side by side.
- The first dot must start at the same distance from the left edge of the window as the native Golden Gate dots.
- The logo, the name and the rest of the top bar must move right by the same amount as the dots.
- Each dot must have an inner glow at rest: lighter towards the bottom centre, a darker rim of its own colour, and a faint soft shadow below.
- At rest the dots must show no symbol.
- With the pointer over the group, all three dots must show their Golden Gate symbol: × on red, − on yellow, two triangles on green.
- The symbols must be dark, in the shade of their dot, as in the screenshot.
- The green dot must show outward triangles when a click maximizes, and inward triangles when a click restores.
- The dots must show no glow on hover. A pressed dot must light up: a lighter, brighter fill (red to light pink, yellow to bright lemon), a slightly larger size, a soft halo of its own colour and a more vivid symbol.
- The highlight must fade in on press and fade out in about 0.3–0.5 s after release.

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

- The screenshots are the visual reference for colours, sizes and the distance from the edge (about 20 px). No exact values were given.
- The inactive window shows colours on hover, as the native Golden Gate dots do.
- The colours stay the same in the light and in the dark theme. Only the grey of the inactive state may follow the theme.
- If the pointer leaves a pressed dot before release, the highlight fades out and no action runs, as on macOS.

## Scope

In scope:
- The look of the three dots at rest, on hover, when pressed and in an inactive window.
- The Golden Gate symbols on hover.
- The distance of the dots from the left edge of the window, and the matching shift of the top bar.

Out of scope:
- The vertical position of the dots and the height of the top bar.
- The actions of the dots, drag, double click and resize.
- The stretch or bounce animation of the native Golden Gate dots.
- Native macOS window buttons, full screen and the tiling menu.
- The Windows 11 look. The rest of the top bar, apart from its shift to the right.
