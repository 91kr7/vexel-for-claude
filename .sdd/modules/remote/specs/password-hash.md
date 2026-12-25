---
module: remote
component: PasswordHash
type: backend function
---

# PasswordHash

**Purpose** → turns a password into a salted slow hash, and checks a username and password against the saved ones.

## Contract

- `hashPassword(password) → { algorithm: "scrypt", N, r, p, salt, hash }`
  - `N` = 131072 (2^17), `r` = 8, `p` = 1.
  - `salt` → 16 random bytes in base64, new at each call.
  - `hash` → 32 bytes in base64.
- `normalizePassword(password)` → the text in Unicode NFC. Two forms of the same text give the same hash with the same salt.
- `isPasswordHash(value)` → `true` only for an object with all these fields, whole positive costs and non-empty texts.
- `new CredentialCheck(saved)` → `saved()` gives the current `{ username, password? }`, with `password` a PasswordHash.
  - `check(username, password)` → `true` only when both are right. The username is case-sensitive. `false` with no saved password.
  - every check runs one `scrypt`, also with an unknown username. Both comparisons always run, in constant time.
  - one check runs at a time, and at most 10 wait. `full` → `true` while no further check can wait: `check()` then rejects.

## Rules and invariants

- the hash does not block the server: it runs asynchronously.
- the result holds the parameters, so an old hash can still be checked after a change of the defaults.
- the password is never in the result, in a log or in an error.

## Requirements served

- `plan-remote_access/REQ-16`, `plan-remote_access/REQ-17`, `plan-remote_access/REQ-26`, `plan-remote_access/REQ-28`, `plan-remote_access/REQ-30`
