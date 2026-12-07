# ADR-0002: PostgreSQL instead of MongoDB

- **Date:** 2026-12-07
- **Status:** Accepted
- **Supersedes:** [ADR-0001](0001-mongodb.md)

## Why this deserves a record

It reverses a Plan decision during the MVP phase. Every server module, the backup procedure and the SEC-CRYPTO evidence depend on it.

## Context

Once the data model was detailed, almost every piece of data turned out to be tied to another: an OIDC identity and an OAuth token belong to a user, a workflow belongs to a user and uses that user's subscriptions, a run belongs to a workflow, hook events, dead letters and pending reviews belong to a run or a workflow. With MongoDB, the server code would have to keep all these links consistent by hand (cascade deletes, no orphan run, no token without a user), and every bug there would leave silent inconsistencies.

## Alternatives considered

- **Keep MongoDB** (ADR-0001): fits the workflow shape, but every relation above is enforced only by our code and tests. For this project, that is the larger risk.
- **MySQL/MariaDB**: relational too, but weaker JSON support for the flexible part of a workflow (node params, mappings).
- **PostgreSQL** with **TypeORM**, the official NestJS integration.

## Decision

PostgreSQL, accessed through TypeORM. Relations are enforced by the database (foreign keys, `ON DELETE CASCADE`, unique constraints). The parts of a workflow whose shape varies by service (node params, data mappings) go in `JSONB` columns.

## Consequences

- Schema changes go through TypeORM migrations (`synchronize: false`), one more step for each model change.
- Transactions are native: the single-node replica set setup is removed.
- Deduplication of hook events uses a unique constraint `(workflow_id, external_event_id)`.
- SYS-BACKUP uses `pg_dump` / `pg_restore` instead of `mongodump` / `mongorestore`.
- Doc_Persistence.md keeps the original comparison and gets a revision note pointing here.
- Several members must learn TypeORM; Mongoose knowledge is lost.
