---
slug: remote_access
date: 2026-12-25
status: validated
---

# Batches — Remote access to Vexel from the iPhone

Requirements → `requirements.md`. Execution order: remote-access-settings → certificate → login → public-port → disconnection → remote-use → any-router-port → phone-screen.

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [remote-access-settings](batches/batch-remote-access-settings.md) | Remote access settings | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-15, REQ-16, REQ-17, REQ-18, REQ-19 | — | certified | The user turns on remote access on the PC |
| [certificate](batches/batch-certificate.md) | Certificate | REQ-20, REQ-21, REQ-22, REQ-24, REQ-25 | remote-access-settings | certified | The user saves the certificate and trusts it on the iPhone |
| [login](batches/batch-login.md) | Login | REQ-12, REQ-13, REQ-14, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30, REQ-31, REQ-32, REQ-33, REQ-37 | certificate | certified | The user logs in from the iPhone |
| [public-port](batches/batch-public-port.md) | Public port | REQ-46, REQ-47, REQ-48, REQ-49, REQ-50, REQ-51, REQ-52, REQ-53 | login | certified | The user opens a different port on the router |
| [disconnection](batches/batch-disconnection.md) | Disconnection of the remote clients | REQ-38, REQ-39, REQ-40 | public-port | certified | A new password disconnects the iPhone |
| [remote-use](batches/batch-remote-use.md) | Remote use of the sessions | REQ-23, REQ-34, REQ-35, REQ-36 | disconnection | certified | The user drives a session from the iPhone |
| [any-router-port](batches/batch-any-router-port.md) | Any router port | REQ-54, REQ-55, REQ-56, REQ-57 | remote-use | certified | The user opens any port on the router |
| [phone-screen](batches/batch-phone-screen.md) | Phone screen | REQ-41, REQ-42, REQ-43, REQ-44, REQ-45 | any-router-port | implemented | The user answers a permission from the iPhone in portrait |

## Assumptions and decisions

Human decision of 2026-12-25:

- **Any router port.** The port on the internet can differ from the port that Vexel opens on the PC, and Vexel has no setting for it. The details are gatekeeper decisions. Details → batch any-router-port.
- **Batch public-port is replaced.** It is certified, but a later human decision of the same day withdrew its requirements. Batch any-router-port removes what it built. Its file stays as a record. The accepted Origin of batch login and the mention of the public port in batch disconnection are replaced too.

Gatekeeper decisions of 2026-12-25. They are not human decisions.

- **Two listeners.** Remote traffic arrives on its own encrypted listener. The listener that receives a request decides whether it is remote. Headers and peer address never decide it. The local listener and `src/server/local-access-guard.ts` do not change. Details → batch remote-access-settings, decision "Remote listener".
- **Refusal by default.** On the remote listener every request needs a valid login, except a short explicit list. Details → batch login, decision "Remote gate".
- **Login token.** Random, in a protected cookie, kept only in server memory. Details → batch login, decision "Login token".
- **Password hash.** Salted slow hash, constant-time comparison, bounded concurrent work. Details → batch remote-access-settings, decision "Password", and batch login, decision "Password check".
- **Private files.** Only the user of the PC can read the settings, the certificates and the private keys. Details → batch remote-access-settings, decision "Files".
- **Certificate.** A local authority trusted once, and a server certificate for the current public address. Details → batch remote-access-settings, decision "Certificates".
- **Tests.** The remote listener can run on 127.0.0.1 with test folders. Details → batch remote-access-settings, decision "Tests".
- **npm package for the certificates.** `@peculiar/x509` (MIT). It creates X.509 certificates on the Web Crypto of Node, with IP names and elliptic keys. Rejected: `node-forge`, which is offered under BSD-3-Clause or GPL-2.0 and has its own cryptography code; the `openssl` command, which differs between Linux and macOS. The gatekeeper checked the registry on 2026-12-25: version 3.1.0, MIT, updated on 2026-10-27. The developer checks the licences of its transitive packages before the install, and reports a problem instead of choosing another package.
- **A "Save" button in the section.** The rest of the popup saves at each change. Here each save can restart the listener or disconnect the iPhone, so all the fields are saved together. The access switch applies at once.
- **Shared terminal size.** One session has one terminal size for all its viewers. The size follows the last device used. Details → batch remote-use, decision "Terminal size".
- **Phone layout condition.** A window of at most 600 px with touch as its main pointer. Details → batch phone-screen, decision "When the phone layout is active".

Planner decisions:

- **Safe order.** The first two batches give an encrypted listener that refuses every request. The application answers from outside only from batch login, where the login exists. Disconnection comes before remote use, so a new password ends every login as soon as possible.
- **Paths of new components.** Later batches modify components that earlier batches create. Their paths do not exist yet. The `where` field names the component, and the developer takes the path from the module index.
- **Module of the new components.** They form a new module, "remote", with its own index.
- **`.archi`.** It says that the server binds to `127.0.0.1` only. Batch remote-access-settings makes this true only for the local listener. The developer reports the line to correct.
- **Source read.** Besides indexes and specs, the planner opened `src/server/main.ts`, `package.json` and `playwright.config.ts`, and searched the README and the entry page. The specs do not say how routes are registered or how the e2e server starts.

## Risks

- The application is new on the internet. The gate and the login are the only protection, so the tests of batch login cover every registered route.
- Some routers hide the address of the caller. Then every remote client has the same address, and an attack also blocks the user (spec, "Risks").
- A flood of logins from many addresses can fill the queue of password checks. The user may then have to try again. Local use is not affected.
- No automatic test runs on iOS. The steps on the iPhone, the on-screen keyboard and the trust of the certificate need the manual check of the user.
- iOS words and menus for the trust steps can change with a new version.

## Departures

None.

## Coverage check

- REQ-46 to REQ-53 are withdrawn. Their rows below record what batch public-port closed.
- Every REQ is served by at least one INT:
  - remote-access-settings → REQ-1 (INT-10), REQ-2 (INT-1, INT-9), REQ-3 (INT-3, INT-9), REQ-4 (INT-3, INT-7, INT-9), REQ-5 (INT-3, INT-9), REQ-6 (INT-7, INT-9), REQ-7, REQ-8 (INT-6, INT-9), REQ-9, REQ-10 (INT-6, INT-8, INT-9), REQ-11 (INT-1, INT-8), REQ-15 (INT-5, INT-6), REQ-16 (INT-1, INT-2), REQ-17 (INT-2, INT-7), REQ-18 (INT-4), REQ-19 (INT-5).
  - certificate → REQ-20 (INT-1, INT-2), REQ-21 (INT-1), REQ-22 (INT-2), REQ-24 (INT-3), REQ-25 (INT-3, INT-4, INT-5).
  - login → REQ-12 (INT-4, INT-6), REQ-13 (INT-7, INT-8), REQ-14 (INT-4, INT-7), REQ-26 (INT-3, INT-5, INT-6), REQ-27 (INT-4, INT-5), REQ-28 (INT-3, INT-5), REQ-29 (INT-1, INT-5), REQ-30 (INT-1, INT-3), REQ-31 (INT-2, INT-4, INT-10), REQ-32 (INT-2, INT-5, INT-9), REQ-33 (INT-6, INT-11), REQ-37 (INT-6).
  - public-port → REQ-46 (INT-4, INT-5, INT-6), REQ-47 (INT-1, INT-2, INT-3), REQ-48 (INT-2, INT-4, INT-6), REQ-49, REQ-50, REQ-51 (INT-3), REQ-52 (INT-6), REQ-53 (INT-1).
  - disconnection → REQ-38 (INT-1, INT-2), REQ-39 (INT-1, INT-3), REQ-40 (INT-1).
  - remote-use → REQ-23 (INT-2, INT-3, INT-4), REQ-34 (INT-7), REQ-35, REQ-36 (INT-1 to INT-6).
  - any-router-port → REQ-54 (INT-1 to INT-4, INT-6 to INT-9), REQ-55 (INT-3, INT-9), REQ-56 (INT-1, INT-2), REQ-57 (INT-5).
  - phone-screen → REQ-41 (INT-1 to INT-4, INT-6, INT-8, INT-9), REQ-42 (INT-5, INT-6, INT-8), REQ-43 (INT-7, INT-8), REQ-44 (INT-2, INT-3, INT-4, INT-10 to INT-13), REQ-45 (INT-1).
- Every INT serves at least one REQ. There is no enabling INT.
- REQs completed across several batches:
  - REQ-12 and REQ-14 → batch remote-access-settings gives a separate listener that refuses everything. They close in login, where a logged-in remote client exists.
  - REQ-23 → batch certificate gives the trusted certificate. It closes in remote-use, where live updates can be checked.
  - REQ-24 → batch remote-access-settings issues the server certificate for the current address. It closes in certificate, where the user can trust the authority.
- REQ-18 and REQ-19 belong to the feature "Certificate" but close in remote-access-settings, because the switch cannot open an unencrypted port.
- REQ-12, REQ-13 and REQ-14 belong to the feature "Remote access settings" but close in login, for the reason above.
- REQ-37 belongs to the feature "Remote use of the sessions" but closes in login. There the shared registration of the routes keeps LocalAccessGuard on the local listener only.
