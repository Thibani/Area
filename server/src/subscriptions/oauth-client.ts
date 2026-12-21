/** Tokens a provider returns, after the code exchange or a refresh. */
export interface TokenSet {
  accessToken: string;
  refreshToken?: string;
  /** Absent when the provider's tokens do not expire (e.g. GitHub OAuth Apps) */
  expiresAt?: Date;
  scope?: string;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

/**
 * A provider answered with an error, or not at all. `transient`: unreachable or
 * a server error (5xx, 429), worth retrying; otherwise the provider refused.
 */
export class OAuthError extends Error {
  constructor(
    message: string,
    readonly transient: boolean,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

const TIMEOUT_MS = 10_000;

/**
 * Calls a provider's token endpoint (RFC 6749): the client authenticates with its
 * id and secret in the form body, and asks for JSON (GitHub answers form-encoded otherwise).
 */
export async function requestTokens(
  tokenUrl: string,
  form: Record<string, string>,
): Promise<TokenSet> {
  let response: Response;
  try {
    response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(form),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new OAuthError(
      `Provider unreachable: ${(error as Error).message}`,
      true,
      { cause: error },
    );
  }
  const body = (await response.json().catch(() => ({}))) as TokenResponse;
  // Some providers (GitHub) answer 200 with an "error" field
  if (!response.ok || body.error || !body.access_token)
    throw new OAuthError(
      body.error_description ??
        body.error ??
        `Provider answered ${response.status}`,
      response.status >= 500 || response.status === 429,
    );
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token || undefined,
    expiresAt:
      typeof body.expires_in === 'number'
        ? new Date(Date.now() + body.expires_in * 1000)
        : undefined,
    scope: body.scope || undefined,
  };
}
