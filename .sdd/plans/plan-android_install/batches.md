---
slug: android_install
date: 2026-12-25
status: validated
---

# Batches — Install Vexel as an application on Android

Requirements → `requirements.md`. Execution order: installation → use-without-browser-bars.

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [installation](batches/batch-installation.md) | Installation on Android, with the login in the installed app | REQ-1, REQ-2, REQ-3, REQ-4, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-17, REQ-18, REQ-19 | — | certified | The user installs Vexel from Chrome on Android |
| [use-without-browser-bars](batches/batch-use-without-browser-bars.md) | Use without the browser bars | REQ-5, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15, REQ-16 | installation | implemented | The PC goes off and comes back while the app is open |

Precondition: the code of `plan-remote_access` is in the branch where this plan runs.

## Assumptions and decisions

Gatekeeper decisions of 2026-12-25. They are not human decisions.

- **Public files.** The web app manifest and the icons are open before login, as exact `GET` addresses. Details → batch installation, decision "Public files".
- **Login page policy.** It allows only the manifest and the icons, from the same origin. Details → batch installation, decision "Login page policy".
- **Manifest.** Relative addresses, a scope that covers the application and the login page, and the display `standalone`. Details → batch installation, decision "Manifest".
- **No service worker.** Chrome does not need it to install. A cache on the phone would keep parts of Vexel after the logout. REQ-15 can be met without it.
- **Check before a reload.** The app checks that the PC answers, and only then loads the page again. Details → batch use-without-browser-bars, decision "Reload".
- **Local client.** It declares no manifest, so a browser on the PC does not start to offer the installation.
- **Icons.** Files in the repository, made from the existing icon. No new runtime package.
- **Size of the plan.** Two batches.

Planner decisions:

- **Login joined to the installation.** The feature "Login in the installed app" needs no component of its own. The scope of the manifest and the existing login cookie give it. So batch installation closes it.
- **REQ-5 in the second batch.** It needs the rule that recognizes the installed app, which the second batch creates.
- **Dialogs and side panels (REQ-11, REQ-12).** They are not screens. Each one already has a visible close button, which goes back to a screen with the reload control. The screens are the login page, the list view and the session view, hosted or external.
- **Landscape.** The phone layout is active only up to 600 px of width. A phone in landscape has the layout of the PC, with the list always on screen. The installed app must meet REQ-5 and REQ-12 there too. Details → batch use-without-browser-bars, decision "Landscape".
- **Source read.** Besides indexes and specs, the planner opened `src/server/remote/login-route.ts`, for the policy of the login page, and the SVG icon.

## Risks

- No automatic test proves that Android accepts the installation. REQ-1 to REQ-4 need the check on the human's phone.
- An external service creates the full app, and it can refuse a site with a private certificate. Android then registers a shortcut, which REQ-3 accepts.
- The PC can go off between the check and the load of the page. Then Chrome shows its own error page. The time is very short, and only a service worker would remove this case.
- When Android closes the app and opens it again while the PC is off, Chrome shows its own error page. `requirements.md` accepts this case.

## Departures

None. The spec itself declares the exception of REQ-6.

## Coverage check

- Every REQ is served by at least one INT:
  - installation → REQ-1 (INT-1 to INT-5), REQ-2 (INT-1, INT-2), REQ-3 (INT-2), REQ-4 (INT-2), REQ-6 (INT-2, INT-3), REQ-7 (INT-2), REQ-8 (INT-6), REQ-9 (INT-6), REQ-10 (INT-6), REQ-17 (INT-2), REQ-18 (INT-2), REQ-19 (INT-2).
  - use-without-browser-bars → REQ-5 (INT-1, INT-9), REQ-11 (INT-6), REQ-12 (INT-1, INT-3, INT-5, INT-6, INT-8), REQ-13 (INT-3), REQ-14 (INT-1, INT-2, INT-4, INT-7, INT-8), REQ-15 (INT-2, INT-3, INT-4, INT-8), REQ-16 (INT-2, INT-4, INT-8, INT-10).
- Every INT serves at least one REQ. There is no enabling INT.
- No REQ is completed across the two batches.
- REQ-5 belongs to the feature "Installation on Android" but closes in use-without-browser-bars, for the reason above.
- REQ-17, REQ-18 and REQ-19 belong to the feature "Login in the installed app" but close in installation, for the reason above.
