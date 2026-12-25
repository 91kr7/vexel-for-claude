---
module: remote
component: RemoteApplication
type: backend service
---

# RemoteApplication

**Purpose** → puts Vexel behind the login on a remote listener.

## Contract

- `registerRemoteApplication(app, { publicAddress, logins, block, credentials, registerRoutes })` → registers on the app, in this order:
  1. RemoteGate, with `publicAddress` and with `LOGIN_OPEN_ROUTES` and `INSTALL_OPEN_ROUTES` as the only open requests.
  2. `registerRoutes(app)`, the routes of the application.
  3. LoginRoute, InstallInformation, and AccessKindRoute with `remote`.
- `logins`, `block` and `credentials` are shared by the caller. A new listener keeps the counts and the logins.

## Rules and invariants

- every route that `registerRoutes` adds needs a login.
- it adds no timer and no listener to the shared services.

## Dependencies

- RemoteGate, LoginRoute, InstallInformation, AccessKindRoute, LoginRegister, LoginBlock, PasswordHash (`CredentialCheck`)

## Requirements served

- `plan-remote_access/REQ-26`, `plan-remote_access/REQ-27`, `plan-remote_access/REQ-54`, `plan-remote_access/REQ-56`
- `plan-android_install/REQ-1`, `plan-android_install/REQ-6`
