---
request_slug: remote_access
date: 2026-12-25
type: evolution
size: ordinary
reference: .wall-e/analysis/claude_sessions_client.md
---

# Analysis — Remote access to Vexel from the iPhone

## Request

> Voglio poter usare Vexel da remoto. Io dispongo di un IP pubblico, quindi posso esporre verso internet le porte che mi servono per poter appunto fare questo collegamento da remoto. Per il collegamento da remoto intendo che io posso aprire sostanzialmente il front-end del mio iPhone e vedere le sessioni attive sul mio PC. E voglio che ci sia una sezione impostazioni per questo, perché di default deve essere disattivata questa funzionalità, e voglio poter inserire username e password per potermi loggare praticamente da remoto, in modo tale che se qualcuno riesce a fregarmi IP e porta non si può connettere al mio PC perché non ha le credenziali. E le credenziali deve essere possibile settare soltanto dal mio PC, perché ovviamente il cliente è lo stesso, però da una parte risponde sull'host sulla quale gira anche il backend, dall'altra parte invece risponde su un front-end esterno. Pensaci tu a coordinare il flusso e rispondere a eventuali domande.

Added by the human on 2026-12-25:

> Attenzione che forse la porta del backend devi parametrizzarla, perché potenzialmente io su internet espongo una porta diversa da quella effettivamente disponibile.

Added by the human on 2026-12-25, replacing the previous addition:

> Temo di averti detto una cavolata col configurare la porta esposta nell'applicazione, perché di fatto io presumo che le chiamate all'API vadano sulla porta, sull'origin praticamente, cioè su ciò che hai nella barra dell'URL, quindi di fatto dovrebbe funzionare tutto quanto anche senza avere in app una configurazione specifica per la porta. Poi è il router che renderizza nella porta del mio PC corretta.

## Reference

[claude_sessions_client.md](claude_sessions_client.md) → the client that lists and drives the Claude Code sessions. It limits access to the local machine (line 100). It leaves remote access and authentication out of scope (lines 181-182).

Related:
- [desktop_app.md](desktop_app.md) → the desktop app starts the backend, reachable from the local machine only (line 56).
- [settings_dialog.md](settings_dialog.md) → the settings popup and its sections.
- [remote_notifications.md](remote_notifications.md) → "Notifications" is the second-to-last section and "Updates" is the last (lines 54-55).

Changes:
- The user can turn on access from outside the PC, protected by a username and a password.
- The settings popup gets a "Remote access" section, usable only on the PC.
- The main flow of the page works on a phone screen.
- With remote access off, every access rule of the reference stays as it is today.

## Summary

The user turns on remote access on the PC, then opens Vexel in the iPhone browser and logs in. From there the user sees and uses the sessions that run on the PC.

## Requirements

### Functional

Settings section
- The settings popup must have a "Remote access" section, placed before "Notifications".
- The section must have an on/off switch, off by default.
- The section must have fields for the port, the username, the password and the public address.
- The public address is the IP or the domain name that the user opens from outside.
- Remote access must work when the router forwards any other port to the port of the PC, with no setting for it in Vexel.
- The switch must not turn on while the port, the username, the password or the public address is missing or invalid, and the section must say why.
- The section must reject a password shorter than 12 characters.
- The section must show whether a password is set, and never show the password itself.
- The section must show whether remote access is active, and the full address to open on the iPhone, with the port of the PC.
- The section must say to use the router's port in that address when it is different.
- When remote access cannot start, the section must say so and give the reason, for example a port already in use.
- When remote access cannot start, local use must keep working.
- The settings must survive a restart of Vexel, the switch included.

Who can change the settings
- Only a client on the PC itself must be able to see or change the remote access settings.
- The backend must refuse a remote request to read or change them; hiding the section is not enough.
- A remote connection must never count as local, whatever it declares about itself.
- This must also hold for a connection forwarded by the router.

Login
- A remote client must log in with the username and the password before anything else.
- Before login, a remote client must get only the login page: no data and no action, live streams included.
- A failed login must show one generic error that does not say which field was wrong.
- Repeated failed logins must be slowed down or blocked for a time.
- Blocked remote logins must not affect local use.
- A remote login must expire after a limited time, and the client must then ask for the login again.
- A logged-in remote client must have a logout action.
- Use on the PC itself must need no login, as today.

Remote use
- After login, the remote client must offer the same session functions as on the PC: list, open, write, answer permissions, interrupt, start, stop and resume.
- The session list and the open session must update live, as on the PC.
- After a lost connection, for example when the iPhone was locked, the remote client must reconnect by itself while the login is still valid.

Disconnection
- Changing the username or the password must disconnect every remote client at once and end its login.
- Turning the switch off must disconnect every remote client at once and stop answering from outside.
- Disconnecting a remote client must not stop any session on the PC.

Certificate
- Vexel must create its own certificate, with no action from the user.
- The user must be able to save the certificate from the section, to move it to the iPhone.
- The section must list the steps to install and trust the certificate on the iPhone.
- After these steps, the iPhone must open Vexel with no security warning and with live updates working.
- A change of the public address must not require the user to trust a new certificate on the iPhone.
- The normal renewal of the certificate must not require a new trust step while the certificate trusted on the iPhone is valid.

Phone screen
- The main flow must be usable on an iPhone in portrait, with touch and the on-screen keyboard, without zooming or scrolling the page sideways.
- The main flow is: login, session list, open session, reply, answer permissions.
- The user must be able to send Esc, the arrow keys and Ctrl+C from the phone, because its keyboard does not have them.
- The other screens must stay reachable on the phone.
- The layout on the PC must not change.

### Non-functional

- Remote access must never work over an unencrypted connection.
- The password must never be stored in readable form.
- The password must never appear in logs or in error messages.
- The saved certificate file must contain no secret. The secret part must never leave the PC.
- With remote access off, Vexel must be reachable from the local machine only.
- With remote access on, the local access rules of [claude_sessions_client.md](claude_sessions_client.md) (lines 102-111) must stay in force for local use.
- Every new text must be in English, like the rest of the UI.

## Assumptions

Human decision of 2026-12-25:
- The port exposed on the internet can differ from the port that Vexel opens on the PC. The router does the forwarding, and Vexel has no setting for the exposed port.

Gatekeeper decisions:
- This is an evolution, because the reference excluded remote access.
- The remote user has full use of the sessions after login. The request says "usare Vexel da remoto".
- Vexel's own certificate, trusted once on the iPhone, is the only option. It needs no domain name and no other open port.
- Only the main flow is adapted to the phone. The other screens are not redesigned.
- Remote access works only while Vexel runs and the PC is awake.
- There is one user, with one username and one password.

Defaults:
- 12 characters is the minimum password length, because the login is exposed to the whole internet.
- The user opens the port on the router and the firewall. The request says the user can do this.
- "Remote" means every device other than the PC, also one on the home network.

## Constraints

- iOS Safari can refuse live connections to a server whose certificate is not valid, even after the user accepts the warning ([Cockpit](https://cockpit-project.org/running/safari)). The trust step is therefore needed.

## Market trends

- Anthropic's Remote Control already continues a local Claude Code session from claude.ai/code or the Claude mobile app ([Remote Control](https://code.claude.com/docs/en/remote-control)). It does not show the Vexel client.

## Risks

- Whoever has the credentials can run commands on the PC, read its files and drive every session.
- The PC-only settings do not stop an attacker who is already logged in. A command run in a session can act on the PC as the user.
- An open port on the internet is found by automatic scans, even if nobody knows the address. The login page will receive attacks.
- A lost iPhone that is unlocked and still logged in gives access to the PC. Changing the password on the PC ends that access.
- If the secret part of the certificate is stolen from the PC, the thief can imitate other sites to the iPhone that trusts it.
- The trust steps on the iPhone are manual. If the user skips one, the page can open while the live updates fail.
- If the public IP changes, the iPhone cannot reach Vexel until the user updates the address.
- Blocking after failed logins can also keep the real user out for a time during an attack.

## Scope

In scope:
- The "Remote access" section: switch, port, username, password, public address, status, certificate and trust steps.
- Encrypted access from outside, with login, expiry, logout and protection against repeated attempts.
- Full use of the sessions from a remote client.
- The main flow on an iPhone screen.

Out of scope:
- A certificate supplied by the user or issued by a public authority.
- Setup of the router, the firewall or a dynamic domain name.
- Starting Vexel at login, or keeping or waking the PC.
- A native iOS app.
- More than one user, or different permissions for each user.
- Two-factor login and password recovery. A forgotten password is replaced on the PC.
- A history or an alert of remote logins.
- New notifications, or changes to the existing ones.
- A redesign for the phone of the screens outside the main flow.
