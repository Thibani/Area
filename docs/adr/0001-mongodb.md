# ADR-0001: MongoDB as the database

- **Date:** 2026-12-01
- **Status:** Superseded by [ADR-0002](0002-postgresql.md)

## Why this deserves a record

The database shapes the data model, the transactions available to ENG-RETRY and AI-REVIEW, and the backup tooling for SYS-BACKUP. Changing it later touches every server module.

## Context

Plan milestone. Full comparison in [Doc_Persistence.md](../../Doc_Persistence.md).

## Alternatives considered

PostgreSQL, MySQL/MariaDB, SQLite, Redis (details in Doc_Persistence.md).

## Decision

MongoDB with Mongoose: a workflow is one document, read and saved in one piece, and most of the team already knew it.

## Consequences

- No foreign keys: consistency between collections handled in server code.
- Single-node replica set needed for multi-document transactions.
