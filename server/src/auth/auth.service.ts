import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleOIDCService } from './googleAuth/google-oidc.service';

/** How long a Google link request stays usable */
const LINK_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class AuthService {
  // Pending "link Google to this user" requests, by one-time key (see startGoogleLink).
  // shortcut: in memory, so lost on restart and not shared between instances; move to the DB if the server ever runs several instances
  private readonly googleLinks = new Map<
    string,
    { userId: string; expires: number }
  >();

  constructor(
    private readonly users: UsersService,
    private readonly mail: MailService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly google: GoogleOIDCService,
  ) {}

  async register(dto: RegisterDto) {
    // UsersService hashes the password and throws 409 if the email is taken
    const user = await this.users.create(dto.email, dto.password);

    try {
      // The confirmation token uses its own secret, so it can't be used to log in
      const token = await this.jwt.signAsync(
        { sub: user.id },
        { secret: this.config.get('JWT_EMAIL_SECRET'), expiresIn: '24h' },
      );

      const link = `${this.config.get('WEB_URL')}/confirm-email?token=${token}`;
      await this.mail.sendConfirmation(user.email, link);
    } catch (e) {
      // Without its confirmation mail the account could never be confirmed, and every new
      // sign-up with this email would get a 409: remove it so the user can simply retry
      await this.users.remove(user.id);
      throw e;
    }

    return { id: user.id, email: user.email };
  }

  async confirm(token: string) {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token, {
        secret: this.config.get('JWT_EMAIL_SECRET'),
      });
      await this.users.confirmEmail(payload.sub);
    } catch {
      throw new BadRequestException('Invalid or expired token');
    }
  }

  async login(dto: LoginDto) {
    const user = await this.users.verifyCredentials(dto.email, dto.password);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.emailConfirmedAt) {
      throw new UnauthorizedException('Email not confirmed');
    }

    const accessToken = await this.jwt.signAsync({ sub: user.id });

    return { accessToken };
  }

  async loginWithGoogle(code: string, nonce: string) {
    const { subject, email } = await this.google.identify(code, nonce);

    let user = await this.users.findByIdentity('google', subject);
    if (!user) {
      user = await this.users.createWithIdentity(email, 'google', subject);
      await this.users.confirmEmail(user.id);
    }

    return { accessToken: await this.jwt.signAsync({ sub: user.id }) };
  }

  /**
   * Remembers that `userId` wants to link a Google account, under a random
   * one-time key (or `key`). The Google redirect cannot carry the bearer
   * token, so the browser carries this key instead.
   */
  startGoogleLink(userId: string, key = randomBytes(16).toString('hex')) {
    const now = Date.now();
    for (const [k, v] of this.googleLinks)
      if (v.expires < now) this.googleLinks.delete(k);
    this.googleLinks.set(key, { userId, expires: now + LINK_TTL_MS });
    return key;
  }

  /** The user behind a link key, once: the key is burnt even if it expired */
  takeGoogleLink(key: string): string | null {
    const link = this.googleLinks.get(key);
    this.googleLinks.delete(key);
    return link && link.expires > Date.now() ? link.userId : null;
  }

  /**
   * Links the Google account that just signed in to an existing user.
   *
   * @throws ConflictException if that Google account belongs to another user
   */
  async linkGoogle(userId: string, code: string, nonce: string) {
    const { subject } = await this.google.identify(code, nonce);
    await this.users.linkIdentity(userId, 'google', subject);
  }

  /** The providers linked to a user, for the settings page (not the provider's account id) */
  async identities(userId: string) {
    const list = await this.users.listIdentities(userId);
    return list.map(({ provider, createdAt }) => ({ provider, createdAt }));
  }

  /** @throws ConflictException if it is the user's last way to sign in */
  unlinkIdentity(userId: string, provider: string) {
    return this.users.unlinkIdentity(userId, provider);
  }

  async me(userId: string) {
    const user = await this.users.findById(userId);

    if (!user) {
      throw new UnauthorizedException();
    }

    return { id: user.id, email: user.email };
  }
}
