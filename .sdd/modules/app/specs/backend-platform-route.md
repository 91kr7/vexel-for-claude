---
module: app
component: BackendPlatformRoute
type: REST endpoint
---

# BackendPlatformRoute

**Purpose** → the backend platform signal: a script that the page loads before its first paint, and that tells whether the backend runs natively on Windows. The name says "backend platform" because the client already uses "host" for hosted sessions.

## Contract

- `backendPlatformOf(platform) → 'windows' | 'other'` → `'windows'` only for `win32`. Linux (WSL included), macOS and every other platform → `'other'`.
- `registerBackendPlatformRoute(app, platform = process.platform)`.
- `GET /api/backend-platform.js` → always `200`, a classic script:
  - header `content-type: text/javascript; charset=utf-8`, header `cache-control: no-store`.
  - effect when the page runs it → the page root (`document.documentElement`) carries `data-backend-platform` with the value of `backendPlatformOf(platform)`.

## Rules and invariants

- Every call of the same server start gives the same script. It makes no network call and reads no file.
- LocalAccessGuard applies as to every route. A `<script>` tag of the page sends no Origin, so the page's own load passes.
- A Windows browser that opens the backend under WSL gets `other`: the signal follows the backend, not the browser.

## Dependencies

- LocalAccessGuard

## Requirements served

- `plan-windows_native/REQ-25`, `plan-windows_native/REQ-29`
