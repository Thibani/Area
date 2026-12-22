# MVP: plan changes and their analysis

Changes made to the Plan since Milestone 1: what changed, why, the evidence, and what it cost.

| Change | Effect on the plan |
|---|---|
| [MongoDB → PostgreSQL](#mongodb--postgresql) | About 4 days of delay on the issues that depend on the data model |
| [Webhooks before OAuth](#webhooks-before-oauth) | A demo that did not wait for connected accounts; Discord still has no connected account |
| [Retries moved to the Final](#retries-moved-to-the-final) | ENG-RETRY has no visible progress at the MVP |
| [MVP work that slips into the Final](#mvp-work-that-slips-into-the-final) | 4 issues added to the 33 of the Final |

The selection of additional features has not changed: see [Additional features](#additional-features-same-selection).

## MongoDB → PostgreSQL

| | |
|---|---|
| **Date** | 7/12/2026 (commit `5eebcd5`), at the start of the MVP phase |
| **Decision records** | [ADR-0001](adr/0001-mongodb.md) (*Superseded*) → [ADR-0002](adr/0002-postgresql.md) (*Accepted*); [ADR-0003](adr/0003-workflow-engine.md) for the workflow chain |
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

## Webhooks before OAuth

**What changed.** The plan had the GitHub and Discord services (#26, #27) use a connected account from the start. We first built versions that need none: a GitHub trigger fed by a signed webhook (#97) and a Discord reaction posting to a webhook URL (#91).

**Why.** Both services depended on the OAuth2 subscriptions (#18), planned until 20/12, one day before the end of the milestone. Waiting would have left the engine and the hooks without a real service to run on.

**Evidence.** The Discord reaction was merged on 17/12 and the GitHub trigger on 18/12; #18 was merged on 21/12 (#103). A complete GitHub to Discord workflow was possible three days before connected accounts existed.

**Cost.**

- A webhook is set up by hand on GitHub, and a local server needs a tunnel to receive it. With #18 merged, a second trigger, `issue_opened`, reads the repository with the user's account instead.
- Discord still declares `auth: "none"`: the connected version is left to do (#27).
- GitHub has no reaction and no pull request trigger yet (#26).

## Retries moved to the Final

**What changed.** The first part of ENG-RETRY (#30, bounded retries) was in the MVP milestone. It moved to the Final on 9/12/2026, next to its second part (#38, idempotency and dead letters).

**Why.** The MVP does not require it, and it needs a finished engine (#19), itself waiting for the data model.

**Evidence.** The milestone change is in the history of #30. The engine was merged on 17/12, four days before the end of the milestone.

**Cost.** A run whose reaction fails today stops there: it is recorded as failed and is not retried. The tables are ready (`run_steps.next_attempt_at`, `dead_letters`), but nothing uses them yet.

## MVP work that slips into the Final

| Issue | Planned for | State on 22/12 | What held it back |
|---|---|---|---|
| #23 Mobile: workflow list, run history | 21/12 | Not started | Depends on the mobile login (#15, planned for 15/12), merged on 21/12 |
| #29 OpenAPI contract tests | 21/12 | Not started | Same owners as Google sign-in and OAuth2, both merged on 21/12 |
| #26 GitHub service | 21/12 | New issue trigger done, no reaction | Depends on #18, merged on 21/12 |
| #27 Discord service | 21/12 | Message by webhook done, no connected account | Depends on #18, merged on 21/12 |

**What it shows.** Long chains of dependent tasks (data model → engine → hooks, OAuth2 → services → clients) all ended in the last days of the milestone. One late link moved everything behind it.

**Cost.** These 4 issues join the 33 of the Final, due on 17/01/2027. They come first: #23 because the less complete client counts, #29 because the clients rely on the API description, #26 and #27 because they are the base of the demo with four reactions.

## Additional features: same selection

ENG-RETRY (2), SEC-CRYPTO (2), SYS-BACKUP (2), AI-REVIEW (2), ENG-ADR (1): **9 points**, for a minimum of 8.

| Feature | Visible at the MVP | Left for the Final |
|---|---|---|
| SEC-CRYPTO | Tokens encrypted in the database, a changed token refused ([evidence](security/sec-crypto.md)) | No token in the logs, key rotation (#39) |
| SYS-BACKUP | Scheduled dumps outside the database container, restore in one command ([README](../README.md#backups)) | Restore drill, worst-case data loss (#40) |
| ENG-ADR | 3 records, one superseded, one on the workflow engine ([adr/](adr/)) | A record on retries and idempotency (#51) |
| ENG-RETRY | Nothing yet | #30, #38 |
| AI-REVIEW | Nothing yet: only the `reviews` table | #36, #42, #43 |

Three features, worth 5 of the 9 points, can be demonstrated today; the MVP asks for a third.
