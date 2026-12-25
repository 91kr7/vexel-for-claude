---
module: remote
component: PasswordHash
type: backend function
---

# PasswordHash

**Purpose** → turns a password into a salted slow hash.

## Contract

- `hashPassword(password) → { algorithm: "scrypt", N, r, p, salt, hash }`
  - `N` = 131072 (2^17), `r` = 8, `p` = 1.
  - `salt` → 16 random bytes in base64, new at each call.
  - `hash` → 32 bytes in base64.
- `normalizePassword(password)` → the text in Unicode NFC. Two forms of the same text give the same hash with the same salt.
- `isPasswordHash(value)` → `true` only for an object with all these fields, whole positive costs and non-empty texts.

## Rules and invariants

- the hash does not block the server: it runs asynchronously.
- the result holds the parameters, so an old hash can still be checked after a change of the defaults.
- the password is never in the result, in a log or in an error.

## Requirements served

- `plan-remote_access/REQ-16`, `plan-remote_access/REQ-17`
