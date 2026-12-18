import { createHmac } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Run } from '../src/runs/entities/run.entity';
import { User } from '../src/users/entities/user.entity';
import { Workflow } from '../src/workflows/entities/workflow.entity';

const SECRET = 'a-long-enough-secret';
const issue = {
  action: 'opened',
  issue: {
    id: 9001,
    number: 12,
    title: 'Login bug',
    body: 'Steps...',
    html_url: 'https://github.com/a/b/issues/12',
    user: { login: 'pierre' },
  },
  repository: { full_name: 'a/b' },
};

/** Starts the server like main.ts does (raw body kept for the signatures) */
async function boot(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>({
    rawBody: true,
  });
  return app.init();
}

// The webhook endpoint (#24) with the real GitHub service, on a real PostgreSQL
describe('Webhooks (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  beforeAll(async () => {
    app = await boot();
    dataSource = app.get(DataSource);
  });
  beforeEach(() => dataSource.query('DELETE FROM users'));
  afterAll(() => app.close());

  async function workflow(trigger: object, enabled = true) {
    const users = dataSource.getRepository(User);
    const workflows = dataSource.getRepository(Workflow);
    const user = await users.save(users.create({ email: 'pierre@epitech.eu' }));
    return workflows.save(
      workflows.create({
        userId: user.id,
        name: 'Issues',
        enabled,
        definition: { trigger: { id: 'trigger', ...trigger }, steps: [] },
      }),
    );
  }
  const githubWorkflow = (enabled = true) =>
    workflow(
      { service: 'github', action: 'new_issue', params: { secret: SECRET } },
      enabled,
    );

  /** Sends a delivery the way GitHub does: JSON body, signed with `secret` */
  function deliver(
    target: INestApplication<App>,
    workflowId: string,
    payload: unknown = issue,
    secret = SECRET,
  ) {
    const body = JSON.stringify(payload);
    return request(target.getHttpServer())
      .post(`/hooks/${workflowId}`)
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'issues')
      .set(
        'X-Hub-Signature-256',
        `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`,
      )
      .send(body);
  }

  /** Runs of the workflow, once the engine has finished them (it runs after the answer) */
  async function finishedRuns(workflowId: string): Promise<Run[]> {
    const repo = dataSource.getRepository(Run);
    for (let i = 0; i < 50; i++) {
      const runs = await repo.findBy({ workflowId });
      if (runs.every((r) => r.status !== 'running')) return runs;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error('Runs still running');
  }

  it('starts one run with the issue as the trigger output', async () => {
    const { id } = await githubWorkflow();
    await deliver(app, id).expect(202);

    const [run, ...others] = await finishedRuns(id);
    expect(others).toHaveLength(0);
    expect(run.status).toBe('succeeded');
    const [step] = await dataSource.query<{ output: object }[]>(
      'SELECT output FROM run_steps WHERE run_id = $1 AND position = 0',
      [run.id],
    );
    expect(step.output).toMatchObject({
      title: 'Login bug',
      number: 12,
      author: 'pierre',
    });
  });

  it('runs an issue once, even when GitHub redelivers it after a restart', async () => {
    const { id } = await githubWorkflow();
    await deliver(app, id).expect(202);
    await deliver(app, id).expect(202);

    // A second server process: nothing in memory, only the database
    const restarted = await boot();
    try {
      await deliver(restarted, id).expect(202);
    } finally {
      await restarted.close();
    }
    expect(await finishedRuns(id)).toHaveLength(1);
  });

  it('refuses a wrong signature and starts nothing', async () => {
    const { id } = await githubWorkflow();
    await deliver(app, id, issue, 'not-the-right-secret').expect(401);
    expect(await finishedRuns(id)).toHaveLength(0);
  });

  it('answers 404 for a disabled, polled or unknown workflow', async () => {
    const disabled = await githubWorkflow(false);
    await deliver(app, disabled.id).expect(404);
    await dataSource.query('DELETE FROM users');
    const timer = await workflow({
      service: 'timer',
      action: 'every_minutes',
      params: { minutes: 1 },
    });
    await deliver(app, timer.id).expect(404);
    await deliver(app, '00000000-0000-4000-8000-000000000000').expect(404);
  });

  it('accepts and ignores other events, like the ping sent when the webhook is created', async () => {
    const { id } = await githubWorkflow();
    await deliver(app, id, { ...issue, action: 'closed' }).expect(202);
    expect(await finishedRuns(id)).toHaveLength(0);
  });
});
