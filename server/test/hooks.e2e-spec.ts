import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { EngineService } from '../src/engine/engine.service';
import { HooksScheduler } from '../src/hooks/hooks.scheduler';
import { RegistryService } from '../src/registry/registry.service';
import {
  TOKEN_SOURCE,
  type TokenSource,
} from '../src/subscriptions/token-source';
import { RunStep } from '../src/runs/entities/run-step.entity';
import { Run } from '../src/runs/entities/run.entity';
import { User } from '../src/users/entities/user.entity';
import { Workflow } from '../src/workflows/entities/workflow.entity';

// The scheduler (#24) on a real PostgreSQL, with the real timer service
describe('Hooks scheduler (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let scheduler: HooksScheduler;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = await moduleRef.init();
    dataSource = app.get(DataSource);
    scheduler = app.get(HooksScheduler);
  });

  beforeEach(() => dataSource.query('DELETE FROM users'));
  afterAll(() => app.close());

  /** Every-minute timer workflow, last edited 2 minutes ago so a tick is due */
  async function timerWorkflow(enabled = true): Promise<Workflow> {
    const users = dataSource.getRepository(User);
    const workflows = dataSource.getRepository(Workflow);
    const user = await users.save(users.create({ email: 'pierre@epitech.eu' }));
    const workflow = await workflows.save(
      workflows.create({
        userId: user.id,
        name: 'Tick',
        enabled,
        definition: {
          trigger: {
            id: 'trigger',
            service: 'timer',
            action: 'every_minutes',
            params: { minutes: 1 },
          },
          steps: [],
        },
      }),
    );
    await dataSource.query(
      `UPDATE workflows SET updated_at = now() - interval '2 minutes' WHERE id = $1`,
      [workflow.id],
    );
    return workflow;
  }

  const runs = () => dataSource.getRepository(Run).find();

  it('starts a run for a new tick, with the trigger output as step 0', async () => {
    const workflow = await timerWorkflow();
    await scheduler.poll();

    const [run, ...others] = await runs();
    expect(others).toHaveLength(0);
    // No step after the trigger: the engine ends the run right away
    expect(run).toMatchObject({
      workflowId: workflow.id,
      status: 'succeeded',
    });
    expect(run.hookEventId).not.toBeNull();
    const steps = await dataSource
      .getRepository(RunStep)
      .findBy({ runId: run.id });
    expect(steps).toEqual([
      expect.objectContaining({
        nodeId: 'trigger',
        position: 0,
        status: 'succeeded',
        output: {
          fired_at: expect.stringMatching(/:00\.000Z$/) as string,
          iso_date: expect.any(String) as string,
        },
      }),
    ]);
  });

  it('runs a tick once, even after a restart', async () => {
    await timerWorkflow();
    await scheduler.poll();
    await scheduler.poll();
    // A new scheduler has no memory of the last check, like after a restart
    await new HooksScheduler(
      app.get(RegistryService),
      dataSource,
      app.get(EngineService),
      app.get<TokenSource>(TOKEN_SOURCE),
    ).poll();
    expect(await runs()).toHaveLength(1);
  });

  it('ignores disabled workflows', async () => {
    await timerWorkflow(false);
    await scheduler.poll();
    expect(await runs()).toHaveLength(0);
  });
});
