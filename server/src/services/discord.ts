import type { ReactionDef, ServiceDef } from '../registry/registry.types';

// Only Discord's own webhook URLs: the server never posts to an address the user picks (SSRF).
// Braces are not allowed either, so the URL can't be built from {{ }} data.
const WEBHOOK_URL =
  /^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/;
const MAX_LENGTH = 2000; // Discord's limit for a message

const sendWebhookMessage: ReactionDef = {
  id: 'send_webhook_message',
  name: 'Send a message with a webhook',
  description:
    'Posts a message in a Discord channel through one of its webhooks',
  params: [
    {
      name: 'webhook_url',
      type: 'string',
      description:
        'Webhook URL, from the channel settings: Integrations > Webhooks > Copy Webhook URL',
      required: true,
    },
    {
      name: 'content',
      type: 'string',
      description: `Message text, at most ${MAX_LENGTH} characters once {{ }} values are inserted`,
      required: true,
    },
  ],
  publishes: [
    {
      name: 'message_id',
      type: 'string',
      description: 'Id of the posted message',
    },
    {
      name: 'channel_id',
      type: 'string',
      description: 'Id of the channel it was posted in',
    },
  ],
  validate: ({ webhook_url, content }) => [
    ...(WEBHOOK_URL.test(String(webhook_url))
      ? []
      : [
          '"webhook_url" must be a Discord webhook URL (https://discord.com/api/webhooks/...)',
        ]),
    ...(String(content).trim() ? [] : ['"content" must not be empty']),
  ],
  execute: async (params) => {
    const url = String(params.webhook_url);
    const content = String(params.content);
    // Checked again: the run's copy of the params is what gets executed
    if (!WEBHOOK_URL.test(url)) throw new Error('Not a Discord webhook URL');
    // Only known once {{ }} values are inserted, so not at save time
    if (content.length > MAX_LENGTH)
      throw new Error(
        `Message too long: ${content.length} characters, Discord allows ${MAX_LENGTH}`,
      );

    // wait=true: Discord answers with the message, so its ids can be published
    const res = await fetch(`${url}?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // No pings: a value inserted from the trigger (an issue title...) could contain @everyone
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Discord answered ${res.status}`);
    const message = (await res.json()) as { id: string; channel_id: string };
    return { message_id: message.id, channel_id: message.channel_id };
  },
};

// shortcut: auth 'none' while the only node is the webhook one; becomes 'oauth2' with the
// "new message" action of #27, then the webhook reaction will need a connected account too
export const discordService: ServiceDef = {
  id: 'discord',
  name: 'Discord',
  description: 'Sends messages in Discord channels.',
  auth: 'none',
  actions: [],
  reactions: [sendWebhookMessage],
};
