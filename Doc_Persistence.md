# Area - Persistence Technology Selection

> **Revision (2026-12-07):** the team replaced MongoDB with **PostgreSQL + TypeORM** to have relational integrity enforced by the database (foreign keys, cascades, unique constraints) instead of by server code. See [ADR-0002](docs/adr/0002-postgresql.md). The comparison below is kept as the original Plan decision ([ADR-0001](docs/adr/0001-mongodb.md)).

## 1. Context and needs

For our project, we chose to use MongoDB as the database, accessed from the NestJS server through Mongoose. This document compares the needs of the project, the alternatives we compared, the evidence we produced and the trade offs we accepted.

Only the application server talks to the database. The web client (Vue) and the mobile client (Flutter) never access it directly: they go through the API described by the openAPI contract. The database runs in its own container, next to the server, inside the Docker compose.

Here are the requirements we identified from the subject, which drove us to this choice :

- Store the users, their local accounts and the identities linked through OIDC
- Store the OAuth tokens of each user safely, since the server uses them while the user is away
- Store the workflows, whose number of nodes is not limited and whose shape varies (condition or not, branches, data mappings)
- Never treat the same event twice, even after a restart of the server
- Keep the history of what each workflow did, so both clients can show it
- Change the data model easily while the project evolves
- Built and run with a Docker compose, and easy to back up and restore

## 2. Database : MongoDB

Our team chose MongoDB because a workflow is naturally a document: it is read and saved in one piece, with its trigger, its nodes and its condition. Most of the team has already used MongoDB, and it has an official integration with NestJS, so the server and the database fit together without extra work.

Here are the comparisons we made before taking our decision :

| | MongoDB | PostgreSQL | MySQL / MariaDB |
|---|---|---|---|
| For | A workflow is stored as one document, no joins needed. Flexible model, easy to change during the project. Official NestJS integration (Mongoose). Already used by most of the team. | Very reliable. Strong links between tables (foreign keys). Can also store JSON (JSONB). Very good security tools. | Very popular and simple. Lots of tutorials. Strong links between tables. |
| Against | No foreign keys: links between data must be handled by the server. Transactions need a specific setup (replica set). Security must be enabled by hand. | Workflows would be split into JSON columns or several tables. Every change of model needs a migration. Less known by the team. | Weaker support for JSON, which does not fit our workflows well. Every change of model needs a migration. |

Speed was not a deciding factor: all three are fast enough for our project, and most of the waiting time comes from the external services anyway. PostgreSQL and MongoDB were very close. What made the difference is how well MongoDB matches the shape of our workflows, and the fact that the team already knows it, which matters with an MVP due four weeks after the start.

**Alternatives ruled out**

- **SQLite**: a single file with no server, very simple, but it handles badly several writes at the same time, which happens when the hooks and the API work in parallel.
- **Redis as the main database**: very fast, but made for temporary data. We may use it later next to MongoDB, only if the server needs a task queue.

## 3. How MongoDB covers our needs

The data is split into five collections:

| Collection | What it stores | How it is protected |
|---|---|---|
| `users` | The local account and the OIDC identities, stored inside the user document | Unique email, unique pair (provider, external id) |
| `oauth_tokens` | The tokens of each user for each service | Encrypted by the server before being saved, one token per user and service |
| `workflows` | The whole workflow: trigger, nodes, condition and data mappings | Checked by the server when the workflow is saved |
| `hook_events` | The events already seen by the hooks | Unique pair (workflow, external id of the event) |
| `executions` | The history of what each workflow did | Sorted by workflow and date, old entries removed automatically |

To avoid treating the same event twice, each event detected by a hook is saved with a unique index on the workflow and the id given by the external service (the id of the mail, of the message…). If the server restarts and reads the same mails again, the database refuses the duplicate and the workflow is not run a second time.

A workflow is saved as one document, with no limit on the number of nodes. The server checks its structure before saving it, as the subject requires, and the Mongoose schema rejects any document with missing fields.

For security, the database is only reachable from inside the Docker network, its port is not published. Login is enabled, and the server uses its own user, limited to the Area database. OAuth tokens are encrypted by the server before being saved, with a key kept outside the database. Finally, Mongoose filters the queries so that a user input cannot be turned into a MongoDB operator (like `$ne` or `$gt`), which blocks the main type of injection against MongoDB.

The history of executions uses an automatic expiration index, so old entries are deleted without a manual cleanup.

## 4. Evidence

We checked our choice against the MVP :

| Question | How we checked | Result |
|---|---|---|
| Duplicated events | Restarted the server while a hook was reading the same mails again | Each mail was saved once, the workflow was not triggered twice |
| Workflows of any size | Saved a workflow with one reaction, then one with five reactions and a condition | Both were saved and read back in one query |
| Invalid workflow | Tried to save a workflow with a missing trigger | Refused when saving |
| Tokens at rest | Opened the `oauth_tokens` collection directly in the database | The tokens are unreadable without the key |
| Launching the database | `docker compose up` on a clean machine | Database ready and reachable by the server only, with no manual step |

## 5. Trade offs accepted

- No foreign keys: when a user deletes their account, the server deletes their tokens, workflows and history itself, in a single transaction.
- Replica set: transactions on several documents need MongoDB to run as a replica set. We run it as a replica set with a single node in the Docker compose, which costs a few lines of configuration.
- Flexible model: MongoDB does not force a structure, so a mistake in the code could save a wrong document. The Mongoose schemas and the checks made by the server when saving a workflow make up for it.
- Statistics: queries across many collections (for an administration page, for example) are less natural than in SQL, and need MongoDB aggregation pipelines.
