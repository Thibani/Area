import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { EngineService } from '../src/engine/engine.service';
import { HooksScheduler } from '../src/hooks/hooks.scheduler';
import { SERVICES } from '../src/registry/registry.service';
import type { ReactionDef, ServiceDef } from '../src/registry/registry.types';
import { RunStep } from '../src/runs/entities/run-step.entity';
import { Run } from '../src/runs/entities/run.entity';
import { timerService } from '../src/services/timer';
import { User } from '../src/users/entities/user.entity';
import { Workflow } from '../src/workflows/entities/workflow.entity';
import type { WorkflowDefinition } from '../src/workflows/workflow.types';

// Fake chat service: records the messages instead of calling a real API
const sent: string[] = [];
const send: ReactionDef = {
  id: 'send',
  name: 'Send',
  description: '',
  params: [{ name: 'text', type: 'string', description: '', required: true }],
  publishes: [{ name: 'message_id', type: 'string', description: '' }],
  execute: (params) => {
    sent.push(String(params.text));
    return Promise.resolve({ message_id: `msg-${sent.length}` });
  },
};
const chat: ServiceDef = {
  id: 'chat',
  name: 'Chat',
  description: '',
  auth: 'none',
  actions: [],
  reactions: [send],
};

// Every minute -> 2 messages -> if the tick has a date, one more message, else another one
const definition: WorkflowDefinition = {
  trigger: {
    id: 'trigger',
    service: 'timer',
    action: 'every_minutes',
    params: { minutes: 1 },
  },
  steps: [
    {
      kind: 'reaction',
      id: 'notify',
      service: 'chat',
      reaction: 'send',
      params: { text: 'Tick at {{trigger.fired_at}}' },
    },
    {
      kind: 'reaction',
      id: 'log',
      service: 'chat',
      reaction: 'send',
      params: { text: 'Logged after {{notify.message_id}}' },
    },
    {
      kind: 'condition',
      id: 'has_date',
      left: '{{trigger.iso_date}}',
      op: 'contains',
      right: '-',
      then: [
        {
          kind: 'reaction',
          id: 'yes',
          service: 'chat',
          reaction: 'send',
          params: { text: 'Day {{trigger.iso_date}}' },
        },
      ],
      else: [
        {
          kind: 'reaction',
          id: 'no',
          service: 'chat',
          reaction: 'send',
          params: { text: 'No date' },
        },
      ],
    },
  ],
};

// The engine (#19) on a real PostgreSQL: the history is in runs and run_steps
describe('Workflow engine (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // The real timer, plus the fake chat service instead of real services
      .overrideProvider(SERVICES)
      .useValue([timerService, chat])
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    dataSource = app.get(DataSource);
  });

  beforeEach(async () => {
    sent.length = 0;
    await dataSource.query('DELETE FROM users');
  });
  afterAll(() => app.close());

  /** A saved workflow, last edited 2 minutes ago so a timer tick is due */
  async function createWorkflow(): Promise<Workflow> {
    const users = dataSource.getRepository(User);
    const workflows = dataSource.getRepository(Workflow);
    const user = await users.save(users.create({ email: 'pierre@epitech.eu' }));
    const workflow = await workflows.save(
      workflows.create({ userId: user.id, name: 'Ticks', definition }),
    );
    await dataSource.query(
      `UPDATE workflows SET updated_at = now() - interval '2 minutes' WHERE id = $1`,
      [workflow.id],
    );
    return workflow;
  }

  /** The steps of a run as stored, in execution order */
  const stepsOf = (runId: string) =>
    dataSource
      .getRepository(RunStep)
      .find({ where: { runId }, order: { position: 'ASC' } });

  it('records the run and every node in the database', async () => {
    const workflow = await createWorkflow();
    const tick = {
      fired_at: '2026-12-17T10:00:00.000Z',
      iso_date: '2026-12-17',
    };

    const runId = await app.get(EngineService).execute(workflow, tick);

    const run = await dataSource
      .getRepository(Run)
      .findOneByOrFail({ id: runId });
    expect(run).toMatchObject({ status: 'succeeded', error: null });
    expect(run.finishedAt).toBeInstanceOf(Date);
    expect(run.definition).toEqual(definition);

    // Each node's input, output and status; the "else" branch has no row
    expect(await stepsOf(runId)).toEqual([
      expect.objectContaining({
        nodeId: 'trigger',
        position: 0,
        input: null,
        output: tick,
        status: 'succeeded',
      }),
      expect.objectContaining({
        nodeId: 'notify',
        position: 1,
        input: { text: 'Tick at 2026-12-17T10:00:00.000Z' },
        output: { message_id: 'msg-1' },
        status: 'succeeded',
      }),
      expect.objectContaining({
        nodeId: 'log',
        position: 2,
        input: { text: 'Logged after msg-1' },
        status: 'succeeded',
      }),
      expect.objectContaining({
        nodeId: 'has_date',
        position: 3,
        input: { left: '2026-12-17', right: '-' },
        output: { result: true },
        status: 'succeeded',
      }),
      expect.objectContaining({
        nodeId: 'yes',
        position: 4,
        input: { text: 'Day 2026-12-17' },
        status: 'succeeded',
      }),
    ]);
  });

  it('records the failed node and the reason when a value is missing', async () => {
    const workflow = await createWorkflow();

    const runId = await app
      .get(EngineService)
      .execute(workflow, { iso_date: '2026-12-17' }); // no fired_at

    const run = await dataSource
      .getRepository(Run)
      .findOneByOrFail({ id: runId });
    expect(run).toMatchObject({
      status: 'failed',
      error: 'Missing value for {{trigger.fired_at}}',
    });
    const steps = await stepsOf(runId);
    expect(steps.map((s) => [s.nodeId, s.status])).toEqual([
      ['trigger', 'succeeded'],
      ['notify', 'failed'],
    ]);
    expect(steps[1].error).toBe('Missing value for {{trigger.fired_at}}');
    expect(sent).toEqual([]);
  });

  it('runs end to end from a timer tick, with no client', async () => {
    await createWorkflow();

    // What happens every 30 s in the running server
    await app.get(HooksScheduler).poll();

    const [run, ...others] = await dataSource.getRepository(Run).find();
    expect(others).toHaveLength(0);
    expect(run.status).toBe('succeeded');
    expect(run.hookEventId).not.toBeNull();
    expect((await stepsOf(run.id)).map((s) => s.nodeId)).toEqual([
      'trigger',
      'notify',
      'log',
      'has_date',
      'yes',
    ]);
    expect(sent).toHaveLength(3);
    expect(sent[0]).toMatch(/^Tick at \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/);
  });
});
