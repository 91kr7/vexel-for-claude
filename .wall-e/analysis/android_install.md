---
request_slug: android_install
date: 2026-12-25
type: evolution
size: ordinary
reference: .wall-e/analysis/remote_access.md
---

# Analysis — Install Vexel as an application on Android

## Request

> Puoi usare per cortesia SDD-AUTO per far sì che io possa installare l'applicazione da Android non come shortcut per browser ma proprio come applicazione? Ad oggi mi dice che non posso, però se potessi farlo avrei almeno uno schermo più grande perché la barra sopra e quella sotto non ci sarebbero.

## Reference

[remote_access.md](remote_access.md) → a remote client logs in and uses the sessions of the PC from a phone browser. Vexel creates its own certificate, and the user trusts it once on the phone. The analysis covers the iPhone only.

Changes:
- The user can install Vexel on Android from the browser and open it without the browser bars.
- The "Remote access" section also lists the steps for Android.
- Before login, a remote client can also read the public information that the installation needs. This is an exception to "only the login page" (line 69).
- Every other requirement of the reference stays true.

## Summary

The user installs Vexel on an Android phone from Chrome. Vexel then opens from its own icon, without the browser bars, and leaves more screen to the sessions.

## Requirements

### Functional

Installation
- Chrome on Android must offer to install Vexel, once the phone trusts the certificate.
- The installed app must show the Vexel name and icon on the phone.
- The user must be able to install Vexel from the login page, and also after login.

Screen
- The installed app must open without the address bar and the toolbar of the browser.
- This must hold also when Android registers a shortcut instead of a full app.
- This must hold also when the router port is not 443.
- The Android status bar and the Android navigation must stay visible and usable.
- No Vexel content may be hidden behind the Android bars or the on-screen keyboard.

Use without the browser bars
- Every screen must have a visible way back to the previous screen or to the session list.
- The user must be able to load the page again from inside the app, also after a lost connection or a new version of Vexel.
- When the PC cannot be reached while the app is open, the app must say so and offer to try again.

Login
- The installed app must keep the login for the time set by remote access, which is 24 hours.
- Closing and opening the app again within that time must not ask for the login.
- When the login ends, the app must show the login page inside the app, not in a browser tab.
- Logout and disconnection from the PC must work as in the reference.

"Remote access" section
- The section must list the Android steps in this order: trust the certificate, then install Vexel.
- The iPhone steps must stay.
- The section may say that the full app needs port 443 only after a test on the real phone proves it.

### Non-functional

- Before login, only the name, the icons and similar public information may be readable in addition to the login page.
- That information must contain no session data, no version and no folder.
- The installation must not weaken the encryption or the access rules of the reference.
- The layout in a PC browser and in the desktop app must not change.
- Every new text must be in English, like the rest of the UI.

## Assumptions

Fact from the human, 2026-12-25:
- Remote access already works from their real Android phone, with Vexel's own certificate and a router port that is not 443. Android refuses the installation as an app today.

Gatekeeper decisions:
- This is an evolution, because the reference does not cover Android or installation.
- "Proprio come applicazione" means installed from the browser, with its own icon and name and no browser bars. It does not mean a separate APK file.
- "La barra sopra e quella sotto" are the bars of the browser. The Android bars stay, so the user keeps the clock, the battery and the gestures.
- The browser is Chrome on Android.

## Constraints

- Chrome offers the installation only over HTTPS, and only when the site declares a name, a start address, icons of 192 and 512 pixels and an app-like display ([install criteria](https://web.dev/articles/install-criteria)).
- An external service, not Vexel, creates the full app package. When the service is not available or refuses, Chrome creates a shortcut ([installation](https://web.dev/learn/pwa/installation)).

## Risks

- Android can register a shortcut instead of a full app. The shortcut has no entry in the app list of the phone, but the browser bars must still disappear.
- No reliable source says if Chrome creates the full app for a site with a private certificate.
- One user got the full app only after a move to the default port ([chromium-discuss](https://groups.google.com/a/chromium.org/g/chromium-discuss/c/ebh9p7M7P5o)). The router port of the human is not 443.
- Automated tests cannot prove that Android accepts the installation. The final check needs the human's phone.
- When the public address or the router port changes, the installed app stops working. The user must install it again from the new address.
- The reason why Android refuses today is not confirmed. The human did not give the exact message.

## Scope

In scope:
- Installation from Chrome on Android, with name, icon and no browser bars.
- The way back, the reload and the lost-connection message inside the installed app.
- The Android steps in the "Remote access" section.
- The exception for the public information before login.

Out of scope:
- A separate APK file, and publication on the Play Store.
- A native app for Android or iOS.
- Installation on the iPhone or on a PC.
- Guaranteed support for other Android browsers.
- Use without a connection to the PC.
- Notifications from the installed app.
- Hiding the Android status bar or navigation.
- A certificate issued by a public authority.
