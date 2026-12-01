---
module: desktop
component: MenuBarIcon
type: asset
---

# MenuBarIcon

**Purpose** → the TrayIcon image in the macOS menu bar, in two looks: normal, and attention while a session needs input.

## Contract

- `vexel-for-claude-menu-bar.svg` → the normal look: the AppIcon's rounded square, filled, with the letters "VX" cut out.
- `vexel-for-claude-menu-bar-attention.svg` → the attention look: the normal look with a round badge on the top right corner, separated from the square by a transparent gap.
- each look has two PNG files with transparency, named for macOS template images and its 2x screens:
  - `vexel-for-claude-menu-barTemplate.png` (18 × 18 px) and `vexel-for-claude-menu-barTemplate@2x.png` (36 × 36 px).
  - `vexel-for-claude-menu-bar-attentionTemplate.png` (18 × 18 px) and `vexel-for-claude-menu-bar-attentionTemplate@2x.png` (36 × 36 px).

## Rules and invariants

- Every visible pixel of the PNGs is black: only the transparency draws the shape. macOS then draws the icon dark on a light menu bar and light on a dark one.
- The badge has the same colour as the rest of the icon: the gap, not a colour, sets it apart. So the attention look stays readable on both menu bars.
- The two looks match except for the badge and its gap.
- The PNGs are their SVG rendered at 18 and 36 px.
- The file names end with `Template` (and `@2x` for the 2x file), as Electron needs to take an image as a macOS template image and to find its 2x file.

## Dependencies

- AppIcon

## Requirements served

- `plan-macos_support/REQ-35`, `plan-macos_support/REQ-38`
