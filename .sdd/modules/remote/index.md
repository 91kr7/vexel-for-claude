# Module remote

| Component | Type | Path | Responsibility | Spec |
|-----------|------|------|----------------|------|
| PrivateFiles | backend service | `src/server/remote/private-files.ts` | Folder `remote-access` of the data folder: reads and atomic writes with modes `0700` and `0600` | `specs/private-files.md` |
| PasswordHash | backend function | `src/server/remote/password-hash.ts` | Salted `scrypt` hash of a password, with its parameters | `specs/password-hash.md` |
| RemoteAccessStore | backend service | `src/server/remote/remote-access-store.ts` | Saved settings of remote access: switch, port, username, password hash, public address | `specs/remote-access-store.md` |
| RemoteSettingsCheck | backend function | `src/server/remote/remote-settings-check.ts` | `checkRemoteSettings`: accepts the four values or gives one reason per wrong field | `specs/remote-settings-check.md` |
| CertificateAuthority | backend service | `src/server/remote/certificate-authority.ts` | Creates the local authority once and issues the server certificate for the public address | `specs/certificate-authority.md` |
| RemoteListener | backend service | `src/server/remote/remote-listener.ts` | HTTPS port for the remote clients, with its limits; refuses every request with `403` | `specs/remote-listener.md` |
| RemoteAccessControl | backend service | `src/server/remote/remote-access-control.ts` | Starts, restarts and stops the RemoteListener from the saved settings; gives the status, the reason and the full address | `specs/remote-access-control.md` |
| RemoteAccessSettingsRoute | REST endpoint | `src/server/remote/remote-access-settings-route.ts` | `GET` and `PUT /api/remote-access/settings`, local listener only: read the settings, save the values, set the switch | `specs/remote-access-settings-route.md` |
| RemoteAccessClient | frontend function | `src/web/settings/remote-access-client.ts` | Page calls of RemoteAccessSettingsRoute: load, save, switch | `specs/remote-access-client.md` |
| RemoteAccessSection | UI component | `src/web/settings/RemoteAccessSection.tsx` | "Remote access" menu of the settings popup: access switch, status with the address, four fields and "Save" | `specs/remote-access-section.md` |
