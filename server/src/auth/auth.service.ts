import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleOIDCService } from './googleAuth/google-oidc.service';

@Injectable()
export class AuthService {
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

  async loginWithGoogle(code: string) {
    const { subject, email } = await this.google.identify(code);

    let user = await this.users.findByIdentity('google', subject);
    if (!user) {
      user = await this.users.createWithIdentity(email, 'google', subject);
      await this.users.confirmEmail(user.id);
    }

    return { accessToken: await this.jwt.signAsync({ sub: user.id }) };
  }

  async me(userId: string) {
    const user = await this.users.findById(userId);

    if (!user) {
      throw new UnauthorizedException();
    }

    return { id: user.id, email: user.email };
  }
}
