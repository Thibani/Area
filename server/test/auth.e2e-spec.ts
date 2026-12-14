import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { MailService } from '../src/mail/mail.service';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;

  // Fake mail service: keeps the link instead of sending an email
  let confirmLink = '';
  const mail = {
    sendConfirmation: (_to: string, link: string) => {
      confirmLink = link;
    },
  };

  const email = `test-${Date.now()}@example.com`;
  const password = 'password123';

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue(mail)
      .compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('register → confirm → login → me', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password })
      .expect(201);

    // Same email again
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password })
      .expect(409);

    // Not confirmed yet
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(401);

    const token = confirmLink.split('token=')[1];
    await request(app.getHttpServer())
      .get(`/auth/confirm?token=${token}`)
      .expect(204);

    // Wrong password
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'wrong-password' })
      .expect(401);

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    const { accessToken } = login.body as { accessToken: string };

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
  });

  it('register refuses an invalid email', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'not-an-email', password })
      .expect(400);
  });

  it('me refuses a request without token', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);
  });
});
