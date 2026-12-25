---
module: remote
component: CertificateAuthority
type: backend service
---

# CertificateAuthority

**Purpose** → creates the local certificate authority of Vexel, gives its public file, and issues the server certificate for the public address.

## Contract

- `new CertificateAuthority({ files, now? })` → `now` is the clock, the system one by default.
- `serverCredentials(publicAddress) → { key, cert }` in PEM form.
  - no authority saved → creates and saves it first.
  - the saved server certificate is used again when the authority signed it, it names this address, and it has at least 30 days left or ends with the authority.
  - else, or when the saved one is missing or broken → issues and saves a new one.
  - rejects with `UnusableAuthorityError` when the authority is expired or unreadable. Its `state` is `"expired"` or `"unreadable"`.
  - rejects when a file cannot be written.
- `certificateFile()` → the certificate of the authority in DER form, without its key.
  - no authority saved → creates and saves it first.
  - rejects like `serverCredentials`.
- `notice()` → what the user must know about the saved authority. It never rejects.
  - `undefined` → no authority yet, or 30 days or more left.
  - `"ending"` → still valid, with fewer than 30 days left.
  - `"expired"` → its end has passed.
  - `"unreadable"` → the file cannot be read, is not complete, or its key does not match.
- `replace()` → creates and saves a new authority, only when `notice()` is not `undefined`. Else it changes nothing.

Authority (`authority.pem`, certificate and private key):
- name "Vexel for Claude", valid 10 years.
- critical basic constraints: an authority, path length 0. Key usage: certificate signing only. Extended key usage: server authentication.

Server certificate (`server.pem`, certificate and private key):
- valid 397 days, or until the end of the authority when that comes first.
- the public address is the only subject alternative name, as an IP or DNS entry.
- not an authority. Key usage: digital signature. Extended key usage: server authentication.

## Rules and invariants

- all keys are ECDSA P-256, all signatures use SHA-256.
- both certificates start one day in the past.
- only `replace()` replaces a saved authority, because the iPhone trusts that one. A new address or a renewal keeps it.
- the calls on one instance run one at a time. So calls at the same moment never create two authorities, and two `replace()` calls create one.
- a TLS client that trusts only the authority accepts the server certificate for its address.

## Dependencies

- PrivateFiles, the package `@peculiar/x509`, which needs `reflect-metadata`

## Requirements served

- `plan-remote_access/REQ-18`, `plan-remote_access/REQ-20`, `plan-remote_access/REQ-21`, `plan-remote_access/REQ-24`, `plan-remote_access/REQ-25`
