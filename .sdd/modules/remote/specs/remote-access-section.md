---
module: remote
component: RemoteAccessSection
type: UI component
---

# RemoteAccessSection

**Purpose** → the "Remote access" menu of the settings popup: the access switch, its status, the values and the certificate for the iPhone.

## Contract

Description:
- one card, with the look of the other settings cards: the switch, the reason why it is locked, the status, the five fields, the router line, "Save", then the certificate part.

Shows:
- a switch (`role="switch"`) "Allow remote access". `aria-checked` follows the saved value.
- the status (`role="status"`): "Off", "Active: <full address>" or "Not active: <reason>".
- the fields "Port", "Username", "Password", "Public address" and "Public port", in this order, with the saved values. "Password" has `type="password"` and `autocomplete="new-password"`, and starts empty.
- next to "Password": "Password set" or "No password set".
- under "Port": "Vexel opens this port on this PC."
- under "Public port": "The port you open on the router. Leave it empty if it is the same as Port."
- these help texts are in the description of their fields, also when there is a reason.
- under the fields, only with a saved port: "On the router, forward port <public port> to port <port> of this PC." It shows the saved values. Without a saved public port, it shows the port twice.
- under a field, the reason that the backend gave for it, as an ErrorMessage. The field then has `aria-invalid="true"`, and the reason is in its description.
- the certificate part, under the heading "Certificate for the iPhone":
  - "Save Certificate", a link that downloads `vexel-for-claude.cer`. It is absent until the settings load, and while the certificate is expired or unreadable.
  - the trust steps, always shown as a numbered list:
    1. "Send the file to the iPhone, for example with AirDrop or by email."
    2. "Open the file on the iPhone and allow the profile download."
    3. "Open Settings → General → VPN & Device Management, choose the Vexel for Claude profile and tap Install."
    4. "Open Settings → General → About → Certificate Trust Settings and turn on Vexel for Claude."
- the certificate notice, only when the backend gives one, with the button "Create New Certificate":
  - ending → "The certificate ends in less than 30 days."
  - expired → "The certificate has expired."
  - unreadable → "The saved certificate cannot be read."
  - then, for all three → "Create a new one, save it and repeat the steps below. The iPhone can connect again only after these steps."
- it loads the settings at mount. Until then the controls are disabled. A failed load shows "Could not load the remote access settings." and the controls stay disabled.

Actions:
- "Save" → saves the values together. Until the answer, the button shows a spinner and the fields are read-only.
  - saved → the fields show the saved values, "Password" is empty and the reasons go.
  - refused → the reasons show, and the typed values stay.
  - failed → "Could not save the settings. Try again."
- click on the switch → applies at once, on the saved values. Text typed in the fields stays.
  - failed → "Could not change remote access. Try again."
- "Save Certificate" → the normal download of the page. The switch can be off.
- "Create New Certificate" → creates it, with a spinner until the answer. Then the notice goes and the status follows. Text typed in the fields stays.
  - failed → "Could not create the certificate. Try again."
- a failed "Save" or a failed switch change → the message shows, and the section loads the settings again. The switch, the status and the other saved values then follow the backend. The message and the text typed in the fields stay.
  - this load fails → nothing changes.
  - a new action started before its answer → the answer is ignored.
- typing in a field → its reason goes.

Switch lock, only while the switch is off:
- a field holds an edit that is not saved → "Save your changes before you turn on remote access."
- else, a value was never saved → "Before you turn on remote access, save the missing values: <names>."
- the switch is then disabled, and this text is its description.

## Rules and invariants

- while the switch is on it is never locked, also with an edit that is not saved.
- a press on the switch, on "Save" or on "Create New Certificate" during a running request does nothing.
- "Save" works also with no edit, so the user can try a failed start again.
- an empty "Public port" does not lock the switch.
- the section checks no value: every reason comes from the backend.
- the saved password is never shown.
- typed values that are not saved are lost when another menu shows or the popup closes.

## Dependencies

- RemoteAccessClient, ErrorMessage, ProgressIndicator (Spinner) (module app)

## Requirements served

- `plan-remote_access/REQ-2`, `plan-remote_access/REQ-3`, `plan-remote_access/REQ-4`, `plan-remote_access/REQ-5`, `plan-remote_access/REQ-6`, `plan-remote_access/REQ-7`, `plan-remote_access/REQ-8`, `plan-remote_access/REQ-9`, `plan-remote_access/REQ-10`, `plan-remote_access/REQ-20`, `plan-remote_access/REQ-22`, `plan-remote_access/REQ-25`, `plan-remote_access/REQ-46`, `plan-remote_access/REQ-48`, `plan-remote_access/REQ-52`
