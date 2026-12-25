---
batch: installation
feature: Installation on Android, with the login in the installed app
closed_req: REQ-1, REQ-2, REQ-3, REQ-4, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-17, REQ-18, REQ-19
depends: none
---

# Batch — Installation on Android

The user installs Vexel from Chrome on Android. Vexel then opens from its own icon, without the browser bars, and the login stays inside the app.

"The installed app" is Vexel opened from its icon on the phone. It is not the desktop app. "Installed version" in the code is another thing: the version of Vexel on the PC.

## What this batch builds

- **App icons** (backend, remote area) → the icon files that Android shows.
- **Install information** (backend, remote area) → the web app manifest and the addresses that serve it and the icons, on the remote listener only.

## Decisions

Gatekeeper decisions of 2026-12-25:

- **Public files.**
  - The manifest and each icon join the open list of RemoteGate as exact `<method> <path>` entries, with the method `GET`. No folder, no prefix and no pattern.
  - They are static files with the same content for everybody.
  - The rest of the gate does not change. The test that lists every remote route stays valid, and its list of open requests gains only these entries.
- **Login page policy.** The policy of the login page gains only `manifest-src 'self'` and `img-src 'self'`.
- **Manifest.**
  - The start address, the scope and the icon addresses are relative, so any router port works.
  - The scope covers the application and `/login`. So the login, its expiry and the logout stay inside the app.
  - The display is `standalone`, not `fullscreen`.
- **No service worker.**
- **Local client.** The page declares the manifest only in a remote client. The local listener does not serve the manifest.
- **Icons.** PNG files of 192 and 512 px, plus a maskable one of 512 px, made from `src/desktop/icons/vexel-for-claude.svg`. They are files in the repository. No new runtime package.

Planner decisions:

- **Names.** The name is "Vexel for Claude" and the short name is "Vexel".
- **Start address.** It is the application page, not `/login`. Without a login, the gate already sends it to `/login`.
- **Colours.** The background and theme colours of the manifest are the page background of Dark Blue, the first-start theme.
- **Maskable icon.** The gradient fills the whole square, with no transparent corner. The mark stays inside the central circle with a diameter of 80 % of the side, because Android cuts the rest.
- **Android steps in the section.** The certificate part keeps "Save Certificate" and the iPhone steps with their text. A second numbered list for Android follows:
  1. send the file to the phone.
  2. install it in the Android settings as a CA certificate.
  3. open the address of Vexel in Chrome.
  4. choose the installation in the menu of Chrome.
- **Shared texts of the section.** The heading of the certificate part and the certificate notice name only the iPhone today. They must name both phones.

Tests:

- The e2e tests use the browser group. No Electron test.
- With no login, the test asks for each public file, and also for the same address with a query, another case and a trailing slash. Only the exact address answers.
- A test checks the size of each icon, and that the manifest has no version, session or folder.
- A test checks that the local client has no manifest link.
- A test closes the browser context and opens it again with its saved cookies, and finds no login page.
- The installation on Android is a manual check of the user.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | backend, remote area | App icons of decisions "Icons" and "Maskable icon". | REQ-1, REQ-2 | — |
| INT-2 | create | backend, remote area | Install information: manifest of decisions "Manifest", "Names", "Start address" and "Colours", the routes for it and for the icons, and their list of open requests. | REQ-1, REQ-2, REQ-3, REQ-4, REQ-6, REQ-7, REQ-17, REQ-18, REQ-19 | INT-1 |
| INT-3 | modify | `src/server/remote/remote-application.ts` | Register INT-2 on the remote listener, and give its open requests to RemoteGate next to those of LoginRoute. | REQ-1, REQ-6 | INT-2 |
| INT-4 | modify | `src/server/remote/login-route.ts`, `src/server/remote/login-page/` | The login page declares the manifest. Its policy follows decision "Login page policy". | REQ-1 | INT-2 |
| INT-5 | modify | `src/web/AppLayout.tsx` | When the access kind is `remote`, the page declares the manifest. In the local client nothing changes. | REQ-1 | INT-2 |
| INT-6 | modify | `src/web/settings/RemoteAccessSection.tsx` | Android steps and shared texts of the decisions above. The section says nothing about port 443. | REQ-8, REQ-9, REQ-10 | — |

The developer writes the specs of the new components and updates the specs of the modified ones and the indexes.

## Human acceptance

### Scenario: The user installs Vexel from Chrome on Android

- REQ → REQ-1, REQ-2
- Given → the Android phone trusts the certificate, and Chrome shows the login page of Vexel
- When → the user chooses the installation in the menu of Chrome
- Then → the phone shows the Vexel icon with the Vexel name

### Scenario: The user installs Vexel after the login

- REQ → REQ-1
- Given → the user is logged in from Chrome on Android, and Vexel is not installed
- When → the user opens the menu of Chrome
- Then → the menu offers to install Vexel

### Scenario: The app has no browser bars

- REQ → REQ-3, REQ-4
- Given → Vexel is installed, and the router port is not 443
- When → the user opens Vexel from its icon
- Then → Vexel shows with no address bar and no toolbar of the browser
- And → the clock, the battery and the Android navigation are visible

### Scenario: The app keeps the login

- REQ → REQ-17
- Given → the user logged in to the installed app less than 24 hours ago, and Vexel on the PC did not restart
- When → the user closes the app and opens it again
- Then → the session list shows, with no login page

### Scenario: The login ends inside the app

- REQ → REQ-18, REQ-19
- Given → the user is logged in to the installed app
- When → the user presses "Log Out"
- Then → the login page shows inside the app, with no browser tab

### Scenario: A new password disconnects the app

- REQ → REQ-18, REQ-19
- Given → the user is logged in to the installed app
- When → the user saves a new password on the PC
- Then → the login page shows inside the app
- And → the sessions on the PC keep running

### Scenario: The section explains both phones

- REQ → REQ-8, REQ-9, REQ-10
- Given → Vexel is open on the PC
- When → the user opens "Remote access" in the settings
- Then → the section lists the iPhone steps, and the Android steps with the certificate before the installation
- And → the section says nothing about port 443

### Scenario: A person without the login learns nothing

- REQ → REQ-6, REQ-7
- Given → a phone without a login opens the address of Vexel
- When → the person opens the information of the app in the menu of Chrome
- Then → only the name and the icon of Vexel show, with no version, session or folder
