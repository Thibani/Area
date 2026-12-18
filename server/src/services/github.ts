import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  ActionDef,
  ServiceDef,
  WebhookRequest,
} from '../registry/registry.types';

const MIN_SECRET = 16;

/** GitHub signs each delivery with the webhook secret: HMAC-SHA256 of the raw body. */
function signedBy(secret: string, req: WebhookRequest): boolean {
  const header = req.headers['x-hub-signature-256'];
  if (typeof header !== 'string') return false;
  const expected = Buffer.from(
    `sha256=${createHmac('sha256', secret).update(req.rawBody).digest('hex')}`,
  );
  const received = Buffer.from(header);
  // Constant-time comparison: timing must not reveal how much of the signature matched
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}

interface IssuesPayload {
  action?: string;
  issue?: {
    id: number;
    number: number;
    title: string;
    body: string | null;
    html_url: string;
    user: { login: string };
  };
  repository?: { full_name: string };
}

const newIssue: ActionDef = {
  id: 'new_issue',
  name: 'New issue',
  description:
    'Fires when an issue is opened in a repository whose webhook points to this workflow',
  params: [
    {
      name: 'secret',
      type: 'string',
      description: `Webhook secret, at least ${MIN_SECRET} characters. In the repository: Settings > Webhooks > Add webhook, payload URL <server>/hooks/<workflow id>, content type application/json, the same secret, event "Issues"`,
      required: true,
    },
  ],
  publishes: [
    { name: 'title', type: 'string', description: 'Title of the issue' },
    {
      name: 'body',
      type: 'string',
      description: 'Text of the issue (empty if none)',
    },
    { name: 'url', type: 'string', description: 'Link to the issue' },
    { name: 'number', type: 'number', description: 'Issue number (#12)' },
    { name: 'author', type: 'string', description: 'Login of who opened it' },
    {
      name: 'repository',
      type: 'string',
      description: 'Repository, as owner/name',
    },
  ],
  validate: ({ secret }) =>
    String(secret).length >= MIN_SECRET
      ? []
      : [`"secret" must be at least ${MIN_SECRET} characters`],
  receive: (params, req) => {
    if (!signedBy(String(params.secret), req)) return null;
    const { action, issue, repository } = req.body as IssuesPayload;
    // Other events ("ping" when the webhook is created, edits, closes...) are accepted and ignored
    if (req.headers['x-github-event'] !== 'issues' || action !== 'opened')
      return [];
    if (!issue || !repository) return [];
    return [
      {
        // The issue id, not the delivery id: a redelivery of the same issue must not run twice
        id: String(issue.id),
        output: {
          title: issue.title,
          body: issue.body ?? '',
          url: issue.html_url,
          number: issue.number,
          author: issue.user.login,
          repository: repository.full_name,
        },
      },
    ];
  },
};

// shortcut: auth 'none', the user creates the webhook by hand; with OAuth (#18) the server should create
// it through the GitHub API and the service becomes 'oauth2'
export const githubService: ServiceDef = {
  id: 'github',
  name: 'GitHub',
  description: 'Reacts to what happens in a GitHub repository.',
  auth: 'none',
  actions: [newIssue],
  reactions: [],
};
