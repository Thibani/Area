import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { GoogleOIDCService } from './google-oidc.service';

const settings = {
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'secret',
  GOOGLE_REDIRECT_URI: 'http://localhost:8080/auth/google/callback',
};

// What Google's verified ID token would contain; no network call is made
function googleAnswers(payload: Record<string, unknown>) {
  // `as never`: both methods have callback overloads that jest's types cannot pick from
  jest
    .spyOn(OAuth2Client.prototype, 'getToken')
    .mockResolvedValue({ tokens: { id_token: 'jwt' } } as never);
  jest
    .spyOn(OAuth2Client.prototype, 'verifyIdToken')
    .mockResolvedValue({ getPayload: () => payload } as never);
}

describe('GoogleOIDCService', () => {
  const google = new GoogleOIDCService(new ConfigService(settings));
  const identity = { sub: 'google-42', email: 'a@b.c', email_verified: true };

  afterEach(() => jest.restoreAllMocks());

  it('sends the state and the nonce to Google', () => {
    const url = new URL(google.authUrl('the-state', 'the-nonce')!);
    expect(url.searchParams.get('state')).toBe('the-state');
    expect(url.searchParams.get('nonce')).toBe('the-nonce');
  });

  it('accepts an ID token carrying the nonce of this login', async () => {
    googleAnswers({ ...identity, nonce: 'the-nonce' });
    await expect(google.identify('code', 'the-nonce')).resolves.toEqual({
      subject: 'google-42',
      email: 'a@b.c',
    });
  });

  it.each([
    ['another nonce', 'other-nonce'],
    ['no nonce', undefined],
  ])('refuses an ID token with %s', async (_, nonce) => {
    googleAnswers({ ...identity, nonce });
    await expect(google.identify('code', 'the-nonce')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('is off when Google is not configured', () => {
    expect(
      new GoogleOIDCService(new ConfigService({})).authUrl('s', 'n'),
    ).toBeNull();
  });
});
