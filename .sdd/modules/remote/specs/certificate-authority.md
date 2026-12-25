---
module: remote
component: CertificateAuthority
type: backend service
---

# CertificateAuthority

**Purpose** → creates the local certificate authority of Vexel and the server certificate for the public address.

## Contract

- `new CertificateAuthority({ files, now? })` → `now` is the clock, the system one by default.
- `serverCredentials(publicAddress) → { key, cert }` in PEM form.
  - no authority saved → creates and saves it first.
  - the saved server certificate is used again when the authority signed it, it names this address, and at least 30 days remain.
  - else, or when the saved one is missing or broken → issues and saves a new one.
  - rejects when the authority is expired or broken, or when a file cannot be written.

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
- a saved authority is never replaced, whatever its state: the iPhone trusts that one.
- a TLS client that trusts only the authority accepts the server certificate for its address.

## Dependencies

- PrivateFiles, the package `@peculiar/x509`, which needs `reflect-metadata`

## Requirements served

- `plan-remote_access/REQ-18`
