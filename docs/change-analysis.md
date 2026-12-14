# MVP: plan changes and their analysis

Changes made to the Plan since Milestone 1: what changed, why, the evidence, and what it cost.

## MongoDB → PostgreSQL

| | |
|---|---|
| **Date** | 7/12/2026 (commit `5eebcd5`), at the start of the MVP phase |
| **Decision records** | [ADR-0001](adr/0001-mongodb.md) (*Superseded*) → [ADR-0002](adr/0002-postgresql.md) (*Accepted*); [ADR-0003](adr/0003-workflow-definition-jsonb.md) for the workflow chain |
| **Tracking issue** | #74 |

### What changed

At Plan we chose MongoDB (ADR-0001, #2, #9). During the MVP we moved to **PostgreSQL with TypeORM**: the stack runs `postgres:17-alpine`, the schema is versioned in migrations applied at startup, and the data model is relational ([data model](data-model.md)). Only the parts whose shape follows the services stay as JSONB documents: the workflow node chain, the node inputs and outputs.

### Why

Detailing the data model showed that almost every piece of data belongs to another: identities and tokens to a user, workflows to a user, runs to a workflow, steps, dead letters and reviews to a run. With MongoDB, every one of these links (no orphan run, no token left after a user is deleted, an event never processed twice) would have been enforced only by our code, and each bug there would leave silent inconsistencies. PostgreSQL enforces them itself. The kick-off scenarios ("the server restarts and reads the same mails again", "why did I get the same message four times?") rely on exactly these guarantees.

### Evidence

- **The rules hold in the database, not just in code**: `server/test/data-model.e2e-spec.ts` and `server/test/users.e2e-spec.ts` run on a real PostgreSQL in CI. Among them: deleting a user removes their identities, subscriptions, workflows, runs and everything below through the cascades; the same hook event inserted twice fails on `UQ_hook_events_workflow_external_event`; one occurrence starts at most one run; two simultaneous sign-ups with the same email cannot both succeed.
- **Reproducible schema**: the 9 migrations apply on an empty database, and `migration:generate` finds no difference with the entities.
- **No manual step**: `docker compose up --build` works from a fresh clone, with no `.env` to copy; CI builds the stack without one.

### Cost

- **Schedule**: #74 was planned from 7/12 to 10/12. The full data model was delivered on 14/12, which delayed by about four days the issues it blocks: the workflow model (#16), the token encryption (#20), the hooks (#24) and the backups (#28).
- **Redone work**: the persistence choice document and the backend document (revision notes, original comparison kept), the data model draft (#9) replaced by the relational model and its diagram, and 12 issues updated (#11 now targets SQL injection instead of NoSQL injection, #13, #16, #19, #20, #24, #28, #31, #32, #36, #38, #51).
- **Skills**: the team's Mongoose experience no longer applies; TypeORM, SQL and migrations had to be learned. To limit that cost, every table has a README explaining each column and constraint.
- **Ongoing cost**: every model change needs a migration, and generated migrations must be read (TypeORM does not detect `CHECK` changes, for instance).

### What we gained

Transactions are native, which removed the single-node replica set MongoDB needed for them; the deduplication of hook events and the "one run per event" rule are unique constraints instead of code; backups use `pg_dump` / `pg_restore` (#28); and the evaluator can check what the database contains with plain SQL (`psql`), which SEC-CRYPTO relies on (#20).
