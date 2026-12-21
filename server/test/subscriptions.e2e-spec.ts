import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { HooksScheduler } from '../src/hooks/hooks.scheduler';
import { SERVICES } from '../src/registry/registry.service';
import type { NodeContext, ServiceDef } from '../src/registry/registry.types';
import { Run } from '../src/runs/entities/run.entity';
import { Subscription } from '../src/subscriptions/entities/subscription.entity';
import { SubscriptionsService } from '../src/subscriptions/subscriptions.service';
import { User } from '../src/users/entities/user.entity';
import { Workflow } from '../src/workflows/entities/workflow.entity';

const TOKEN_URL = 'https://provider.test/token';

/** What the polled action of the fake service received, last time it ran */
let lastContext: NodeContext | undefined;
const revoked: string[] = [];

// A fake OAuth2 provider ("acme"): the flow is the one GitHub uses, without GitHub
const services: ServiceDef[] = [
  {
    id: 'acme',
    name: 'Acme',
    description: '',
    auth: 'oauth2',
    oauth: {
      authorizeUrl: 'https://provider.test/authorize',
      tokenUrl: TOKEN_URL,
      scopes: ['read', 'write'],
      revoke: (token) => {
        revoked.push(token);
        return Promise.resolve();
      },
    },
    actions: [
      {
        id: 'ping',
        name: 'Ping',
        description: '',
        params: [],
        publishes: [{ name: 'at', type: 'string', description: '' }],
        execute: (_params, ctx) => {
          lastContext = ctx;
          return Promise.resolve([]);
        },
      },
    ],
    reactions: [],
  },
  {
    id: 'unconfigured',
    name: 'Unconfigured',
    description: '',
    auth: 'oauth2',
    oauth: {
      authorizeUrl: 'https://other.test/authorize',
      tokenUrl: 'https://other.test/token',
      scopes: [],
    },
    actions: [],
    reactions: [],
  },
  {
    id: 'timer',
    name: 'Timer',
    description: '',
    auth: 'none',
    actions: [],
    reactions: [],
  },
];

/** A token endpoint answer, as providers send it */
const tokenResponse = (body: object, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// OAuth2 subscriptions (#18) on a real PostgreSQL, with a fake provider
describe('Subscriptions (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let subscriptions: SubscriptionsService;
  let fetchMock: jest.SpyInstance;
  let user: User;
  let bearer: string;

  beforeAll(async () => {
    process.env.ACME_CLIENT_ID = 'acme-client';
    process.env.ACME_CLIENT_SECRET = 'acme-secret';
    process.env.SERVER_URL = 'http://api.test';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SERVICES)
      .useValue(services)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    dataSource = app.get(DataSource);
    subscriptions = app.get(SubscriptionsService);
  });

  beforeEach(async () => {
    await dataSource.query('DELETE FROM users');
    const users = dataSource.getRepository(User);
    user = await users.save(users.create({ email: 'pierre@epitech.eu' }));
    bearer = `Bearer ${await app.get(JwtService).signAsync({ sub: user.id })}`;
    fetchMock = jest.spyOn(global, 'fetch');
    revoked.length = 0;
    lastContext = undefined;
  });

  afterEach(() => fetchMock.mockRestore());
  afterAll(() => app.close());

  const server = () => app.getHttpServer();

  /** The provider URL /connect answers with */
  async function connectUrl(service = 'acme'): Promise<URL> {
    const res = await request(server())
      .get(`/services/${service}/connect`)
      .set('Authorization', bearer)
      .expect(200);
    return new URL((res.body as { url: string }).url);
  }

  /** Runs the whole flow: connect, provider redirect, callback. Returns the redirect target. */
  async function connect(tokens: object = {}) {
    fetchMock.mockResolvedValueOnce(
      tokenResponse({
        access_token: 'acme-access-1',
        refresh_token: 'acme-refresh-1',
        expires_in: 3600,
        scope: 'read write',
        ...tokens,
      }),
    );
    const state = (await connectUrl()).searchParams.get('state');
    const res = await request(server())
      .get(`/services/acme/callback?code=the-code&state=${state}`)
      .expect(302);
    return new URL(res.headers.location);
  }

  /** The stored row, tokens included (never loaded by default) */
  const stored = () =>
    dataSource
      .getRepository(Subscription)
      .createQueryBuilder('s')
      .addSelect(['s.accessToken', 's.refreshToken'])
      .where({ userId: user.id, service: 'acme' })
      .getOne();

  describe('connect', () => {
    it('needs a signed-in user', () =>
      request(server()).get('/services/acme/connect').expect(401));

    it('sends the user to the provider with the client id, the scopes and a signed state', async () => {
      const url = await connectUrl();
      expect(url.origin + url.pathname).toBe('https://provider.test/authorize');
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        response_type: 'code',
        client_id: 'acme-client',
        redirect_uri: 'http://api.test/services/acme/callback',
        scope: 'read write',
      });
      expect(url.searchParams.get('state')).toBeTruthy();
    });

    it('refuses a service without an account to connect', () =>
      request(server())
        .get('/services/timer/connect')
        .set('Authorization', bearer)
        .expect(404));

    it('answers 503 when the service has no OAuth client on this server', () =>
      request(server())
        .get('/services/unconfigured/connect')
        .set('Authorization', bearer)
        .expect(503));

    it('never accepts the state as a login token', async () => {
      const state = (await connectUrl()).searchParams.get('state');
      await request(server())
        .get('/subscriptions')
        .set('Authorization', `Bearer ${state}`)
        .expect(401);
    });
  });

  describe('callback', () => {
    it('stores the tokens encrypted and sends the user back to the web client', async () => {
      const back = await connect();
      expect(back.origin + back.pathname).toBe(
        'http://localhost:8081/services',
      );
      expect(back.searchParams.get('connected')).toBe('acme');

      // The code was exchanged with the client's credentials
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(TOKEN_URL);
      expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({
        grant_type: 'authorization_code',
        code: 'the-code',
        redirect_uri: 'http://api.test/services/acme/callback',
        client_id: 'acme-client',
        client_secret: 'acme-secret',
      });

      // What a database dump shows: no token in clear
      const [row] = await dataSource.query<
        { access_token: string; refresh_token: string }[]
      >('SELECT access_token, refresh_token FROM subscriptions');
      expect(row.access_token).not.toContain('acme-access-1');
      expect(row.refresh_token).not.toContain('acme-refresh-1');
      expect(row.access_token.split('.')).toHaveLength(4);
      expect(await subscriptions.accessToken(user.id, 'acme')).toBe(
        'acme-access-1',
      );
    });

    it('refuses a forged state, and stores nothing', async () => {
      const res = await request(server())
        .get('/services/acme/callback?code=the-code&state=forged')
        .expect(302);
      expect(new URL(res.headers.location).searchParams.get('error')).toBe(
        'Invalid or expired connection request',
      );
      expect(fetchMock).not.toHaveBeenCalled();
      expect(await stored()).toBeNull();
    });

    it('refuses a state issued for another service', async () => {
      const state = (await connectUrl()).searchParams.get('state');
      const res = await request(server())
        .get(`/services/unconfigured/callback?code=c&state=${state}`)
        .expect(302);
      expect(new URL(res.headers.location).searchParams.get('error')).toBe(
        'Unconfigured is not configured on this server',
      );
      expect(await stored()).toBeNull();
    });

    it('reports a refusal at the provider', async () => {
      const res = await request(server())
        .get('/services/acme/callback?error=access_denied')
        .expect(302);
      expect(new URL(res.headers.location).searchParams.get('error')).toBe(
        'access_denied',
      );
    });

    it('replaces the tokens when the service is connected again', async () => {
      await connect();
      await connect({ access_token: 'acme-access-2' });
      expect(await dataSource.getRepository(Subscription).count()).toBe(1);
      expect(await subscriptions.accessToken(user.id, 'acme')).toBe(
        'acme-access-2',
      );
    });
  });

  describe('list', () => {
    it('lists the connected services without any token', async () => {
      await connect();
      const { body } = (await request(server())
        .get('/subscriptions')
        .set('Authorization', bearer)
        .expect(200)) as { body: unknown };
      expect(body).toEqual([
        {
          service: 'acme',
          status: 'active',
          scope: 'read write',
          connectedAt: expect.any(String) as string,
        },
      ]);
      expect(JSON.stringify(body)).not.toContain('acme-access');
    });
  });

  describe('refresh', () => {
    /** Makes the stored access token expire in `ms` */
    const expireIn = (ms: number) =>
      dataSource
        .getRepository(Subscription)
        .update(
          { userId: user.id },
          { tokenExpiresAt: new Date(Date.now() + ms) },
        );

    it('refreshes an access token that expires soon before handing it out', async () => {
      await connect();
      await expireIn(10_000);
      fetchMock.mockResolvedValueOnce(
        tokenResponse({ access_token: 'acme-access-2', expires_in: 3600 }),
      );

      expect(await subscriptions.accessToken(user.id, 'acme')).toBe(
        'acme-access-2',
      );
      const [, init] = fetchMock.mock.calls[1] as [string, RequestInit];
      expect(Object.fromEntries(init.body as URLSearchParams)).toMatchObject({
        grant_type: 'refresh_token',
        refresh_token: 'acme-refresh-1',
      });
      // No new refresh token sent: the current one is kept
      const row = await stored();
      expect(row?.refreshToken).toBeTruthy();
      expect(row?.tokenExpiresAt?.getTime()).toBeGreaterThan(
        Date.now() + 3_000_000,
      );
    });

    it('refreshes expiring tokens in the background, with no client', async () => {
      await connect();
      await expireIn(60_000);
      fetchMock.mockResolvedValueOnce(
        tokenResponse({ access_token: 'acme-access-2', expires_in: 3600 }),
      );
      expect(await subscriptions.refreshExpiring()).toBe(1);
      expect(await subscriptions.accessToken(user.id, 'acme')).toBe(
        'acme-access-2',
      );
    });

    it('marks the connection expired when the provider refuses the refresh', async () => {
      await connect();
      await expireIn(10_000);
      fetchMock.mockResolvedValueOnce(
        tokenResponse({ error: 'invalid_grant' }, 400),
      );
      await expect(subscriptions.accessToken(user.id, 'acme')).rejects.toThrow(
        /expired \(invalid_grant\)/,
      );
      expect((await stored())?.status).toBe('expired');
    });

    it('keeps the tokens when the provider is only unreachable', async () => {
      await connect();
      await expireIn(10_000);
      fetchMock.mockRejectedValueOnce(new Error('ECONNRESET'));
      await expect(subscriptions.accessToken(user.id, 'acme')).rejects.toThrow(
        /unreachable/,
      );
      expect((await stored())?.status).toBe('active');
    });
  });

  describe('unsubscribe', () => {
    it('revokes the token at the provider, then deletes it', async () => {
      await connect();
      await request(server())
        .delete('/subscriptions/acme')
        .set('Authorization', bearer)
        .expect(204);
      expect(revoked).toEqual(['acme-access-1']);
      expect(await stored()).toBeNull();
      await request(server())
        .delete('/subscriptions/acme')
        .set('Authorization', bearer)
        .expect(404);
    });
  });

  describe('hooks', () => {
    async function pingWorkflow() {
      const workflows = dataSource.getRepository(Workflow);
      const workflow = await workflows.save(
        workflows.create({
          userId: user.id,
          name: 'Ping',
          definition: {
            trigger: {
              id: 'trigger',
              service: 'acme',
              action: 'ping',
              params: {},
            },
            steps: [],
          },
        }),
      );
      return workflow;
    }

    it("gives a polled trigger the user's token, with no client open", async () => {
      await connect();
      await pingWorkflow();
      await app.get(HooksScheduler).poll();
      expect(lastContext).toMatchObject({
        userId: user.id,
        accessToken: 'acme-access-1',
      });
    });

    it('does not run the trigger of a service the user has not connected', async () => {
      await pingWorkflow();
      await app.get(HooksScheduler).poll();
      expect(lastContext).toBeUndefined();
      expect(await dataSource.getRepository(Run).count()).toBe(0);
    });
  });
});
