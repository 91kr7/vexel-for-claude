---
module: remote
component: RemoteAccessSection
type: UI component
---

# RemoteAccessSection

**Purpose** → the "Remote access" menu of the settings popup: the access switch, its status and the four values.

## Contract

Description:
- one card, with the look of the other settings cards: the switch, the reason why it is locked, the status, the four fields, then "Save".

Shows:
- a switch (`role="switch"`) "Allow remote access". `aria-checked` follows the saved value.
- the status (`role="status"`): "Off", "Active: <full address>" or "Not active: <reason>".
- the fields "Port", "Username", "Password" and "Public address", with the saved values. "Password" has `type="password"` and `autocomplete="new-password"`, and starts empty.
- next to "Password": "Password set" or "No password set".
- under a field, the reason that the backend gave for it, as an ErrorMessage. The field then has `aria-invalid="true"`, and the reason is in its description.
- it loads the settings at mount. Until then the controls are disabled. A failed load shows "Could not load the remote access settings." and the controls stay disabled.

Actions:
- "Save" → saves the four values together. Until the answer, the button shows a spinner and the fields are read-only.
  - saved → the fields show the saved values, "Password" is empty and the reasons go.
  - refused → the reasons show, and the typed values stay.
  - failed → "Could not save the settings. Try again."
- click on the switch → applies at once, on the saved values. Text typed in the fields stays.
  - failed → "Could not change remote access. Try again."
- typing in a field → its reason goes.

Switch lock, only while the switch is off:
- a field holds an edit that is not saved → "Save your changes before you turn on remote access."
- else, a value was never saved → "Before you turn on remote access, save the missing values: <names>."
- the switch is then disabled, and this text is its description.

## Rules and invariants

- while the switch is on it is never locked, also with an edit that is not saved.
- a press on the switch or on "Save" during a running request does nothing.
- "Save" works also with no edit, so the user can try a failed start again.
- the section checks no value: every reason comes from the backend.
- the saved password is never shown.
- typed values that are not saved are lost when another menu shows or the popup closes.

## Dependencies

- RemoteAccessClient, ErrorMessage, ProgressIndicator (Spinner) (module app)

## Requirements served

- `plan-remote_access/REQ-2`, `plan-remote_access/REQ-3`, `plan-remote_access/REQ-4`, `plan-remote_access/REQ-5`, `plan-remote_access/REQ-6`, `plan-remote_access/REQ-7`, `plan-remote_access/REQ-8`, `plan-remote_access/REQ-9`, `plan-remote_access/REQ-10`
