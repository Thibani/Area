import { RegistryService } from '../registry/registry.service';
import { discordService } from './discord';

const registry = new RegistryService([discordService]);
const send = registry.reaction('discord', 'send_webhook_message')!;
const URL = 'https://discord.com/api/webhooks/123456/abc_DEF-ghi';
const ctx = { userId: 'u' };

describe('Discord service', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  describe('validation', () => {
    it('accepts a Discord webhook URL and a message with {{ }}', () => {
      for (const webhook_url of [
        URL,
        'https://discordapp.com/api/webhooks/1/x',
      ])
        expect(
          registry.validateParams(send, {
            webhook_url,
            content: 'Tick at {{trigger.fired_at}}',
          }),
        ).toEqual([]);
    });

    it('refuses any other address, so the server never posts elsewhere', () => {
      for (const webhook_url of [
        'http://discord.com/api/webhooks/1/x',
        'https://discord.com.evil.io/api/webhooks/1/x',
        'https://evil.io/?https://discord.com/api/webhooks/1/x',
        'https://discord.com/api/webhooks/1/{{trigger.token}}',
        'https://discord.com/api/webhooks/1/x?wait=false',
      ])
        expect(
          registry.validateParams(send, { webhook_url, content: 'hi' }),
        ).toEqual([
          '"webhook_url" must be a Discord webhook URL (https://discord.com/api/webhooks/...)',
        ]);
    });

    it('refuses an empty message', () => {
      expect(
        registry.validateParams(send, { webhook_url: URL, content: '  ' }),
      ).toEqual(['"content" must not be empty']);
    });
  });

  describe('execute', () => {
    it('posts the message without pings and publishes its ids', async () => {
      fetchMock.mockResolvedValue(
        Response.json({ id: '999', channel_id: '42' }),
      );
      await expect(
        send.execute({ webhook_url: URL, content: 'Hello @everyone' }, ctx),
      ).resolves.toEqual({ message_id: '999', channel_id: '42' });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`${URL}?wait=true`);
      expect(JSON.parse(init.body as string)).toEqual({
        content: 'Hello @everyone',
        allowed_mentions: { parse: [] },
      });
    });

    it('fails on an error answer from Discord', async () => {
      fetchMock.mockResolvedValue(new Response(null, { status: 404 }));
      await expect(
        send.execute({ webhook_url: URL, content: 'hi' }, ctx),
      ).rejects.toThrow('Discord answered 404');
    });

    it('fails without calling Discord on a bad URL or a too long message', async () => {
      await expect(
        send.execute({ webhook_url: 'https://evil.io', content: 'hi' }, ctx),
      ).rejects.toThrow('Not a Discord webhook URL');
      await expect(
        send.execute({ webhook_url: URL, content: 'x'.repeat(2001) }, ctx),
      ).rejects.toThrow('Message too long: 2001 characters');
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
