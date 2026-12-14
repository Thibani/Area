import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('/about.json (GET)', async () => {
    const res = await request(app.getHttpServer())
      .get('/about.json')
      .expect(200);
    const body = res.body as {
      version: number;
      server: {
        current_time: unknown;
        services: { id: string; actions: { id: string }[] }[];
      };
    };
    expect(body.version).toBe(1);
    expect(typeof body.server.current_time).toBe('number');
    const timer = body.server.services.find((s) => s.id === 'timer');
    expect(timer?.actions.map((a) => a.id)).toEqual([
      'every_minutes',
      'at_datetime',
    ]);
  });

  afterEach(async () => {
    await app.close();
  });
});
