import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import { AboutController } from './about.controller';
import { RegistryService, SERVICES } from './registry.service';
import type { ReactionDef, ServiceDef } from './registry.types';

const send: ReactionDef = {
  id: 'send_message',
  name: 'Send a message',
  description: 'Posts a message',
  params: [
    { name: 'text', type: 'string', description: 'Message', required: true },
    {
      name: 'silent',
      type: 'boolean',
      description: 'No ping',
      required: false,
    },
  ],
  publishes: [{ name: 'message_id', type: 'string', description: 'Posted id' }],
  validate: (p) => (String(p.text).length > 10 ? ['Text too long'] : []),
  execute: () => Promise.resolve({ message_id: '1' }),
};

const chat: ServiceDef = {
  id: 'chat',
  name: 'Chat',
  description: 'Fake service',
  auth: 'oauth2',
  actions: [],
  reactions: [send],
};

const registry = (services: ServiceDef[]) => new RegistryService(services);

describe('RegistryService', () => {
  it('finds nodes by service and id', () => {
    const r = registry([chat]);
    expect(r.reaction('chat', 'send_message')).toBe(send);
    expect(r.reaction('chat', 'nope')).toBeUndefined();
    expect(r.action('nope', 'send_message')).toBeUndefined();
  });

  it('rejects duplicate and malformed ids at startup', () => {
    expect(() => registry([chat, chat])).toThrow('Duplicate service id');
    expect(() => registry([{ ...chat, id: 'Bad-Id' }])).toThrow(
      'Invalid service id',
    );
    expect(() => registry([{ ...chat, reactions: [send, send] }])).toThrow(
      'chat.send_message',
    );
  });

  it('validates params against the declared schema, then the node rules', () => {
    const r = registry([chat]);
    expect(r.validateParams(send, { text: 'hi' })).toEqual([]);
    expect(r.validateParams(send, {})).toEqual([
      'Missing required param "text"',
    ]);
    expect(r.validateParams(send, { text: 1, extra: true })).toEqual([
      'Param "text" must be a string',
      'Unknown param "extra"',
    ]);
    expect(r.validateParams(send, { text: 'far too long text' })).toEqual([
      'Text too long',
    ]);
  });
});

describe('AboutController', () => {
  it('lists services with identifiers, descriptions and params, without code', async () => {
    const mod = await Test.createTestingModule({
      controllers: [AboutController],
      providers: [RegistryService, { provide: SERVICES, useValue: [chat] }],
    }).compile();
    const about = mod.get(AboutController).about({ ip: '10.0.0.1' } as Request);

    expect(about.version).toBe(1);
    expect(about.client.host).toBe('10.0.0.1');
    expect(
      Math.abs(about.server.current_time - Date.now() / 1000),
    ).toBeLessThan(5);
    expect(about.server.services).toEqual([
      {
        id: 'chat',
        name: 'Chat',
        description: 'Fake service',
        auth: 'oauth2',
        actions: [],
        reactions: [
          {
            id: 'send_message',
            name: 'Send a message',
            description: 'Posts a message',
            params: send.params,
            publishes: send.publishes,
          },
        ],
      },
    ]);
  });
});
