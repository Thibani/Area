import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  ActionDef,
  Output,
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

const API = 'https://api.github.com';
const REPOSITORY = /^[\w.-]+\/[\w.-]+$/;

/** Headers of a call to the GitHub API on behalf of the connected user. */
const asUser = (token: string) => ({
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${token}`,
  'X-GitHub-Api-Version': '2022-11-28',
});

interface ApiIssue {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  created_at: string;
  user: { login: string } | null;
  /** Present when the "issue" is a pull request: GitHub lists both together */
  pull_request?: unknown;
}

/** Same values as `new_issue`, but polled with the user's connected account (#18). */
const issueOpened: ActionDef = {
  id: 'issue_opened',
  name: 'New issue (connected account)',
  description:
    'Fires when an issue is opened in a repository your GitHub account can read. Checked every 30 seconds, no webhook to set up',
  params: [
    {
      name: 'repository',
      type: 'string',
      description: 'Repository to watch, as owner/name',
      required: true,
    },
  ],
  publishes: newIssue.publishes,
  // Also blocks any path injection in the API URL built from it
  validate: ({ repository }) =>
    REPOSITORY.test(String(repository))
      ? []
      : ['"repository" must be owner/name'],
  async execute({ repository }, { accessToken, since }) {
    // First check: only the starting point is set, nothing older fires
    if (!since) return [];
    if (!accessToken) throw new Error('Connect your GitHub account first');
    const url = new URL(`${API}/repos/${String(repository)}/issues`);
    // `since` filters on the last update: new issues are among them, then checked one by one
    url.search = new URLSearchParams({
      state: 'all',
      since: since.toISOString(),
      sort: 'created',
      direction: 'asc',
      per_page: '100',
    }).toString();
    const response = await fetch(url, {
      headers: asUser(accessToken),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok)
      throw new Error(
        `GitHub answered ${response.status} for ${String(repository)}`,
      );
    const issues = (await response.json()) as ApiIssue[];
    return issues
      .filter((i) => !i.pull_request && new Date(i.created_at) > since)
      .map((i): Output => ({
        title: i.title,
        body: i.body ?? '',
        url: i.html_url,
        number: i.number,
        author: i.user?.login ?? '',
        repository: String(repository),
      }));
  },
};

/**
 * Connected with an OAuth App (#18): GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET, callback
 * URL `<SERVER_URL>/services/github/callback`. `new_issue` still works with a webhook
 * set up by hand; `issue_opened` uses the connected account.
 */
export const githubService: ServiceDef = {
  id: 'github',
  name: 'GitHub',
  description: 'Reacts to what happens in a GitHub repository.',
  auth: 'oauth2',
  oauth: {
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    // Read the repositories the user picks, private ones included
    scopes: ['repo'],
    // https://docs.github.com/rest/apps/oauth-applications#delete-an-app-token
    async revoke(accessToken, client) {
      const response = await fetch(`${API}/applications/${client.id}/token`, {
        method: 'DELETE',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Basic ${Buffer.from(`${client.id}:${client.secret}`).toString('base64')}`,
        },
        body: JSON.stringify({ access_token: accessToken }),
        signal: AbortSignal.timeout(10_000),
      });
      // 404: already revoked from GitHub's settings
      if (!response.ok && response.status !== 404)
        throw new Error(`GitHub answered ${response.status}`);
    },
  },
  actions: [newIssue, issueOpened],
  reactions: [],
};
