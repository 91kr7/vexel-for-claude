---
batch: certificate
feature: Certificate
closed_req: REQ-20, REQ-21, REQ-22, REQ-24, REQ-25
depends: remote-access-settings
---

# Batch — Certificate

The user saves the certificate file of the local authority and trusts it once on the iPhone. A new public address or a renewal then needs no new trust step. The remote listener still refuses every request in this batch.

## What this batch builds

- **Certificate file route** (backend, remote area) → gives the certificate of the authority to the local client.

## Decisions

- **What the file holds.** Only the public certificate of the authority, in DER form, named `vexel-for-claude.cer`. The private keys never leave their folder, and no route reads them.
- **Route.** `GET /api/remote-access/certificate`, on the local listener only, as a download. With no authority yet, it creates it. So the user can trust the certificate before turning the switch on.
- **Save button.** "Save Certificate" in the section. In the desktop app and in the browser it uses the normal download of the page.
- **Trust steps.** The section shows them as a numbered list:
  1. "Send the file to the iPhone, for example with AirDrop or by email."
  2. "Open the file on the iPhone and allow the profile download."
  3. "Open Settings → General → VPN & Device Management, choose the Vexel for Claude profile and tap Install."
  4. "Open Settings → General → About → Certificate Trust Settings and turn on Vexel for Claude."
- **New address.** The authority stays the same. The remote access control already issues a server certificate for the new address when it restarts the listener.
- **Renewal.** While the listener runs, the server certificate is checked once a day. With fewer than 30 days left, a new one is issued and loaded with no restart of the listener.
- **End of the authority.** When fewer than 30 days of the authority remain, the section says that a new certificate is needed. It offers "Create New Certificate" and says that the trust steps must be repeated. Vexel never replaces the authority by itself while it is valid.
- **Expired or unreadable authority.** The start of remote access fails with that reason, and the same button is offered. Vexel does not replace it silently, because the iPhone would then show a warning with no explanation.
- **Tests.**
  - A strict TLS client that trusts only the saved file connects with no error, for an IP and for a domain name. It connects again after an address change and after a renewal, with the same file.
  - The time comes from a clock that the test sets.
  - The file is parsed and holds one certificate and no key.
  - The data folder, ports and own server follow the same rule as in batch remote-access-settings: `AI_CLIENT_DATA_DIR`, free ports, `AI_CLIENT_REMOTE_HOST=127.0.0.1`. Each test stops its server by its PID.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | backend, remote area | Certificate file route of decisions "What the file holds" and "Route". Registered with the other routes of the settings, on the local listener only. | REQ-20, REQ-21 | — |
| INT-2 | modify | the remote access section (web frontend, settings area) | Add "Save Certificate" and the numbered steps of decision "Trust steps". | REQ-20, REQ-22 | INT-1 |
| INT-3 | modify | the certificate authority (backend, remote area) | Keep the same authority across address changes. Report when it is near its end, expired or unreadable, and create a new one only when asked. | REQ-24, REQ-25 | — |
| INT-4 | modify | the remote access control (backend, remote area) | Daily check and renewal of the server certificate on the running listener, as in decision "Renewal". | REQ-25 | INT-3 |
| INT-5 | modify | the remote access settings routes (backend) and the remote access section (web frontend) | Show the notice of decisions "End of the authority" and "Expired or unreadable authority". Add "Create New Certificate", on the local listener only. | REQ-25 | INT-2, INT-3 |

The developer updates the specs of the components above and the index of the module "remote".

## Human acceptance

### Scenario: The user saves the certificate and trusts it on the iPhone

- REQ → REQ-20, REQ-21, REQ-22
- Given → the "Remote access" section is open on the PC
- When → the user presses "Save Certificate" and follows the listed steps on the iPhone
- Then → the iPhone shows "Vexel for Claude" as a trusted certificate
- And → the iPhone shows no private key or password request during the install

### Scenario: A new public address needs no new trust step

- REQ → REQ-24
- Given → the iPhone trusts the certificate, and remote access is active
- When → the user saves another public address on the PC and opens it in Safari
- Then → Safari shows no certificate warning, and the refusal of Vexel answers

### Scenario: A renewal needs no new trust step

- REQ → REQ-25
- Given → the iPhone trusts the certificate, and the server certificate was renewed since then
- When → the user opens the address in Safari
- Then → Safari shows no certificate warning
