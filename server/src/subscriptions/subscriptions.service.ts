import { createHmac } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Not, IsNull, Repository } from 'typeorm';
import { RegistryService } from '../registry/registry.service';
import type { OAuthConfig, ServiceDef } from '../registry/registry.types';
import { SubscriptionResponseDto } from './dto/subscription-response.dto';
import { Subscription } from './entities/subscription.entity';
import { OAuthError, requestTokens, type TokenSet } from './oauth-client';
import { TokenCryptoService } from './token-crypto.service';
import type { TokenSource } from './token-source';

/** The `state` sent to the provider: who started the connection, for which service. */
interface ConnectState {
  sub: string;
  svc: string;
}

const STATE_AUDIENCE = 'oauth-connect';
/** A token this close to its expiry is refreshed before being used. */
const REFRESH_MARGIN_MS = 60_000;

/** The user has no usable connection to a service a node needs. */
export class NotConnectedError extends Error {}

/**
 * Users' connected accounts on OAuth2 services (#18): connection, delegated
 * tokens (stored encrypted, SEC-CRYPTO #20), refresh and revocation.
 * The token lifecycle is described in subscriptions/README.md.
 */
@Injectable()
export class SubscriptionsService implements TokenSource {
  private readonly logger = new Logger(SubscriptionsService.name);
  /** Signs the OAuth `state`. */
  private readonly jwt: JwtService;

  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptions: Repository<Subscription>,
    private readonly registry: RegistryService,
    private readonly cipher: TokenCryptoService,
    private readonly config: ConfigService,
  ) {
    // A key derived from JWT_SECRET, not JWT_SECRET itself: a `state` (which
    // travels through the provider's URLs) must never be accepted as a login token
    this.jwt = new JwtService({
      secret: createHmac('sha256', config.getOrThrow<string>('JWT_SECRET'))
        .update('oauth-connect-state')
        .digest('hex'),
    });
  }

  /**
   * The provider URL to send the user to. Its `state` is signed and expires in
   * 10 minutes: the callback only accepts what this server started, for this user
   * (no CSRF, no linking someone else's account).
   */
  async connectUrl(userId: string, serviceId: string): Promise<string> {
    const { oauth, client } = this.provider(serviceId);
    const state = await this.jwt.signAsync(
      { sub: userId, svc: serviceId } satisfies ConnectState,
      { audience: STATE_AUDIENCE, expiresIn: '10m' },
    );
    const url = new URL(oauth.authorizeUrl);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: client.id,
      redirect_uri: this.redirectUri(serviceId),
      scope: oauth.scopes.join(' '),
      state,
    }).toString();
    return url.toString();
  }

  /**
   * The provider sent the user back with a code: exchange it for tokens and store
   * them. Connecting a service again replaces its tokens.
   */
  async completeConnection(
    serviceId: string,
    code: string,
    state: string,
  ): Promise<void> {
    const { oauth, client } = this.provider(serviceId);
    let payload: ConnectState;
    try {
      payload = await this.jwt.verifyAsync<ConnectState>(state, {
        audience: STATE_AUDIENCE,
      });
    } catch {
      throw new BadRequestException('Invalid or expired connection request');
    }
    if (payload.svc !== serviceId)
      throw new BadRequestException('Invalid or expired connection request');

    let tokens: TokenSet;
    try {
      tokens = await requestTokens(oauth.tokenUrl, {
        grant_type: 'authorization_code',
        code,
        redirect_uri: this.redirectUri(serviceId),
        client_id: client.id,
        client_secret: client.secret,
      });
    } catch (error) {
      throw new BadRequestException(
        `The provider refused the connection: ${(error as Error).message}`,
      );
    }

    const existing = await this.subscriptions.findOneBy({
      userId: payload.sub,
      service: serviceId,
    });
    await this.subscriptions.save({
      ...existing,
      userId: payload.sub,
      service: serviceId,
      ...this.encrypt(tokens),
      status: 'active',
    });
  }

  /** The user's connected accounts, never with their tokens. */
  async list(userId: string): Promise<SubscriptionResponseDto[]> {
    const rows = await this.subscriptions.find({
      where: { userId },
      order: { service: 'ASC' },
    });
    return rows.map((s) => ({
      service: s.service,
      status: s.status,
      scope: s.scope,
      connectedAt: s.createdAt,
    }));
  }

  /**
   * Disconnects a service: revokes the token at the provider when it offers it,
   * then deletes it here. A failed revocation does not keep the token: it is
   * deleted anyway, and the user can still revoke it from the provider's settings.
   */
  async remove(userId: string, serviceId: string): Promise<void> {
    const subscription = await this.withTokens(userId, serviceId);
    if (!subscription) throw new NotFoundException('Service not connected');
    const service = this.registry.service(serviceId);
    const client = service && this.client(service);
    if (service?.oauth?.revoke && client)
      await service.oauth
        .revoke(this.cipher.decrypt(subscription.accessToken), client)
        .catch((e: Error) =>
          this.logger.warn(`Revocation at ${serviceId} failed: ${e.message}`),
        );
    await this.subscriptions.delete(subscription.id);
  }

  /**
   * A valid access token for a node, refreshed first if it expires within a
   * minute. Throws NotConnectedError when the user must connect (again).
   */
  async accessToken(userId: string, serviceId: string): Promise<string> {
    const subscription = await this.withTokens(userId, serviceId);
    const name = this.registry.service(serviceId)?.name ?? serviceId;
    if (!subscription)
      throw new NotConnectedError(`Connect your ${name} account first`);
    if (subscription.status === 'expired')
      throw new NotConnectedError(
        `Your ${name} connection expired: connect the service again`,
      );
    const expiresSoon =
      subscription.tokenExpiresAt &&
      subscription.tokenExpiresAt.getTime() - Date.now() < REFRESH_MARGIN_MS;
    if (expiresSoon) return this.refresh(subscription);
    return this.cipher.decrypt(subscription.accessToken);
  }

  tokenFor(userId: string, serviceId: string): Promise<string | undefined> {
    return this.registry.service(serviceId)?.auth === 'oauth2'
      ? this.accessToken(userId, serviceId)
      : Promise.resolve(undefined);
  }

  /**
   * Refreshes the active tokens that expire within `withinMs` (refresh job), so
   * hooks find a valid token with no client open. Returns how many were refreshed.
   */
  async refreshExpiring(withinMs = 5 * 60_000): Promise<number> {
    const due = await this.subscriptions
      .createQueryBuilder('s')
      .addSelect(['s.accessToken', 's.refreshToken'])
      .where({
        status: 'active',
        refreshToken: Not(IsNull()),
        tokenExpiresAt: LessThan(new Date(Date.now() + withinMs)),
      })
      .getMany();
    let refreshed = 0;
    for (const subscription of due)
      await this.refresh(subscription).then(
        () => refreshed++,
        (e: Error) => this.logger.warn(e.message),
      );
    return refreshed;
  }

  /**
   * Gets new tokens with the refresh token. If the provider refuses, the
   * subscription becomes "expired": the user must connect the service again.
   */
  private async refresh(subscription: Subscription): Promise<string> {
    const name =
      this.registry.service(subscription.service)?.name ?? subscription.service;
    const expire = async (reason: string) => {
      await this.subscriptions.update(subscription.id, { status: 'expired' });
      return new NotConnectedError(
        `Your ${name} connection expired (${reason}): connect the service again`,
      );
    };
    if (!subscription.refreshToken) throw await expire('no refresh token');

    const { oauth, client } = this.provider(subscription.service);
    let tokens: TokenSet;
    try {
      tokens = await requestTokens(oauth.tokenUrl, {
        grant_type: 'refresh_token',
        refresh_token: this.cipher.decrypt(subscription.refreshToken),
        client_id: client.id,
        client_secret: client.secret,
      });
    } catch (error) {
      // Provider down: keep the tokens, the next attempt may succeed
      if (!(error instanceof OAuthError) || error.transient) throw error;
      throw await expire(error.message);
    }
    // Providers may not send a new refresh token: the current one stays valid then
    const encrypted = this.encrypt(tokens);
    await this.subscriptions.update(subscription.id, {
      ...encrypted,
      refreshToken: encrypted.refreshToken ?? subscription.refreshToken,
      status: 'active',
    });
    return tokens.accessToken;
  }

  private encrypt(tokens: TokenSet) {
    return {
      accessToken: this.cipher.encrypt(tokens.accessToken),
      refreshToken: tokens.refreshToken
        ? this.cipher.encrypt(tokens.refreshToken)
        : null,
      tokenExpiresAt: tokens.expiresAt ?? null,
      scope: tokens.scope ?? null,
    };
  }

  /** The row with its tokens, which are never loaded by default (select: false). */
  private withTokens(userId: string, service: string) {
    return this.subscriptions
      .createQueryBuilder('s')
      .addSelect(['s.accessToken', 's.refreshToken'])
      .where({ userId, service })
      .getOne();
  }

  private provider(serviceId: string): {
    oauth: OAuthConfig;
    client: { id: string; secret: string };
  } {
    const service = this.registry.service(serviceId);
    if (!service?.oauth)
      throw new NotFoundException(`No account to connect for "${serviceId}"`);
    const client = this.client(service);
    if (!client)
      throw new ServiceUnavailableException(
        `${service.name} is not configured on this server`,
      );
    return { oauth: service.oauth, client };
  }

  /** `<ID>_CLIENT_ID` / `<ID>_CLIENT_SECRET` from the environment, e.g. GITHUB_CLIENT_ID. */
  private client(service: ServiceDef) {
    const prefix = service.id.toUpperCase();
    const id = this.config.get<string>(`${prefix}_CLIENT_ID`);
    const secret = this.config.get<string>(`${prefix}_CLIENT_SECRET`);
    return id && secret ? { id, secret } : undefined;
  }

  /** Must match the callback URL registered at the provider. */
  private redirectUri(serviceId: string): string {
    const base =
      this.config.get<string>('SERVER_URL') ?? 'http://localhost:8080';
    return `${base.replace(/\/$/, '')}/services/${serviceId}/callback`;
  }
}
