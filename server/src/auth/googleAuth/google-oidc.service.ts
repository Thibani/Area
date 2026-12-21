import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

export interface GoogleIdentity {
  subject: string;
  email: string;
}

@Injectable()
export class GoogleOIDCService {
  private readonly client: OAuth2Client | null;
  private readonly clientId: string;

  constructor(config: ConfigService) {
    this.clientId = config.get<string>('GOOGLE_CLIENT_ID') ?? '';
    const clientSecret = config.get<string>('GOOGLE_CLIENT_SECRET');
    const redirectUri = config.get<string>('GOOGLE_REDIRECT_URI');
    this.client =
      this.clientId && clientSecret && redirectUri
        ? new OAuth2Client({
            clientId: this.clientId,
            clientSecret,
            redirectUri,
          })
        : null;
  }

  get enabled(): boolean {
    return this.client != null;
  }

  /**
   * `state` comes back in the callback URL (CSRF check); `nonce` comes back
   * inside the signed ID token, so a token issued for another login attempt
   * (replayed or injected) is refused.
   */
  authUrl(state: string, nonce: string): string | null {
    if (!this.client) return null;

    return this.client.generateAuthUrl({
      scope: ['openid', 'email'],
      state,
      nonce,
      prompt: 'select_account',
    });
  }

  async identify(code: string, nonce: string): Promise<GoogleIdentity> {
    try {
      if (!this.client) throw new Error('disabled');

      const { tokens } = await this.client.getToken(code);
      if (!tokens.id_token) throw new Error('missing id_token');

      const ticket = await this.client.verifyIdToken({
        idToken: tokens.id_token,
        audience: this.clientId,
      });
      const payload = ticket.getPayload();

      if (!payload?.sub || !payload?.email || !payload?.email_verified)
        throw new Error('incomplete');
      if (!nonce || payload.nonce !== nonce) throw new Error('nonce mismatch');

      return { subject: payload.sub, email: payload.email };
    } catch {
      throw new UnauthorizedException('Google sign in failed');
    }
  }
}
