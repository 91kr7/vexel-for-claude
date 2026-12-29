---
module: remote
component: PortraitRequest
type: frontend hook
---

# PortraitRequest

**Purpose** → asks the system to keep the installed app in portrait, also when the app still has an old manifest.

## Contract

- `usePortraitRequest(installedApp)` → React hook, used once, by AppLayout.
  - `installedApp` becomes `true` → one request to lock the orientation to `portrait`.
  - `false` → no request.
- a refusal, or a browser with no orientation lock → nothing: no message and no error.

## Rules and invariants

- the manifest of InstallInformation is the main way to keep portrait. This request is an extra.
- a browser page never asks: a phone in landscape shows the PC interface there.
- the page cannot tell a tablet from a phone, so an installed app on a tablet asks too.

## Chrome on Android (checked on 2026-12-26)

- Chrome accepts the lock only in full screen (Chromium source `ScreenOrientationProvider`, and the Screen Orientation specification). Vexel is `standalone`, so today Chrome refuses it.
- an app that is already installed gets portrait from the manifest: Chrome updates a WebAPK after some time. An app that Chrome installed as a plain shortcut must be installed again.

## Dependencies

- InstalledApp, InstallInformation

## Requirements served

- `plan-unified_ui/REQ-17`, `plan-unified_ui/REQ-96`
