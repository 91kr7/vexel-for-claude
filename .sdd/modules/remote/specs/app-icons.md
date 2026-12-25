---
module: remote
component: AppIcons
type: static files
---

# AppIcons

**Purpose** → the icons that Android shows for the installed app.

## Contract

- `app-icon-192.png` → 192 × 192 px.
- `app-icon-512.png` → 512 × 512 px.
- `app-icon-maskable-512.png` → 512 × 512 px, for the icon shape of the phone.

## Rules and invariants

- all three show the drawing of `src/desktop/icons/vexel-for-claude.svg`. A change of that drawing needs new files.
- the maskable icon has no transparent pixel: the gradient fills the square. Its mark stays inside the central circle with a diameter of 80 % of the side.

## Requirements served

- `plan-android_install/REQ-1`, `plan-android_install/REQ-2`
