---
module: desktop
component: NotificationCenterServer
type: backend service
---

# NotificationCenterServer

**Purpose** → the NotificationServer of SystemNotifications on macOS: it shows the app's notifications in Notification Center through Electron notifications, where Linux uses D-Bus.

## Contract

- `createNotificationCenterServer(createNotification) → NotificationServer` (the port of SystemNotifications).
  - `createNotification({ title, body, silent })` → a new Electron notification, not shown yet. DesktopApp passes `new Notification(options)`; tests give a fake.
  - one server holds all the notifications of the app. Connecting again gives the same server, so a reconnect after a failure keeps the notifications on screen and their ids.
- `capabilities()` → `[]`. Notification Center shows the body as plain text: SystemNotifications does not escape it.
- `notify({ replacesId, summary, body, ... }) → Promise<number>`:
  - it creates a notification with `title` = `summary`, `body` as given and `silent` = `true`, then shows it.
  - resolves with a new id when the notification reports `show`. Ids are 1, 2, 3, … and never reused.
  - rejects with `Error(<message of failed>)` when the notification reports `failed`, for example when the user turned off notifications for the app.
  - rejects with `Error("No reply from Notification Center.")` when neither comes within 5 seconds, and closes that notification, so a late show leaves nothing on screen.
  - after it resolves, the notification of `replacesId` closes, with no close report. Nothing when `replacesId` is `0` or not known. After a rejection, that notification stays.
  - `appName`, `appIcon`, `actions`, `urgency` and `expireTimeoutMs` are ignored: Notification Center takes the app name and icon from the app bundle, and the user chooses banners or alerts in the System Settings.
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

## Dependencies

- SystemNotifications (the `NotificationServer` port)

## Requirements served

- `plan-macos_support/REQ-42`, `plan-macos_support/REQ-43`, `plan-macos_support/REQ-44`, `plan-macos_support/REQ-45`
