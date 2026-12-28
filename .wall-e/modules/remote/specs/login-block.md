---
module: remote
component: LoginBlock
type: backend service
---

# LoginBlock

**Purpose** → counts the failed logins of each network address, and tells which addresses are blocked. In memory only.

## Contract

- `new LoginBlock({ now? })` → `now` is the clock, the system one by default.
- `isBlocked(address)` → `true` while the network of the address is blocked.
- `count(address)` → counts one attempt. The caller counts it before the password check. The 5th attempt within 15 minutes blocks the network for 15 minutes from that moment.
- `clear(address)` → forgets the attempts and the block of the network. The caller uses it after a successful login.

Network of an address:
- IPv4 → the address.
- IPv4 written in IPv6 form (`::ffff:a.b.c.d`) → the IPv4 address.
- IPv6 → its /64 network. The zone is ignored.

## Rules and invariants

- after the end of a block the count starts again from zero.
- at most 10,000 networks are kept. A further one removes the oldest entry.

## Requirements served

- `plan-remote_access/REQ-29`, `plan-remote_access/REQ-30`
