# ADR-0003: Workflow node chain stored as one JSONB document

- **Date:** 2026-12-14
- **Status:** Proposed
- **Supersedes:** —

## Why this deserves a record

It fixes how every workflow is stored. The workflow model and its save-time validation (#16), the engine (runs and run steps reference the nodes), the hooks (they read the trigger) and both clients (they send and display the chain) all depend on it, and changing it later means migrating every saved workflow.

## Context

A workflow is a chain of nodes: one trigger, reactions, and at most one condition whose two branches end the workflow. Each node has params and `{{ ... }}` mappings whose shape depends on the service (`GET /about.json`). The chain is validated **as a whole** when it is saved (one trigger, linear, a single non-nested condition, references only to keys published by an earlier node), and it is always read, saved, enabled and deleted as a whole. ADR-0002 already states that the parts whose shape varies by service go in `JSONB`.

## Alternatives considered

- **One `definition` JSONB column on `workflows`**: the chain is saved in one statement, exactly as validated; its shape follows the clients and the engine with no migration. The database does not check its inside: the server does, before saving.
- **A `workflow_nodes` table** (one row per node, `workflow_id`, `position`, `branch`, `params` JSONB): each node becomes addressable by a foreign key, but the chain is rebuilt with a join and an ordering on every read, a save becomes delete + insert of every node in a transaction, and the structure rules (linear, one condition, terminating branches) still cannot be expressed as SQL constraints: the server validates them anyway. Params and mappings would stay in JSONB in any case.

## Decision

The node chain is stored as one `definition` JSONB column on `workflows`, written only after the server has validated it. The relational columns keep what the database must enforce: owner (`user_id`, `ON DELETE CASCADE`), `name`, `enabled`.

## Consequences

- The server is the only guard of the chain's inside: save-time validation (#16) is mandatory before every write, with unit tests for each rule. The database only checks that `definition` is a JSON object (`CHK_workflows_definition_object`).
- Nodes have ids **inside** the document. `run_steps` reference a node by that id, not by a foreign key; a run keeps a copy of the definition it executed, so editing a workflow never changes the history of past runs.
- A workflow does not reference its subscriptions by foreign key: the services it uses are read from the definition. When a subscription expires, the server finds the workflows to pause by looking for that service in `definition` (an expression or GIN index can be added if this becomes slow).
- The shape of `definition` is versioned with the workflow model: a breaking change needs a data migration that rewrites the stored documents.
