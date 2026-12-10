---
module: app
component: SessionRestoreSection
type: UI component
---

# SessionRestoreSection

**Purpose** → the switches of the restore choices, in the "Sessions" menu of the settings popup.

## Contract

Shows, in one card with the look of SoundSection:
- a switch (`role="switch"`) "Restore open sessions at startup", with the hint "The sessions that are open when you quit resume at the next start. Work in progress stops when you quit."
- only when the server gives `startDistributions` (Windows backend) → a switch "Start WSL to restore its sessions", with the hint "Starts a stopped WSL distribution when it had open sessions. When off, those sessions stay in the history." It is disabled while the first switch is off, and keeps showing its saved value.
- each hint describes its switch (`aria-describedby`).
- while the choices load → the first switch alone, off and disabled.
- the load fails → the switch stays disabled, with the error "Could not read these settings."

Actions:
- click on a switch, or Space → the new value shows at once and only that choice is saved (`PUT /api/session-restore`). During the save another click does nothing.
- the save fails → the switch goes back, with the error "Could not save this setting. Try again."

## Dependencies

- SessionRestoreRoute (module sessions), ErrorMessage

## Requirements served

- none of a plan: direct request of the human, 2026-12-10
