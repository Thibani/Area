import { Test } from '@nestjs/testing';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { AppModule } from '../src/app.module';
import { HookEvent } from '../src/hooks/entities/hook-event.entity';
import { Review } from '../src/reviews/entities/review.entity';
import { DeadLetter } from '../src/runs/entities/dead-letter.entity';
import { RunStep } from '../src/runs/entities/run-step.entity';
import { Run } from '../src/runs/entities/run.entity';
import { Subscription } from '../src/subscriptions/entities/subscription.entity';
import { UserIdentity } from '../src/users/entities/user-identity.entity';
import { User } from '../src/users/entities/user.entity';
import { Workflow } from '../src/workflows/entities/workflow.entity';

// The rules of the relational data model (#74), checked on a real PostgreSQL:
// foreign keys, ON DELETE rules and unique constraints are enforced by the
// database itself, whatever the code above it does.
describe('Data model (e2e, PostgreSQL)', () => {
  let dataSource: DataSource;
  let close: (() => Promise<void>) | undefined;
  let users: Repository<User>;
  let workflows: Repository<Workflow>;
  let hookEvents: Repository<HookEvent>;
  let runs: Repository<Run>;
  let steps: Repository<RunStep>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = await moduleRef.init();
    close = () => app.close();
    dataSource = app.get(DataSource);

    // Safety net: these tests delete every user
    const { current_database: name } = (
      await dataSource.query<{ current_database: string }[]>(
        'SELECT current_database()',
      )
    )[0];
    if (!name.endsWith('_test')) {
      throw new Error(
        `Refusing to run: database "${name}" is not a test database (*_test)`,
      );
    }

    users = dataSource.getRepository(User);
    workflows = dataSource.getRepository(Workflow);
    hookEvents = dataSource.getRepository(HookEvent);
    runs = dataSource.getRepository(Run);
    steps = dataSource.getRepository(RunStep);
  });

  beforeEach(async () => {
    // Everything else depends on a user, so this empties every table
    await dataSource.query('DELETE FROM users');
  });

  afterAll(async () => {
    await close?.();
  });

  /** Fails unless the promise is refused by the named database constraint */
  async function expectConstraint(
    promise: Promise<unknown>,
    constraint: string,
  ): Promise<void> {
    const error: unknown = await promise.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(QueryFailedError);
    expect((error as QueryFailedError).message).toContain(constraint);
  }

  function createUser(email = 'pierre@epitech.eu'): Promise<User> {
    return users.save(users.create({ email }));
  }

  function createWorkflow(userId: string): Promise<Workflow> {
    return workflows.save(
      workflows.create({ userId, name: 'Invoices', definition: {} }),
    );
  }

  function createRun(workflowId: string, hookEventId?: string): Promise<Run> {
    return runs.save(runs.create({ workflowId, hookEventId, definition: {} }));
  }

  function createStep(runId: string, nodeId: string, position: number) {
    return steps.save(steps.create({ runId, nodeId, position }));
  }

  async function count(table: string): Promise<number> {
    const [{ count: n }] = await dataSource.query<{ count: string }[]>(
      `SELECT count(*) FROM "${table}"`,
    );
    return Number(n);
  }

  describe('deleting a user', () => {
    it('removes their identities, subscriptions, workflows, runs and everything below through the cascades', async () => {
      const user = await createUser();
      await dataSource
        .getRepository(UserIdentity)
        .save({ userId: user.id, provider: 'google', subject: 'g-1' });
      await dataSource
        .getRepository(Subscription)
        .save({ userId: user.id, service: 'discord', accessToken: 'enc' });
      const workflow = await createWorkflow(user.id);
      const event = await hookEvents.save({
        workflowId: workflow.id,
        externalEventId: 'issue-42',
      });
      const run = await createRun(workflow.id, event.id);
      const step = await createStep(run.id, 'review', 1);
      await dataSource.getRepository(DeadLetter).save({
        runStepId: step.id,
        reason: 'timeout',
        attempts: 5,
      });
      await dataSource.getRepository(Review).save({
        runStepId: step.id,
        proposedValue: 'Invoice received',
        expiresAt: new Date(Date.now() + 60_000),
      });

      await users.delete(user.id);

      for (const table of [
        'user_identities',
        'subscriptions',
        'workflows',
        'hook_events',
        'runs',
        'run_steps',
        'dead_letters',
        'reviews',
      ]) {
        expect({ table, rows: await count(table) }).toEqual({
          table,
          rows: 0,
        });
      }
    });

    it('keeps the reviews they answered for other users, without their name', async () => {
      const owner = await createUser('owner@area.dev');
      const reviewer = await createUser('reviewer@area.dev');
      const run = await createRun((await createWorkflow(owner.id)).id);
      const step = await createStep(run.id, 'review', 1);
      const review = await dataSource.getRepository(Review).save({
        runStepId: step.id,
        proposedValue: 'draft',
        status: 'approved',
        decidedBy: reviewer.id,
        expiresAt: new Date(),
      });

      await users.delete(reviewer.id);

      const kept = await dataSource
        .getRepository(Review)
        .findOneByOrFail({ id: review.id });
      expect(kept.decidedBy).toBeNull();
    });
  });

  describe('hook events', () => {
    it('refuses the same occurrence twice for a workflow', async () => {
      const workflow = await createWorkflow((await createUser()).id);
      await hookEvents.save({
        workflowId: workflow.id,
        externalEventId: 'issue-42',
      });
      await expectConstraint(
        hookEvents.insert({
          workflowId: workflow.id,
          externalEventId: 'issue-42',
        }),
        'UQ_hook_events_workflow_external_event',
      );
    });

    it('lets the hooks detect a duplicate without an error (INSERT ... ON CONFLICT DO NOTHING)', async () => {
      const workflow = await createWorkflow((await createUser()).id);
      const insert = () =>
        hookEvents
          .createQueryBuilder()
          .insert()
          .values({ workflowId: workflow.id, externalEventId: 'issue-42' })
          .orIgnore()
          .returning('id')
          .execute();

      expect((await insert()).raw).toHaveLength(1);
      expect((await insert()).raw).toHaveLength(0);
    });

    it('accepts the same occurrence for two different workflows', async () => {
      const user = await createUser();
      for (const workflow of [
        await createWorkflow(user.id),
        await createWorkflow(user.id),
      ]) {
        await hookEvents.save({
          workflowId: workflow.id,
          externalEventId: 'issue-42',
        });
      }
      expect(await count('hook_events')).toBe(2);
    });
  });

  describe('runs', () => {
    it('starts at most one run per occurrence', async () => {
      const workflow = await createWorkflow((await createUser()).id);
      const event = await hookEvents.save({
        workflowId: workflow.id,
        externalEventId: 'issue-42',
      });
      await createRun(workflow.id, event.id);
      await expectConstraint(
        runs.insert({
          workflowId: workflow.id,
          hookEventId: event.id,
          definition: {},
        }),
        'UQ_runs_hook_event_id',
      );
    });

    it('stays in the history when its event is purged', async () => {
      const workflow = await createWorkflow((await createUser()).id);
      const event = await hookEvents.save({
        workflowId: workflow.id,
        externalEventId: 'issue-42',
      });
      const run = await createRun(workflow.id, event.id);

      await hookEvents.delete(event.id);

      const kept = await runs.findOneByOrFail({ id: run.id });
      expect(kept.hookEventId).toBeNull();
    });

    it('refuses an unknown status', async () => {
      const run = await createRun(
        (await createWorkflow((await createUser()).id)).id,
      );
      await expectConstraint(
        dataSource.query(`UPDATE runs SET status = 'pending' WHERE id = $1`, [
          run.id,
        ]),
        'CHK_runs_status',
      );
    });

    it('runs a node at most once per run', async () => {
      const run = await createRun(
        (await createWorkflow((await createUser()).id)).id,
      );
      await createStep(run.id, 'node_1', 1);
      await expectConstraint(
        steps.insert({ runId: run.id, nodeId: 'node_1', position: 2 }),
        'UQ_run_steps_run_node',
      );
    });
  });

  describe('dead letters', () => {
    it('keeps at most one waiting dead letter per step, and the replayed ones as history', async () => {
      const run = await createRun(
        (await createWorkflow((await createUser()).id)).id,
      );
      const step = await createStep(run.id, 'node_1', 1);
      const deadLetters = dataSource.getRepository(DeadLetter);
      const first = await deadLetters.save({
        runStepId: step.id,
        reason: '503',
        attempts: 5,
      });

      await expectConstraint(
        deadLetters.insert({ runStepId: step.id, reason: '503', attempts: 5 }),
        'UQ_dead_letters_open_step',
      );

      await deadLetters.update(first.id, { replayedAt: new Date() });
      await deadLetters.save({
        runStepId: step.id,
        reason: 'failed again',
        attempts: 5,
      });
      expect(await count('dead_letters')).toBe(2);
    });
  });

  describe('subscriptions', () => {
    it('allows one connected account per service and user', async () => {
      const user = await createUser();
      const subscriptions = dataSource.getRepository(Subscription);
      await subscriptions.save({
        userId: user.id,
        service: 'discord',
        accessToken: 'enc',
      });
      await expectConstraint(
        subscriptions.insert({
          userId: user.id,
          service: 'discord',
          accessToken: 'enc',
        }),
        'UQ_subscriptions_user_service',
      );
    });

    it('never loads the tokens by default', async () => {
      const user = await createUser();
      const subscriptions = dataSource.getRepository(Subscription);
      await subscriptions.save({
        userId: user.id,
        service: 'discord',
        accessToken: 'enc-access',
        refreshToken: 'enc-refresh',
      });
      const loaded = await subscriptions.findOneByOrFail({ userId: user.id });
      expect(loaded.accessToken).toBeUndefined();
      expect(loaded.refreshToken).toBeUndefined();
      expect(JSON.stringify(loaded)).not.toContain('enc-');
    });
  });

  describe('workflows', () => {
    it('refuses a definition that is not a JSON object', async () => {
      const user = await createUser();
      await expectConstraint(
        dataSource.query(
          `INSERT INTO workflows (user_id, name, definition) VALUES ($1, 'x', '[1, 2]')`,
          [user.id],
        ),
        'CHK_workflows_definition_object',
      );
    });
  });
});
