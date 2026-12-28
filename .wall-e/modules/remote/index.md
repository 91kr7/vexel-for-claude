# Module remote

| Component | Type | Path | Responsibility | Spec |
|-----------|------|------|----------------|------|
| PrivateFiles | backend service | `src/server/remote/private-files.ts` | Folder `remote-access` of the data folder: reads and atomic writes with modes `0700` and `0600` | `specs/private-files.md` |
| PasswordHash | backend function | `src/server/remote/password-hash.ts` | Salted `scrypt` hash of a password, with its parameters; `CredentialCheck`: check of a username and password in constant time, one at a time with a bounded queue | `specs/password-hash.md` |
| RemoteAccessStore | backend service | `src/server/remote/remote-access-store.ts` | Saved settings of remote access: switch, port, username, password hash, public address | `specs/remote-access-store.md` |
| RemoteSettingsCheck | backend function | `src/server/remote/remote-settings-check.ts` | `checkRemoteSettings`: accepts the values, or gives one reason per wrong field | `specs/remote-settings-check.md` |
| CertificateAuthority | backend service | `src/server/remote/certificate-authority.ts` | Creates the local authority, gives its public file and its notice, replaces it on request, and issues the server certificate for the public address | `specs/certificate-authority.md` |
| RemoteListener | backend service | `src/server/remote/remote-listener.ts` | HTTPS port for the remote clients, with its limits; answers what `serve` registers, and refuses everything without it; takes a new certificate with no restart; closes the WebSockets that do not answer its pings | `specs/remote-listener.md` |
| RemoteAccessControl | backend service | `src/server/remote/remote-access-control.ts` | Starts, restarts and stops the RemoteListener from the saved settings; ends the logins when the switch goes off; gives the status, the reason and the full address; renews the server certificate | `specs/remote-access-control.md` |
| RemoteAccessSettingsRoute | REST endpoint | `src/server/remote/remote-access-settings-route.ts` | `GET` and `PUT /api/remote-access/settings`, `GET` and `POST /api/remote-access/certificate`, local listener only: read the settings, save the values, set the switch, disconnect the remote clients after a new username or password, download the certificate, create a new one | `specs/remote-access-settings-route.md` |
| RemoteAccessClient | frontend function | `src/web/settings/remote-access-client.ts` | Page calls of RemoteAccessSettingsRoute: load, save, switch, new certificate | `specs/remote-access-client.md` |
| RemoteAccessSection | UI component | `src/web/settings/RemoteAccessSection.tsx` | "Remote access" menu of the settings popup: access switch, status with the address, four fields, router line and "Save", certificate download with its notice and the steps for iPhone and Android | `specs/remote-access-section.md` |
| RemoteApplication | backend service | `src/server/remote/remote-application.ts` | Puts the application routes behind RemoteGate on a remote listener, with LoginRoute, InstallInformation and AccessKindRoute | `specs/remote-application.md` |
| RemoteGate | backend service (request hook) | `src/server/remote/remote-gate.ts` | Refuses every remote request with no valid login, except a short exact list; Origin check, which accepts any port of the public address; protection headers | `specs/remote-gate.md` |
| LoginRegister | backend service | `src/server/remote/login-register.ts` | Valid remote logins in memory: token, 24-hour expiry, open connections closed at the end of the login; ends all the logins in one call | `specs/login-register.md` |
| LoginBlock | backend service | `src/server/remote/login-block.ts` | Counts the failed logins of each network address and blocks it for 15 minutes after 5 | `specs/login-block.md` |
| LoginRoute | REST endpoint | `src/server/remote/login-route.ts`, `src/server/remote/login-page/` | Login page with its files, `POST /api/login`, `POST /api/logout`, remote listener only | `specs/login-route.md` |
| InstallInformation | REST endpoint | `src/server/remote/install-information.ts` | Web app manifest (portrait, colours of Dark Blue) and icon addresses that Android needs to install Vexel, open without a login, remote listener only | `specs/install-information.md` |
| AppIcons | static files | `src/server/remote/app-icons/` | PNG icons of the app installed on Android | `specs/app-icons.md` |
| AccessKindRoute | REST endpoint | `src/server/remote/access-kind-route.ts` | `GET /api/access-kind`: `local` or `remote`, the fixed value of the listener | `specs/access-kind-route.md` |
| WakeSignal | frontend service | `src/web/remote/wake-signal.ts` | Tells the live connections of a remote page to open again after the page was hidden or the network returned | `specs/wake-signal.md` |
| useAccessKind | frontend hook | `src/web/remote/access-kind.ts` | Access kind of the page; opens the login page when the login is over; `logOut` | `specs/access-kind-hook.md` |
| InstalledApp | frontend service | `src/web/remote/installed-app.ts`, `src/web/styles.css` | Says when the page runs in the app installed on the phone, for components and styles; its styles outside the phone layout | `specs/installed-app.md` |
| PortraitRequest | frontend hook | `src/web/remote/portrait-request.ts` | Asks the system to keep the installed app in portrait, and ignores a refusal | `specs/portrait-request.md` |
| ReachCheck | frontend service | `src/web/remote/reach-check.ts` | Checks in the installed app whether the PC answers | `specs/reach-check.md` |
| useSafeReload | frontend hook | `src/web/remote/safe-reload.ts` | Loads the page again only when the PC answers | `specs/safe-reload.md` |
| ReloadButton | UI component | `src/web/remote/ReloadButton.tsx` | "Reload" button, shown only in the installed app | `specs/reload-button.md` |
| UnreachableMessage | UI component | `src/web/remote/UnreachableMessage.tsx` | Full-page message "Cannot reach the PC." with "Try Again" | `specs/unreachable-message.md` |
