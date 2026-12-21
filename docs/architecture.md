# Architecture

AREA connects services: when an **action** happens on one (a new GitHub issue, a timer tick), **reactions** run on others (a Discord message). This page is the map of the code at the MVP. Each section links to the document that holds the details.

## Components

```mermaid
flowchart LR
    web["Web client<br/>Vue 3 · :8081"]
    mobile["Mobile client<br/>Flutter"]
    github(["GitHub"])
    discord(["Discord"])

    subgraph server["NestJS server · :8080"]
        auth["auth · users · mail"]
        workflows["workflows<br/>CRUD + validation"]
        registry["registry<br/>services: timer, discord, github"]
        hooks["hooks<br/>poll every 30 s · POST /hooks/:id"]
        engine["engine"]
        runs["runs"]
    end

    db[("PostgreSQL 17<br/>no public port")]
    backup["backup<br/>pg_dump → ./backups"]

    web -- "REST + JWT" --> server
    mobile -- "REST + JWT" --> server
    github -- "webhook" --> hooks
    workflows --> registry
    hooks --> engine
    engine --> registry
    engine --> runs
    engine -- "message" --> discord
    server -- "TypeORM, migrations at startup" --> db
    backup -- "on a schedule" --> db
```

Clients only ask: they never run a workflow, and they read `/about.json` to build their screens. The API is described in OpenAPI at `/api/docs`.

Everything runs with `docker compose up` (see the [README](../README.md)): `db`, `server`, `backup`, `mailpit` (catches the confirmation mails in development), `client_web`, and `client_mobile`, which builds the Android APK served by the web client at `/client.apk`.

## Server modules

| Module | Folder | Role | Details |
|---|---|---|---|
| Registry | `server/src/registry/`, `server/src/services/` | Every service, action and reaction, declared in code. Served as `GET /about.json` | [about.json](about-json.md) |
| Users | `server/src/users/` | Accounts and sign-in identities | [README](../server/src/users/README.md) |
| Auth | `server/src/auth/` | Sign-up, email confirmation, login. A global JWT guard protects every route except those marked `@Public()` | — |
| Workflows | `server/src/workflows/` | CRUD on `/workflows`. A workflow is validated against the registry before it is saved | [README](../server/src/workflows/README.md), [ADR-0003](adr/0003-workflow-engine.md) |
| Hooks | `server/src/hooks/` | Detects trigger occurrences, never twice, and starts the runs | [README](../server/src/hooks/README.md) |
| Engine | `server/src/engine/` | Runs a workflow: steps in order, values, condition | [ADR-0003](adr/0003-workflow-engine.md) |
| Runs | `server/src/runs/` | Execution history: runs, steps, dead letters | [README](../server/src/runs/README.md) |
| Subscriptions | `server/src/subscriptions/` | Connected accounts and their OAuth tokens (#18) | [README](../server/src/subscriptions/README.md) |
| Reviews | `server/src/reviews/` | Human validation of a step (AI-REVIEW, Final): table only for now | [README](../server/src/reviews/README.md) |
| Mail | `server/src/mail/` | Sends the confirmation email (SMTP) | — |

## Workflow model and execution

A workflow is **one trigger, then reactions in order, then at most one condition** whose `then` and `else` branches end the workflow. The whole chain is one JSON document (`definition`, a JSONB column), checked against the registry before it is saved: a workflow that would break at run time is refused with a 400 listing every error. Why a document and not a graph, and the full rules: [ADR-0003](adr/0003-workflow-engine.md). How users build one: [workflow builder](workflow-builder.md).

A run, from the occurrence to the last message (a pushed trigger; a polled one starts at the scheduler instead of GitHub):

```mermaid
sequenceDiagram
    autonumber
    participant GH as GitHub
    participant H as Hooks
    participant DB as PostgreSQL
    participant E as Engine
    participant D as Discord

    GH->>H: POST /hooks/:workflowId (signed)
    H->>H: check the HMAC-SHA256 signature (else 401)
    H->>DB: one transaction: insert into hook_events,<br/>create the run and step 0
    alt occurrence already seen
        DB-->>H: unique constraint: nothing inserted
        H-->>GH: 202, no new run
    else new occurrence
        DB-->>H: run created
        H-->>GH: 202
        H->>E: continueRun()
        loop each step, in order
            E->>E: replace {{node.key}} with earlier values (plain text)
            E->>D: run the reaction (send the message)
            E->>DB: store input, output and status in run_steps
        end
        E->>E: condition: run the then or else branch
    end
```

The same steps in words:

1. **Hooks** record the occurrence and create the run and its step 0 (the trigger's output), in one transaction.
2. **Engine** (`EngineService.continueRun`) walks the next steps. Before each node, every `{{node.key}}` in its params is replaced by a value published earlier in the run, as **plain text** (no `eval`, no template engine: an issue titled `{{constructor}}` stays text).
3. Each node calls its service (`execute` in `server/src/services/<service>.ts`). Its input, output and status are stored in `run_steps`.
4. The condition compares two values and runs one branch. A missing value or a failing service stops the run with a clear error: incomplete data is never sent to a service.

The engine runs inside the server process, with its state in PostgreSQL and no message broker. Accepted limit: runs are sequential, so a slow service delays the next ones (see the consequences in ADR-0003).

## Hooks

A trigger action is either **polled** or **pushed**:

- **Polled** (Timer): the scheduler calls the action's `execute()` every 30 seconds for each enabled workflow.
- **Pushed** (GitHub new issue): the service calls `POST /hooks/:workflowId`. The action's `receive()` checks the signature on the raw body (HMAC-SHA256 for GitHub). An unknown workflow answers 404, a bad signature 401.

Both paths end in the same `record()`: the occurrence goes into `hook_events` under a **unique constraint**, in the same transaction as its run. An occurrence seen before (a webhook delivered twice, a poll after a restart) is refused by the database, so it never starts a second run. Details and edge cases: [hooks README](../server/src/hooks/README.md).

## Persistence

PostgreSQL 17 through TypeORM. The schema only changes through migrations, applied at startup (`synchronize` is off). Why PostgreSQL rather than MongoDB: [ADR-0002](adr/0002-postgresql.md), and what the change cost: [change analysis](change-analysis.md).

```mermaid
erDiagram
    users ||--o{ user_identities : "signs in with"
    users ||--o{ subscriptions : "connects"
    users ||--o{ workflows : owns
    workflows ||--o{ runs : "executed as"
    hook_events |o--o| runs : "starts at most one"
    runs ||--o{ run_steps : "made of"
    run_steps ||--o{ dead_letters : "failed for good"
    run_steps ||--o| reviews : "waits for"
```

`subscriptions` holds the OAuth tokens, encrypted and never selected by default.

The database enforces the rules that matter most: deleting a user deletes everything they own (`ON DELETE CASCADE`), and an occurrence starts at most one run. What is relational and what is JSONB, indexes, token lifecycle: [data model](data-model.md).

Backups: the `backup` container dumps the database to `./backups` on a schedule, and `scripts/restore.sh` restores one (see the [README](../README.md#backups)).

## Where each feature lives

| Feature | Server | Web | Mobile |
|---|---|---|---|
| Sign-up, confirmation, login | `auth/`, `users/`, `mail/` | `views/RegisterView.vue`, `LoginView.vue`, `ConfirmEmailView.vue`, `stores/auth.ts` | `screens/login_screen.dart` |
| Server address setting | — | — | `screens/settings_screen.dart`, `services/storage_service.dart` |
| Service discovery | `registry/` (`GET /about.json`) | `api.ts` | — |
| Build a workflow | `workflows/workflow.validator.ts` | `views/WorkflowBuilderView.vue`, `components/ReactionEditor.vue`, `ParamFields.vue`, `builder.ts` | — |
| List, enable, delete workflows | `workflows/workflows.controller.ts` | `views/DashboardView.vue` | — (#23) |
| Polled triggers | `hooks/hooks.scheduler.ts` | — | — |
| Webhooks | `hooks/hooks.controller.ts` | Webhook URL on the dashboard | — |
| Run a workflow | `engine/` | — | — |
| Services | `services/timer.ts`, `discord.ts`, `github.ts` | — | — |
| Run history | `runs/` (stored, no API yet) | — | — (#23) |
| Light/dark theme, FR/EN | — | `theme.ts`, `i18n.ts`, `locales/` | FR/EN (#15) |

Adding a service is one file in `server/src/services/` plus a line in `server/src/registry/services.ts`: see [about.json › Adding a service](about-json.md#adding-a-service).

## Not built yet

Planned for the Final (milestone 17/01/2027): OAuth2 sign-in and connected accounts (#17, #18), token encryption in use (#20), retries and dead-letter replay (#30, #38), human review steps (#36), the mobile workflow screens (#23), and a run history API.
