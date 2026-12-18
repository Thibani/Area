# Service discovery: `GET /about.json`

The server describes every Service, Action and REAction it offers. Clients build their screens from this
response and never hard-code the catalogue. Public endpoint, no authentication.

## Example

```json
{
  "version": 1,
  "client": { "host": "172.18.0.1" },
  "server": {
    "current_time": 1765281600,
    "services": [
      {
        "id": "discord",
        "name": "Discord",
        "description": "Messages on a Discord server",
        "auth": "oauth2",
        "actions": [
          {
            "id": "new_message",
            "name": "New message",
            "description": "A message is posted in a channel",
            "webhook": false,
            "params": [
              { "name": "channel_id", "type": "string", "description": "Channel to watch", "required": true }
            ],
            "publishes": [
              { "name": "author", "type": "string", "description": "Author's username" },
              { "name": "content", "type": "string", "description": "Message text" }
            ]
          }
        ],
        "reactions": []
      }
    ]
  }
}
```

## Fields

| Field | Type | Meaning |
|---|---|---|
| `version` | number | Schema version of this document (see below) |
| `client.host` | string | IP address of the client that made the request |
| `server.current_time` | number | Server time, Unix seconds |
| `services[].id` | string | Stable identifier (`[a-z][a-z0-9_]*`), unique |
| `services[].name`, `description` | string | Human-readable label and description |
| `services[].auth` | `"none"` \| `"oauth2"` | `oauth2`: the user must connect an account before using the service |
| `actions[]`, `reactions[]` | node | Triggers and effects of the service |
| node `.id` | string | Stable identifier, unique inside its service; a node is referenced as `service_id.node_id` |
| node `.params[]` | `{ name, type, description, required }` | What the user fills in; `type` is `string`, `number` or `boolean` |
| node `.publishes[]` | `{ name, type, description }` | Values the node produces, usable by later nodes through key paths |
| action `.webhook` | boolean | `true`: the service pushes events to `POST /hooks/<workflow id>` (see `server/src/hooks/README.md`), so clients show that URL once the workflow is saved; `false`: the server polls it |

Labels are in English; clients translate them on their side if needed.

## Versioning

- Adding a field, a service or a node keeps the version: clients must ignore fields they don't know.
- Renaming or removing a field, or changing its type or meaning, bumps `version`
  (`ABOUT_SCHEMA_VERSION` in `server/src/registry/about.controller.ts`) and is noted here.

| Version | Change |
|---|---|
| 1 | First version |

## Adding a service

1. Write its module exporting a `ServiceDef` (`server/src/registry/registry.types.ts`): actions and reactions
   with their params, published keys and `execute()` (an action pushed by its service has `receive()`
   instead).
2. Add it to `ALL_SERVICES` in `server/src/registry/services.ts`.

It then appears in `/about.json` and is accepted by the workflow validation, with no other change.
Ids are checked at server startup: a malformed or duplicate id stops the server.
