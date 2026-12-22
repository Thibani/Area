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

### Google sign-in and GitHub accounts (optional)

The stack runs without them; each needs credentials in `.env`, then a restart:

| Feature | Variables | Redirect / callback URL to register |
|---|---|---|
| "Continue with Google" | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (all three or none) | `http://localhost:8080/auth/google/callback` |
| Connect a GitHub account (**Services** page) | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | `http://localhost:8080/services/github/callback` |

Where to create them is explained in `.env.example`. On an Android emulator or a USB phone, Google only works through `localhost`: run `adb reverse tcp:8080 tcp:8080` and set the server address to `http://localhost:8080` in the app.

PostgreSQL is only reachable from the Compose network (no published port). Credentials come from `.env` (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`). Why PostgreSQL: [ADR-002](docs/adr/0002-postgresql.md). Tables and relations: [data model](docs/data-model.md).

## Backups

The `backup` container dumps the database (`pg_dump -Fc`) when the stack starts, then every `BACKUP_INTERVAL` seconds (default: one day). Dumps land in `backups/` at the repository root, on the host, so they survive the loss of the database container and its volume. Only the last `BACKUP_KEEP` dumps are kept (default: 7). Names carry the UTC time: `area-20261221-120000.dump`.

```sh
ls backups/                                         # available dumps, newest last
scripts/restore.sh backups/area-20261221-120000.dump
```

`restore.sh` stops the server, replaces the database with the content of the dump (`pg_restore --clean --if-exists`, in a single transaction, from an empty schema so tables created after the dump do not stay), then starts the server again. Data written after that dump is lost. A broken or truncated dump is refused and the database is left as it was. It works on a fresh stack too: `docker compose up -d db`, then restore.

The files belong to `root` (the container's user): `sudo rm` to delete one by hand. Dumps hold user accounts and workflows: keep them as private as the database. Third-party tokens are stored encrypted, with a key kept out of the database and of the backups, so a stolen dump reveals no usable token ([evidence](docs/security/sec-crypto.md)). Keep `TOKEN_ENC_KEY` somewhere safe too: without the same key, the tokens of a restored dump cannot be read and users must connect their services again.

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

## Documentation

- [Architecture](docs/architecture.md): the map of the code, and what is not built yet
- [Workflow engine](docs/adr/0003-workflow-engine.md), [builder](docs/workflow-builder.md), [`/about.json`](docs/about-json.md)
- [Data model](docs/data-model.md)
- [Security evidence: encrypted tokens](docs/security/sec-crypto.md)
- [Plan changes since Milestone 1](docs/change-analysis.md)

## CI / mirroring

- `.github/workflows/ci.yml`: lint, test and build for server, web and mobile, plus `docker compose build`, on every PR and push to `main`.
- `.github/workflows/mirror.yml`: pushes `main` to the Epitech repository. Requires:
  - repository **variable** `MIRROR_URL`: the Epitech repo SSH URL (`git@github.com:EpitechPGE…/….git`)
  - repository **secret** `GIT_SSH_PRIVATE_KEY`: a private key whose public key is registered on an account with push access to that repo.

## Project management

Planning board: GitHub Project **AREA++** (milestones: Plan 01/12/2026, MVP 22/12/2026, Final 17/01/2027).
