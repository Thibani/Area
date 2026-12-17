import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { SERVICES } from '../src/registry/registry.service';
import type { ServiceDef } from '../src/registry/registry.types';
import { UsersService } from '../src/users/users.service';

// Small catalogue: the real one has no reaction yet
const run = () => Promise.resolve([]);
const services: ServiceDef[] = [
  {
    id: 'timer',
    name: 'Timer',
    description: '',
    auth: 'none',
    actions: [
      {
        id: 'every_minutes',
        name: 'Every N minutes',
        description: '',
        params: [
          { name: 'minutes', type: 'number', description: '', required: true },
        ],
        publishes: [{ name: 'fired_at', type: 'string', description: '' }],
        execute: run,
      },
    ],
    reactions: [],
  },
  {
    id: 'chat',
    name: 'Chat',
    description: '',
    auth: 'none',
    actions: [],
    reactions: [
      {
        id: 'send',
        name: 'Send',
        description: '',
        params: [
          { name: 'text', type: 'string', description: '', required: true },
        ],
        publishes: [],
        execute: run,
      },
    ],
  },
];

const definition = {
  trigger: {
    id: 'trigger',
    service: 'timer',
    action: 'every_minutes',
    params: { minutes: 60 },
  },
  steps: [
    {
      kind: 'reaction',
      id: 'step_1',
      service: 'chat',
      reaction: 'send',
      params: { text: 'It is {{trigger.fired_at}}' },
    },
  ],
};

describe('Workflows (e2e)', () => {
  let app: INestApplication<App>;
  let alice = '';
  let bob = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SERVICES)
      .useValue(services)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();

    const users = app.get(UsersService);
    const jwt = app.get(JwtService);
    const token = async (email: string) =>
      `Bearer ${await jwt.signAsync({ sub: (await users.create(email, 'password123')).id })}`;
    alice = await token(`alice-${Date.now()}@example.com`);
    bob = await token(`bob-${Date.now()}@example.com`);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('create → list → get → disable → edit → delete', async () => {
    const created = await http()
      .post('/workflows')
      .set('Authorization', alice)
      .send({ name: 'Hourly ping', definition })
      .expect(201);
    const { id, enabled } = created.body as { id: string; enabled: boolean };
    expect(enabled).toBe(true);

    const list = await http()
      .get('/workflows')
      .set('Authorization', alice)
      .expect(200);
    expect((list.body as { id: string }[]).map((w) => w.id)).toEqual([id]);

    await http()
      .get(`/workflows/${id}`)
      .set('Authorization', alice)
      .expect(200);

    const disabled = await http()
      .patch(`/workflows/${id}`)
      .set('Authorization', alice)
      .send({ enabled: false })
      .expect(200);
    expect((disabled.body as { enabled: boolean }).enabled).toBe(false);

    const renamed = await http()
      .patch(`/workflows/${id}`)
      .set('Authorization', alice)
      .send({ name: 'Daily ping' })
      .expect(200);
    expect((renamed.body as { name: string }).name).toBe('Daily ping');

    await http()
      .delete(`/workflows/${id}`)
      .set('Authorization', alice)
      .expect(204);
    await http()
      .get(`/workflows/${id}`)
      .set('Authorization', alice)
      .expect(404);
  });

  it('refuses an invalid definition with one message per problem', async () => {
    const bad = structuredClone(definition);
    bad.steps[0].params.text = '{{nobody.key}}';
    const res = await http()
      .post('/workflows')
      .set('Authorization', alice)
      .send({ name: 'Broken', definition: bad })
      .expect(400);
    expect((res.body as { message: string[] }).message).toEqual([
      expect.stringContaining('steps[0].params.text'),
    ]);

    // Same check when editing
    const ok = await http()
      .post('/workflows')
      .set('Authorization', alice)
      .send({ name: 'Ok', definition })
      .expect(201);
    await http()
      .patch(`/workflows/${(ok.body as { id: string }).id}`)
      .set('Authorization', alice)
      .send({ definition: bad })
      .expect(400);
  });

  it('refuses a missing name or a non-object definition', async () => {
    await http()
      .post('/workflows')
      .set('Authorization', alice)
      .send({ definition })
      .expect(400);
    await http()
      .post('/workflows')
      .set('Authorization', alice)
      .send({ name: 'x', definition: [] })
      .expect(400);
  });

  it("hides other users' workflows", async () => {
    const created = await http()
      .post('/workflows')
      .set('Authorization', alice)
      .send({ name: 'Private', definition })
      .expect(201);
    const id = (created.body as { id: string }).id;

    await http().get(`/workflows/${id}`).set('Authorization', bob).expect(404);
    await http()
      .patch(`/workflows/${id}`)
      .set('Authorization', bob)
      .send({ enabled: false })
      .expect(404);
    await http()
      .delete(`/workflows/${id}`)
      .set('Authorization', bob)
      .expect(404);
    const list = await http()
      .get('/workflows')
      .set('Authorization', bob)
      .expect(200);
    expect(list.body).toEqual([]);
  });

  it('needs a token and a valid id', async () => {
    await http().get('/workflows').expect(401);
    await http()
      .get('/workflows/not-a-uuid')
      .set('Authorization', alice)
      .expect(400);
  });
});
