# Module remote

| Component | Type | Path | Responsibility | Spec |
|-----------|------|------|----------------|------|
| PrivateFiles | backend service | `src/server/remote/private-files.ts` | Folder `remote-access` of the data folder: reads and atomic writes with modes `0700` and `0600` | `specs/private-files.md` |
| PasswordHash | backend function | `src/server/remote/password-hash.ts` | Salted `scrypt` hash of a password, with its parameters; `CredentialCheck`: check of a username and password in constant time, one at a time with a bounded queue | `specs/password-hash.md` |
| RemoteAccessStore | backend service | `src/server/remote/remote-access-store.ts` | Saved settings of remote access: switch, port, username, password hash, public address, optional public port | `specs/remote-access-store.md` |
| RemoteSettingsCheck | backend function | `src/server/remote/remote-settings-check.ts` | `checkRemoteSettings`: accepts the values, with an optional public port, or gives one reason per wrong field | `specs/remote-settings-check.md` |
| CertificateAuthority | backend service | `src/server/remote/certificate-authority.ts` | Creates the local authority, gives its public file and its notice, replaces it on request, and issues the server certificate for the public address | `specs/certificate-authority.md` |
| RemoteListener | backend service | `src/server/remote/remote-listener.ts` | HTTPS port for the remote clients, with its limits; answers what `serve` registers, and refuses everything without it; takes a new certificate with no restart | `specs/remote-listener.md` |
| RemoteAccessControl | backend service | `src/server/remote/remote-access-control.ts` | Starts, restarts and stops the RemoteListener from the saved settings; gives the status, the reason and the full address; renews the server certificate | `specs/remote-access-control.md` |
| RemoteAccessSettingsRoute | REST endpoint | `src/server/remote/remote-access-settings-route.ts` | `GET` and `PUT /api/remote-access/settings`, `GET` and `POST /api/remote-access/certificate`, local listener only: read the settings, save the values, set the switch, download the certificate, create a new one | `specs/remote-access-settings-route.md` |
| RemoteAccessClient | frontend function | `src/web/settings/remote-access-client.ts` | Page calls of RemoteAccessSettingsRoute: load, save, switch, new certificate | `specs/remote-access-client.md` |
| RemoteAccessSection | UI component | `src/web/settings/RemoteAccessSection.tsx` | "Remote access" menu of the settings popup: access switch, status with the address, five fields, router line and "Save", certificate download with its trust steps and notice | `specs/remote-access-section.md` |
| RemoteApplication | backend service | `src/server/remote/remote-application.ts` | Puts the application routes behind RemoteGate on a remote listener, with LoginRoute and AccessKindRoute | `specs/remote-application.md` |
| RemoteGate | backend service (request hook) | `src/server/remote/remote-gate.ts` | Refuses every remote request with no valid login, except a short exact list; Origin check; protection headers | `specs/remote-gate.md` |
| LoginRegister | backend service | `src/server/remote/login-register.ts` | Valid remote logins in memory: token, 24-hour expiry, open connections closed at the end of the login | `specs/login-register.md` |
| LoginBlock | backend service | `src/server/remote/login-block.ts` | Counts the failed logins of each network address and blocks it for 15 minutes after 5 | `specs/login-block.md` |
| LoginRoute | REST endpoint | `src/server/remote/login-route.ts`, `src/server/remote/login-page/` | Login page with its files, `POST /api/login`, `POST /api/logout`, remote listener only | `specs/login-route.md` |
| AccessKindRoute | REST endpoint | `src/server/remote/access-kind-route.ts` | `GET /api/access-kind`: `local` or `remote`, the fixed value of the listener | `specs/access-kind-route.md` |
| useAccessKind | frontend hook | `src/web/remote/access-kind.ts` | Access kind of the page; opens the login page when the login is over; `logOut` | `specs/access-kind-hook.md` |
