---
module: remote
component: RemoteSettingsCheck
type: backend function
---

# RemoteSettingsCheck

**Purpose** → accepts the values of remote access, or gives one reason for each wrong one.

## Contract

- `checkRemoteSettings({ port, username, password, publicAddress, publicPort? }, { localPort, passwordSaved })` → all values are texts, as typed.
  - all valid → `{ ok: true, values }`, with `port` as a number, and `password` absent when the field is empty.
    - `publicPort` → a number, or `undefined` for an empty text. The key is absent when the input has no `publicPort`.
  - else → `{ ok: false, reasons }`, one text for each wrong field and no entry for the others.

| Field | Condition | Reason |
|-------|-----------|--------|
| port | empty | "Enter a port." |
| port | not a whole number from 1 to 65535 | "The port must be a whole number from 1 to 65535." |
| port | the port of the local listener | "Vexel already uses port <port> on this PC. Choose another port." |
| username | empty | "Enter a username." |
| username | over 100 characters | "The username can have at most 100 characters." |
| password | empty, and none saved | "Enter a password." |
| password | under 12 characters | "The password must have at least 12 characters." |
| password | over 128 characters | "The password can have at most 128 characters." |
| publicAddress | empty | "Enter the public address." |
| publicAddress | not valid | "The public address must be an IP address or a domain name, without "https://", port or path." |
| publicPort | not empty, and not a whole number from 1 to 65535 | "The public port must be a whole number from 1 to 65535." |

- valid public address → an IPv4 address, an IPv6 address without brackets or zone, or an ASCII domain name. Not `0.0.0.0` nor `::`, in any written form.
- the spaces around the port, the public address and the public port are ignored. The username and the password are kept as typed.
- the public address is given as a browser writes it: a domain in lower case, an IPv6 address in its short form.
- characters are Unicode code points. The password is counted after NFC.

## Rules and invariants

- the public port can be the port of the local listener.
- an empty password is valid when one is saved: the saved one stays.
- a reason never repeats the password.

## Dependencies

- PasswordHash (`normalizePassword`)

## Requirements served

- `plan-remote_access/REQ-3`, `plan-remote_access/REQ-4`, `plan-remote_access/REQ-5`, `plan-remote_access/REQ-17`, `plan-remote_access/REQ-47`, `plan-remote_access/REQ-48`
