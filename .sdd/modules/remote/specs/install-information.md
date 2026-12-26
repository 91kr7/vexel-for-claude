---
module: remote
component: InstallInformation
type: REST endpoint
---

# InstallInformation

**Purpose** → the public information that Chrome on Android needs to install Vexel.

## Contract

- `INSTALL_OPEN_ROUTES` → the requests that need no login: `GET /manifest.webmanifest`, `GET /app-icon-192.png`, `GET /app-icon-512.png`, `GET /app-icon-maskable-512.png`.
- `registerInstallRoutes(app)` → registers these addresses:
  - `GET /manifest.webmanifest` → `200`, `application/manifest+json`, the manifest below.
  - `GET /app-icon-*.png` → `200`, `image/png`, the file of AppIcons with that name.

Manifest:
- `name` "Vexel for Claude", `short_name` "Vexel".
- `start_url` → the application page. Without a login, RemoteGate sends it to `/login`.
- `scope` → every page of Vexel, `/login` included, so the login and the logout stay inside the app.
- `display` → `standalone`: no browser bars, and the Android bars stay visible.
- `orientation` → `portrait`.
- `background_color` and `theme_color` → `#0b1220`, the page background of Dark Blue, the first theme. The manifest is the same for everybody, so StatusBarColor (module app) replaces the colour in the page.
- `icons` → the 192 and 512 px icons with the purpose `any`, and the maskable one with the purpose `maskable`.

## Rules and invariants

- registered on the remote listener only.
- the answers are the same for everybody. They hold no version, session or folder.
- the start address, the scope and the icon addresses are relative, so any router port works.
- there is no service worker.

## Chrome on Android (checked on 2026-12-26)

- Chrome looks for a new manifest at most once a day, when the app opens. Colours and orientation start an update of a WebAPK. The new version comes later, with the app closed, the phone charging and on Wi-Fi.
- an app that Chrome installed as a plain shortcut, not as a WebAPK, keeps its first manifest until a new installation.

## Dependencies

- AppIcons, RemoteGate

## Requirements served

- `plan-android_install/REQ-1`, `plan-android_install/REQ-2`, `plan-android_install/REQ-3`, `plan-android_install/REQ-4`, `plan-android_install/REQ-6`, `plan-android_install/REQ-7`, `plan-android_install/REQ-17`, `plan-android_install/REQ-18`, `plan-android_install/REQ-19`
- `plan-unified_ui/REQ-94`, `plan-unified_ui/REQ-96`
