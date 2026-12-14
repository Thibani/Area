# AREA

Automation platform (IFTTT / Zapier style): an application server, a web client and an Android client.

| Part | Stack | Folder |
|------|-------|--------|
| Server | NestJS (TypeScript), PostgreSQL (TypeORM) | `server/` |
| Web client | Vue 3 + Tailwind CSS | `web/` |
| Mobile client | Flutter (Android) | `mobile/` |

## Run

```sh
docker compose up --build
```

That is all from a fresh clone: every setting has a development default. To change one (secrets, ports, credentials), copy `.env.example` to `.env` and edit it; never use the defaults in production.

```sh
cp .env.example .env   # optional
```

| Endpoint | URL |
|----------|-----|
| API | http://localhost:8080 |
| API docs (Swagger UI) | http://localhost:8080/api/docs |
| OpenAPI spec (JSON) | http://localhost:8080/api/docs-json |
| Web client | http://localhost:8081 |
| Android APK | http://localhost:8081/client.apk |

PostgreSQL is only reachable from the Compose network (no published port). Credentials come from `.env` (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`). Why PostgreSQL: [ADR-002](docs/adr/0002-postgresql.md). Tables and relations: [data model](docs/data-model.md).

## Develop

```sh
cp docker-compose.override.example.yml docker-compose.override.yml   # publishes PostgreSQL on 127.0.0.1:5432
docker compose up -d db
cd server && npm ci && npm run start:dev   # :8080
cd web && npm ci && npm run dev             # :5173
cd mobile && flutter pub get && flutter run
```

### Database migrations

The schema only changes through TypeORM migrations (`synchronize` is off). The server applies pending migrations at startup, so `docker compose up` on a clean machine creates the schema with no manual step.

```sh
cd server
npm run migration:generate -- src/database/migrations/CreateUsers   # diff entities vs. database
npm run migration:run      # apply pending migrations
npm run migration:revert   # undo the last one
npm run migration:show     # list applied / pending
```

The CLI reads `server/src/database/data-source.ts`, which loads the root `.env`; it needs the database published locally (see above).

### Tests

```sh
cd server
npm test            # unit tests, no database
npm run test:e2e    # against a real PostgreSQL
```

e2e tests delete the data of the tables they use, so they only run on a database whose name ends with `_test` (they refuse otherwise). CI provides one. Locally, they use the credentials of the root `.env` with `_test` appended to `POSTGRES_DB`, and create that database on first run: only the `db` container needs to be up.

## CI / mirroring

- `.github/workflows/ci.yml`: lint, test and build for server, web and mobile, plus `docker compose build`, on every PR and push to `main`.
- `.github/workflows/mirror.yml`: pushes `main` to the Epitech repository. Requires:
  - repository **variable** `MIRROR_URL`: the Epitech repo SSH URL (`git@github.com:EpitechPGE…/….git`)
  - repository **secret** `GIT_SSH_PRIVATE_KEY`: a private key whose public key is registered on an account with push access to that repo.

## Project management

Planning board: GitHub Project **AREA++** (milestones: Plan 01/12/2026, MVP 22/12/2026, Final 17/01/2027).
