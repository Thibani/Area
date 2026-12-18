# ADR-0003: Workflow model and execution

- **Date:** 2026-12-14, accepted 2026-12-18
- **Status:** Accepted
- **Related:** [ADR-0002](0002-postgresql.md) (PostgreSQL), `docs/about-json.md` (registry),
  [workflow builder](../workflow-builder.md) (how the web edits this format)

## Why this deserves a record

The workflow format is the contract between the web builder, the mobile client, the save-time validation,
the engine (runs and run steps reference the nodes) and the hooks (they read the trigger), and it is what
gets stored. Changing it later means a data migration and changes in components owned by different members.

## Context

The subject asks for workflows made of one trigger, reactions and at most one condition, with an unlimited
number of reactions, structural validity and data references checked when the workflow is saved, and data
passed from node to node. The engine must never evaluate user-provided code. Since ADR-0002 we use
PostgreSQL, where the database enforces relations.

## Alternatives considered

**Shape of a workflow and execution model**

- **A linear chain with at most one final condition, run inside the server.** Exactly what the subject
  asks for. A run is an ordered list of steps, so validation, the builder (a list) and the run history (a
  list) stay simple.
- **A canvas DAG engine** (any graph: parallel branches, branches that merge, several conditions). More
  expressive, but the engine would need cycle detection, an execution order, and a rule for a node with
  several parents when one of them fails; the clients would need a graph editor, hard to use on a phone and
  hard to make accessible. No requirement of the subject needs it.
- **An external engine** (n8n, Temporal, Node-RED). n8n and Node-RED are themselves an AREA: the subject
  asks us to build that, not to wrap one. Temporal brings durable execution and retries, but adds a server,
  workers and their own database to the stack, a tool nobody in the team knows, and we would still write the
  registry, the save-time validation and the event dedup ourselves.
- **Queue-based execution** (one job per node in BullMQ/Redis or RabbitMQ). Scales out and retries well,
  but adds a broker to the stack and a second source of truth: after a crash, a job and its run row can
  disagree. At our scale (a few workflows, timers counted in minutes) running in the server process with the
  state in PostgreSQL is enough, and retries can be scheduled from the database
  (`run_steps.next_attempt_at`, ENG-RETRY).

**Storage**

- **One `definition JSONB` column on `workflows`.** A workflow is always read and saved as a whole, by the
  builder and by the engine. One row per workflow, one read, no reassembly. PostgreSQL does not check the
  inside of the JSON: the server must validate it before saving.
- **A `workflow_nodes` table (one row per node, with order and branch).** The database checks each node's
  columns, but saving rewrites many rows in a transaction, reading needs a join and a reordering, and the
  branch structure (then/else) becomes position columns that are easy to get wrong. The structure rules
  (linear, one condition, branches that end the workflow) still cannot be SQL constraints, so the server
  validates them anyway, and params and mappings would stay in JSONB in any case. No query of ours needs a
  single node on its own.

**References between nodes**

- **`{{<node_id>.<key>}}` key paths, substituted as plain text.** Checked at save time against the keys
  each node declares in the registry (`publishes` in `/about.json`).
- **Expressions or scripts (JavaScript, a template engine).** More powerful, but it runs user-provided
  code on the server: refused by the subject and a security risk.

## Decision

- `workflows` has an owner (`user_id` → `users`, `ON DELETE CASCADE`), an `enabled` flag and the node
  chain in a **`definition JSONB`** column, written only after the server has validated it. The relational
  columns keep what the database must enforce: owner, `name`, `enabled`, and `definition` being a JSON
  object (`CHK_workflows_definition_object`). The table belongs to the data model (#74); the format and its
  validation are defined here (#16).
- **Format** (`server/src/workflows/workflow.types.ts`):

  ```json
  {
    "trigger": { "id": "trigger", "service": "github", "action": "new_issue", "params": { "repo": "a/b" } },
    "steps": [
      { "kind": "reaction", "id": "notify", "service": "discord", "reaction": "send_message",
        "params": { "text": "New issue: {{trigger.title}}" } },
      { "kind": "condition", "id": "is_bug", "left": "{{trigger.label}}", "op": "equals", "right": "bug",
        "then": [ { "kind": "reaction", "id": "mail", "service": "gmail", "reaction": "send_mail",
                    "params": { "to": "team@x.eu", "subject": "{{trigger.title}}" } } ],
        "else": [] }
    ]
  }
  ```

- **Rules checked when saving** (`server/src/workflows/workflow.validator.ts`), answered with a 400 listing
  every error with its path:
  - exactly one trigger, an action of the registry; at least one step;
  - steps run in order; reactions and their params are checked against the registry;
  - at most one condition, and it is the **last step**: its branches end the workflow and never merge back;
  - a branch only contains reactions (no nested condition); `then` needs at least one reaction, **`else`
    may be empty** (nothing happens when the condition is false);
  - node ids are unique (`[a-z][a-z0-9_]*`);
  - a `{{id.key}}` reference must point to a node that runs **before** it, on the same path (a key published
    in `then` is not visible in `else`), and to a key that node publishes;
  - no maximum number of reactions.
- **Execution** (#19): the engine walks the steps in order. Before a node runs, each `{{id.key}}` in its
  string params is replaced by the value published earlier in this run. The condition compares two strings
  (numbers for `greater_than` / `less_than`) and runs one branch. Each node's output is stored with the run
  so later nodes and the run history can read it. The engine runs **in the server process**: the hooks
  scheduler (#24) calls it right after recording the occurrence, and all its state is in `runs` and
  `run_steps`, with no broker. If a referenced value is missing at runtime (absent,
  `null` or `undefined`), the node fails with an error naming the reference and the run stops: incomplete
  data is never sent to a service.

## Consequences

- Polls and runs are sequential: a slow reaction (a provider taking 10 s to answer) delays the next
  workflows of the same poll. Accepted at MVP scale. If a poll no longer fits in its interval, move the
  execution to a queue (alternative above) or run workflows concurrently.

- PostgreSQL does not check the JSON: every write goes through the validator. Any code that writes
  `definition` without it is a bug.
- A format change (renaming a field, a new kind of step) needs an ADR update and a migration of stored
  definitions; adding a new `op` or a new service does not.
- Accepted limit: references are only read inside **string** params. A number or boolean param takes a
  literal value. To lift it, accept a whole-reference value (`"{{trigger.count}}"`) when the key's type
  matches.
- Node ids live **inside** the document. `run_steps` reference a node by that id, not by a foreign key, and
  a run keeps a copy of the definition it executed (`runs.definition`), so editing a workflow never changes
  the history of past runs. Runs and their per-node outputs are stored in tables of their own (#74).
- A workflow has no foreign key to its subscriptions: the services it uses are read from `definition`. When
  a subscription expires, the server finds the workflows to pause with a query on `definition` (an
  expression or GIN index can be added if this becomes slow).
