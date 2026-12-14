# Runs module

The execution history of workflows (#19), with the retries of ENG-RETRY (#63):

- **`runs`**: one execution of a workflow, started by an occurrence of its trigger;
- **`run_steps`**: the execution of one node of a run (input, output, status, attempts);
- **`dead_letters`**: steps whose retries are exhausted, kept to be inspected and replayed.

```
runs/
├── entities/
│   ├── run.entity.ts            → table runs
│   ├── run-step.entity.ts       → table run_steps
│   └── dead-letter.entity.ts    → table dead_letters
├── runs.module.ts
└── README.md
```

```
workflows ──< runs ──< run_steps ──< dead_letters
                │           └─────── reviews (reviews/ module)
hook_events ────┘ (0..1, SET NULL)
```

Every arrow is a foreign key with `ON DELETE CASCADE`, except `runs → hook_events` (`SET NULL`). Deleting a user therefore deletes their workflows, then their runs, steps, dead letters and reviews.

---

## `runs`

| Column          | Type                                                              | Meaning                                                      |
| --------------- | ----------------------------------------------------------------- | ------------------------------------------------------------ |
| `id`            | `uuid` PK                                                         | `gen_random_uuid()`                                          |
| `workflow_id`   | `uuid` FK → `workflows`, `ON DELETE CASCADE`                      | The workflow executed                                        |
| `hook_event_id` | `uuid` NULL, FK → `hook_events`, `ON DELETE SET NULL`, **unique** | The occurrence that started it                               |
| `status`        | `varchar(16)`, default `running`, indexed, `CHECK`                | See below                                                    |
| `definition`    | `jsonb`, `CHECK`: an object                                       | **Copy** of the workflow's definition when the run started   |
| `error`         | `text` NULL                                                       | Why it failed, readable by the user                          |
| `created_at`    | `timestamptz`                                                     | When it started (a run is created when its execution starts) |
| `finished_at`   | `timestamptz` NULL                                                | When it ended, whatever the outcome                          |

### Statuses (#19, AI-REVIEW)

| Value       | Meaning                                                                                                                             |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `running`   | Being executed, including while a step waits for its next retry                                                                     |
| `suspended` | Stopped on a review node until a human answers (AI-REVIEW): nothing after it executes, and it survives a restart since it is stored |
| `succeeded` | Every node of the path ran                                                                                                          |
| `failed`    | Stopped on an error (see `error`); if retries were exhausted, a dead letter exists                                                  |
| `rejected`  | The review was refused: distinct from `failed`, as AI-REVIEW requires                                                               |

```
running ──► succeeded
   │  ▲
   │  └──── suspended ──► rejected
   ▼
 failed
```

An unanswered review reaches the **configured** terminal state (`rejected` or `failed`) when it expires.

### Why these choices

- **`hook_event_id` unique**: one occurrence starts at most one run. With the dedup of `hook_events`, the database guarantees an event never runs a workflow twice. Insert the event and the run in the same transaction.
- **`SET NULL` on `hook_event_id`**: if old events are purged, the runs they started stay in the history.
- **`definition` copied**: editing the workflow afterwards never changes what a past run executed (ADR-0003); `run_steps.node_id` points into this copy.
- **Indexes**: `(workflow_id, created_at)` for the history of a workflow, newest first, and the cascade; `status` to find the runs to resume after a restart.

```sql
SELECT id, status, created_at, finished_at FROM runs
WHERE workflow_id = $1 ORDER BY created_at DESC LIMIT 20;
```

---

## `run_steps`

One row per node **executed**. Nodes of the condition branch not taken have no row.

| Column            | Type                                      | Meaning                                                                                                  |
| ----------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `id`              | `uuid` PK                                 | Also a natural **idempotency key** for the side effect of this step (see ENG-RETRY below)                |
| `run_id`          | `uuid` FK → `runs`, `ON DELETE CASCADE`   |                                                                                                          |
| `node_id`         | `varchar(64)`                             | Id of the node in the run's copy of the definition                                                       |
| `position`        | `integer`                                 | Execution order: `0` for the trigger, then `1`, `2`…                                                     |
| `status`          | `varchar(16)`, default `running`, `CHECK` | `running`, `retrying`, `succeeded`, `failed`, `suspended`                                                |
| `input`           | `jsonb` NULL, `CHECK`: an object          | Params actually used, **after** `{{ … }}` substitution; `NULL` for the trigger                           |
| `output`          | `jsonb` NULL, `CHECK`: an object          | Values the node published, read by later nodes through key paths. For the trigger: the occurrence's data |
| `error`           | `text` NULL                               | Last error of this node                                                                                  |
| `attempts`        | `integer`, default `0`, `CHECK >= 0`      | Executions done so far                                                                                   |
| `next_attempt_at` | `timestamptz` NULL, indexed               | When the next retry is due                                                                               |
| `created_at`      | `timestamptz`                             | When the node started                                                                                    |
| `finished_at`     | `timestamptz` NULL                        | When it ended                                                                                            |

This is what #19 asks for: "run history records each node's input, output and status".

Constraints:

- `UQ_run_steps_run_node` `UNIQUE (run_id, node_id)`: a node runs **at most once** per run; retries are attempts of the **same** row, never new rows.
- `UQ_run_steps_run_position` `UNIQUE (run_id, position)`: a clear order; it also serves "the steps of a run, in order" and the cascade.

### ENG-RETRY: how retry, persistence and idempotence fit together

1. A node fails with a transient error: `attempts` goes up, `status = 'retrying'`, and `next_attempt_at` is set with a growing delay (policy from configuration).
2. A loop in the server picks the due steps (`WHERE status = 'retrying' AND next_attempt_at <= now()`, served by the index). No broker: the schedule **is** in the database, so it survives a restart.
3. Before a side-effecting reaction runs again, it must not repeat an effect that already happened: the step `id` is stable across attempts and is used as the idempotency key (sent to providers that support one, or checked by the node before acting).
4. When the policy's maximum is reached: `status = 'failed'`, the run becomes `failed`, and a row is added to `dead_letters`.

---

## `dead_letters`

| Column        | Type                                                  | Meaning                                     |
| ------------- | ----------------------------------------------------- | ------------------------------------------- |
| `id`          | `uuid` PK                                             |                                             |
| `run_step_id` | `uuid` FK → `run_steps`, `ON DELETE CASCADE`, indexed | The step that gave up                       |
| `reason`      | `text`                                                | Last error, as shown to whoever inspects it |
| `attempts`    | `integer`                                             | Attempts made before giving up              |
| `created_at`  | `timestamptz`                                         | When it was dead-lettered                   |
| `replayed_at` | `timestamptz` NULL                                    | When it was replayed; `NULL` while it waits |

- **`UQ_dead_letters_open_step`**: a **partial** unique index (`WHERE replayed_at IS NULL`): at most one dead letter **waiting** per step. Once replayed, it stays as history; if the replay fails again, a new one can be created.
- **Replay** (the evaluator removes the cause, then replays): set `replayed_at`, put the step back to `retrying` with `next_attempt_at = now()`, and the run back to `running`. The input of the step is already stored, so nothing has to be rebuilt.

```sql
-- What is waiting to be replayed, oldest first
SELECT d.id, d.reason, d.attempts, s.node_id, s.run_id
FROM dead_letters d JOIN run_steps s ON s.id = d.run_step_id
WHERE d.replayed_at IS NULL ORDER BY d.created_at;
```

---

## Changing the schema

Through migrations only (see the root `README.md`, _Database migrations_). Read every generated migration: TypeORM does **not** detect changes to `CHECK` constraints (see `AlignRunStatuses`, written partly by hand).
