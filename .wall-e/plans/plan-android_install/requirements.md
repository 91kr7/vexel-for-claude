---
slug: android_install
date: 2026-12-25
spec: .wall-e/analysis/android_install.md
status: validated
---

# Requirements — Install Vexel as an application on Android

- "The installed app" is Vexel opened from the icon that Chrome puts on the Android phone. It is also "the installed app" when Android registers a shortcut. It is not "the desktop app", which is Vexel on the PC.
- "The browser bars" are the address bar and the toolbar of Chrome. "The Android bars" are the status bar and the navigation of the phone.
- "The section", "the remote client", "the local client" and "the router port" have the meaning of `plan-remote_access`.

## Feature: Installation on Android

| ID | Requirement |
|----|-------------|
| REQ-1 | On a phone that trusts the certificate, Chrome on Android offers to install Vexel from the login page, and also after login. |
| REQ-2 | The installed app has the Vexel name and the Vexel icon on the phone. |
| REQ-3 | The installed app opens without the browser bars, also when Android registers a shortcut and when the router port is not 443. |
| REQ-4 | In the installed app, the Android bars stay visible and usable. |
| REQ-5 | In the installed app, the Android bars and the on-screen keyboard hide no Vexel content that the user cannot scroll into view, and never hide the field or the terminal where the user types. |
| REQ-6 | Before login, a remote client can read only the login page and the public information that the installation needs, such as the name and the icons. |
| REQ-7 | The public information of REQ-6 contains no session data, no Vexel version and no folder of the PC. |
| REQ-8 | The section lists the Android steps in this order: trust the certificate, then install Vexel. |
| REQ-9 | The section still lists the iPhone steps. |
| REQ-10 | The section does not say that the full app needs port 443, unless a test on the real phone has proved it. |

## Feature: Use without the browser bars

| ID | Requirement |
|----|-------------|
| REQ-11 | In the installed app, every screen after login has a visible control that goes back to the previous screen or to the session list. The session list itself needs none. |
| REQ-12 | In the installed app, every screen has a visible control that loads the page again, the login page included. |
| REQ-13 | After an update of Vexel on the PC, the control of REQ-12 loads the new version. |
| REQ-14 | When the PC cannot be reached while the installed app is open, the app says so and offers to try again. |
| REQ-15 | When the PC still cannot be reached, the controls of REQ-12 and REQ-14 keep the user in the app with the message of REQ-14, and never lead to an error page of the browser. |
| REQ-16 | When the PC can be reached again, the control of REQ-14 brings the user back to a working Vexel. |

## Feature: Login in the installed app

| ID | Requirement |
|----|-------------|
| REQ-17 | Within the 24 hours of `plan-remote_access/REQ-31`, closing and opening the installed app does not ask for the login again. |
| REQ-18 | When the login ends, the installed app shows the login page inside the app, not in a browser tab. |
| REQ-19 | In the installed app, the logout and the disconnection from the PC work as in `plan-remote_access/REQ-32`, `REQ-38`, `REQ-39` and `REQ-40`. |

## Assumptions

The spec does not decide these points. "Install action", "Where the new controls appear" and "App opened while the PC is off" are gatekeeper decisions of 2026-12-25. The others are planner defaults.

- **Install action (REQ-1).** The user installs from Chrome, with its menu or its own prompt. Vexel adds no install button. Reason: the spec asks that Chrome offers the installation.
- **Full app or shortcut (REQ-3).** Both results are accepted. Reason: an external service decides, not Vexel.
- **Where the new controls appear (REQ-12, REQ-14).** They are required in the installed app only. Reason: a browser tab already has its own reload, and the layout on the PC must not change.
- **App opened while the PC is off.** REQ-14 covers an app that is already open. When the app starts and the PC cannot be reached, Chrome shows its own error page. Reason: use without a connection to the PC is out of scope.
- **Restart of Vexel (REQ-13, REQ-17).** A restart ends every remote login, as `plan-remote_access` decides. An update restarts Vexel, so the user logs in again after it.
- **Change of public address or router port.** The user installs the app again from the new address. Reason: the spec lists this as a known risk.

## Constraints on the whole plan

These are not REQs. They apply to every REQ above.

- Every new text is in English, like the rest of the UI.
- The layout in a PC browser and in the desktop app does not change.
- The encryption and the access rules of `plan-remote_access` stay in force. REQ-6 is the only exception, and it replaces `plan-remote_access/REQ-27` only for the public information.
- "Updates" stays the last section of the settings popup.
- Automated tests cannot prove REQ-1 to REQ-4 on a real phone. The final check of these REQs needs the human's Android phone.
- Out of scope: what the spec lists under "Out of scope".
