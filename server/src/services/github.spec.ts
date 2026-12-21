import { createHmac } from 'node:crypto';
import { RegistryService } from '../registry/registry.service';
import type { ActionDef } from '../registry/registry.types';
import { githubService } from './github';

const registry = new RegistryService([githubService]);
const newIssue = registry.action('github', 'new_issue') as Required<ActionDef>;
const SECRET = 'a-long-enough-secret';

const issue = {
  action: 'opened',
  issue: {
    id: 9001,
    number: 12,
    title: 'Login bug',
    body: null,
    html_url: 'https://github.com/a/b/issues/12',
    user: { login: 'pierre' },
  },
  repository: { full_name: 'a/b' },
};

/** A delivery as GitHub sends it, signed with `secret` */
function delivery(payload: unknown, event = 'issues', secret = SECRET) {
  const rawBody = Buffer.from(JSON.stringify(payload));
  const signature = `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  return {
    headers: { 'x-github-event': event, 'x-hub-signature-256': signature },
    rawBody,
    body: payload,
  };
}

describe('GitHub service: new_issue', () => {
  it('turns an opened issue into one occurrence, keyed by the issue id', () => {
    expect(newIssue.receive({ secret: SECRET }, delivery(issue))).toEqual([
      {
        id: '9001',
        output: {
          title: 'Login bug',
          body: '',
          url: 'https://github.com/a/b/issues/12',
          number: 12,
          author: 'pierre',
          repository: 'a/b',
        },
      },
    ]);
  });

  it('refuses a delivery signed with another secret, unsigned, or altered', () => {
    const params = { secret: SECRET };
    expect(
      newIssue.receive(params, delivery(issue, 'issues', 'another-secret-xx')),
    ).toBeNull();

    const unsigned = delivery(issue);
    delete (unsigned.headers as Record<string, string>)['x-hub-signature-256'];
    expect(newIssue.receive(params, unsigned)).toBeNull();

    // Body changed after signing
    const altered = delivery(issue);
    altered.rawBody = Buffer.from(
      JSON.stringify({ ...issue, action: 'closed' }),
    );
    expect(newIssue.receive(params, altered)).toBeNull();
  });

  it('ignores other events and actions', () => {
    const params = { secret: SECRET };
    expect(newIssue.receive(params, delivery({ zen: 'hi' }, 'ping'))).toEqual(
      [],
    );
    expect(
      newIssue.receive(params, delivery({ ...issue, action: 'closed' })),
    ).toEqual([]);
  });

  it('requires a secret of at least 16 characters', () => {
    expect(registry.validateParams(newIssue, { secret: SECRET })).toEqual([]);
    expect(registry.validateParams(newIssue, { secret: 'short' })).toEqual([
      '"secret" must be at least 16 characters',
    ]);
  });
});

describe('github.issue_opened (connected account)', () => {
  const issueOpened = registry.action(
    'github',
    'issue_opened',
  ) as Required<ActionDef>;
  const since = new Date('2026-12-20T10:00:00Z');
  const apiIssue = (number: number, createdAt: string, pr = false) => ({
    number,
    title: `Issue ${number}`,
    body: null,
    html_url: `https://github.com/a/b/issues/${number}`,
    created_at: createdAt,
    user: { login: 'pierre' },
    ...(pr ? { pull_request: {} } : {}),
  });
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify([
          apiIssue(1, '2026-12-19T09:00:00Z'), // older, only updated since
          apiIssue(2, '2026-12-20T10:05:00Z'),
          apiIssue(3, '2026-12-20T10:06:00Z', true), // a pull request
        ]),
      ),
    );
  });

  afterEach(() => fetchMock.mockRestore());

  it("calls GitHub with the user's token and returns only the new issues", async () => {
    const outputs = await issueOpened.execute(
      { repository: 'a/b' },
      { userId: 'u', accessToken: 'gho_token', since },
    );
    expect(outputs).toEqual([
      {
        title: 'Issue 2',
        body: '',
        url: 'https://github.com/a/b/issues/2',
        number: 2,
        author: 'pierre',
        repository: 'a/b',
      },
    ]);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toContain('/repos/a/b/issues?');
    expect(url.searchParams.get('since')).toBe(since.toISOString());
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer gho_token',
    );
  });

  it('only sets the starting point on the first check', async () => {
    expect(
      await issueOpened.execute(
        { repository: 'a/b' },
        { userId: 'u', accessToken: 'gho_token' },
      ),
    ).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses anything but owner/name as repository', () => {
    expect(
      registry.validateParams(issueOpened, { repository: '../../user' }),
    ).toEqual(['"repository" must be owner/name']);
  });
});
