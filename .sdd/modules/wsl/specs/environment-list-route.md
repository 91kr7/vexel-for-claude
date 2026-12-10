---
module: wsl
component: EnvironmentListRoute
type: REST endpoint
---

# EnvironmentListRoute

**Purpose** → gives the page the environments where a session can run: Windows and each WSL distribution with its state. Registered only on a Windows backend.

## Contract

- `GET /api/environments` → `200`, an array:
  - first `{ name: "Windows", distribution: false }`;
  - then one `{ name, distribution: true, running, default }` per distribution of the list, in its order.
  - the list fails → only the Windows entry.

## Rules and invariants

- A read starts no distribution: the list runs only `wsl.exe --list` commands.
- Each request reads a fresh list.

## Dependencies

- WslDistributionList

## Requirements served

- `plan-windows_native/REQ-67`, `plan-windows_native/REQ-68`
