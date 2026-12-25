---
module: app
component: ApplicationRoutes
type: configuration
---

# ApplicationRoutes

**Purpose** → registers the routes of the application and the built page on a listener.

## Contract

- `registerApplicationRoutes(app, services)` → registers the WebSocket support, then every route of the application on the given shared services, then the files of `webRoot` when the folder exists.
- it can run on several listeners with the same services: all of them see the same sessions.

## Rules and invariants

- the routes for the local listener only are not here: HookEventRoute, the health check, RemoteAccessSettingsRoute (settings and certificate). Server registers them.
- it adds no listener and no timer to a shared service. A route subscribes only for the life of a WebSocket.

## Dependencies

- the routes that Server lists for both listeners

## Requirements served

- `plan-remote_access/REQ-12`, `plan-remote_access/REQ-26`, `plan-remote_access/REQ-33`
