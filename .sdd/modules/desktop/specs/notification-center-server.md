---
module: desktop
component: NotificationCenterServer
type: backend service
---

# NotificationCenterServer

**Purpose** → the NotificationServer of SystemNotifications on macOS and Windows: it shows the app's notifications in Notification Center or the Windows notification centre through Electron notifications, where Linux uses D-Bus.

## Contract

- `createNotificationCenterServer(createNotification, { windows }?) → NotificationServer` (the port of SystemNotifications).
  - `windows` → `true` on Windows, default `false` (macOS). It adds the Windows rules marked below.
  - `createNotification({ title, body, silent, timeoutType? })` → a new Electron notification, not shown yet. DesktopApp passes `new Notification(options)`; tests give a fake.
  - one server holds all the notifications of the app. Connecting again gives the same server, so a reconnect after a failure keeps the notifications on screen and their ids.
- `capabilities()` → `[]`. Notification Center shows the body as plain text: SystemNotifications does not escape it.
- `notify({ replacesId, summary, body, ... }) → Promise<number>`:
  - it creates a notification with `title` = `summary`, `body` as given and `silent` = `true`, then shows it.
  - with `windows` → also `timeoutType` = `"never"` when `expireTimeoutMs` is `0` (needs input: the notification stays until it is closed), else `"default"` (the Windows timeout). Without `windows` there is no `timeoutType`.
  - resolves with a new id when the notification reports `show`. Ids are 1, 2, 3, … and never reused.
  - rejects with `Error(<message of failed>)` when the notification reports `failed`, for example when the user turned off notifications for the app.
  - rejects with `Error("No reply from Notification Center.")` when neither comes within 5 seconds, and closes that notification, so a late show leaves nothing on screen.
  - after it resolves, the notification of `replacesId` closes, with no close report. Nothing when `replacesId` is `0` or not known. After a rejection, that notification stays.
  - `appName`, `appIcon`, `actions` and `urgency` are ignored, and `expireTimeoutMs` too without `windows`: Notification Center takes the app name and icon from the app bundle, and the user chooses banners or alerts in the System Settings. Windows takes them from the Start menu shortcut.
  - with `windows`, a `failed` after the notification resolved its `notify` → one log line `System notification failed: <message of failed>`, then the close listener with its id, and the id is no longer known. Without `windows`, a late `failed` is ignored.
- `closeNotification(id) → Promise<void>` → closes the notification of `id`, with no close report. Nothing when `id` is not known.
- `onActionInvoked(listener(id, actionKey))` → a click on a shown notification calls `listener(id, "default")`, then the close listener with the same `id`.
- `onNotificationClosed(listener(id))` → called when the notification of `id` reports `close` (the user cleared it), and after a click.
- each `on…` call replaces the previous listener of that kind.
- `disconnect()` → nothing: there is no connection, and the notifications stay.

## Rules and invariants

- After a click, a close report, or a `closeNotification`, the id is no longer known: later events of that notification are ignored.
- A notification is reported to the listeners only after it resolved its `notify`.
- It keeps a reference to every known notification, so Electron does not drop it while it is on screen.
- Notifications are silent: the needs-input sound is the app's own chime (SoundRule), under the app's sound switch.
- It imports no Electron value: only Electron types.
- On Windows, a notification that Focus assist (Do not disturb) silences, or that Windows drops with no error, counts as shown: Electron gives no signal, so nothing is logged (TD-4).

## Dependencies

- SystemNotifications (the `NotificationServer` port)

## Requirements served

- `plan-macos_support/REQ-42`, `plan-macos_support/REQ-43`, `plan-macos_support/REQ-44`, `plan-macos_support/REQ-45`
- `plan-windows_native/REQ-41`, `plan-windows_native/REQ-42`, `plan-windows_native/REQ-44`
