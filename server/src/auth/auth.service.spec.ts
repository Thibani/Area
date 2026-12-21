import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { GoogleOIDCService } from './googleAuth/google-oidc.service';

describe('AuthService', () => {
  let service: AuthService;
  let jwt: JwtService;

  const users = {
    create: jest.fn(),
    verifyCredentials: jest.fn(),
    findById: jest.fn(),
    confirmEmail: jest.fn(),
    remove: jest.fn(),
    findByIdentity: jest.fn(),
    createWithIdentity: jest.fn(),
  };

  const mail = { sendConfirmation: jest.fn() };

  const google = { identify: jest.fn() };

  const config = {
    get: (key: string) =>
      ({ JWT_EMAIL_SECRET: 'email-secret', WEB_URL: 'http://web' })[key],
  };

  const user = { id: '1', email: 'test@example.com', emailConfirmedAt: null };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'secret' })],
      providers: [
        AuthService,
        { provide: UsersService, useValue: users },
        { provide: MailService, useValue: mail },
        { provide: ConfigService, useValue: config },
        { provide: GoogleOIDCService, useValue: google },
      ],
    }).compile();

    service = module.get(AuthService);
    jwt = module.get(JwtService);
  });

  it('register creates the user and sends the confirmation email', async () => {
    users.create.mockResolvedValue(user);

    const result = await service.register({
      email: 'test@example.com',
      password: 'password123',
    });

    expect(result).toEqual({ id: '1', email: 'test@example.com' });
    expect(users.create).toHaveBeenCalledWith(
      'test@example.com',
      'password123',
    );
    expect(mail.sendConfirmation).toHaveBeenCalledWith(
      'test@example.com',
      expect.stringContaining('http://web/confirm-email?token='),
    );
  });

  it('register removes the new account when the confirmation mail fails', async () => {
    users.create.mockResolvedValue(user);
    mail.sendConfirmation.mockRejectedValue(new Error('SMTP down'));

    await expect(
      service.register({ email: 'test@example.com', password: 'password123' }),
    ).rejects.toThrow('SMTP down');
    expect(users.remove).toHaveBeenCalledWith('1');
  });

  it('confirm confirms the user of a valid token', async () => {
    const token = await jwt.signAsync({ sub: '1' }, { secret: 'email-secret' });

    await service.confirm(token);

    expect(users.confirmEmail).toHaveBeenCalledWith('1');
  });

  it('confirm refuses an invalid token', async () => {
    await expect(service.confirm('wrong-token')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('login refuses a wrong password', async () => {
    users.verifyCredentials.mockResolvedValue(null);

    await expect(
      service.login({ email: 'test@example.com', password: 'wrong' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('login refuses an unconfirmed account', async () => {
    users.verifyCredentials.mockResolvedValue(user);

    await expect(
      service.login({ email: 'test@example.com', password: 'password123' }),
    ).rejects.toThrow('Email not confirmed');
  });

  it('login returns a token for a confirmed account', async () => {
    users.verifyCredentials.mockResolvedValue({
      ...user,
      emailConfirmedAt: new Date(),
    });

    const result = await service.login({
      email: 'test@example.com',
      password: 'password123',
    });

    expect(result.accessToken).toBeDefined();
  });

  describe('loginWithGoogle', () => {
    beforeEach(() => {
      google.identify.mockResolvedValue({
        subject: 'google-42',
        email: 'test@example.com',
      });
    });

    it('logs in the user already linked to this Google account', async () => {
      users.findByIdentity.mockResolvedValue(user);

      const result = await service.loginWithGoogle('code');

      expect(result.accessToken).toBeDefined();
      expect(users.findByIdentity).toHaveBeenCalledWith('google', 'google-42');
      expect(users.createWithIdentity).not.toHaveBeenCalled();
    });

    it('creates a confirmed account on the first visit', async () => {
      users.findByIdentity.mockResolvedValue(null);
      users.createWithIdentity.mockResolvedValue(user);

      const result = await service.loginWithGoogle('code');

      expect(result.accessToken).toBeDefined();
      expect(users.createWithIdentity).toHaveBeenCalledWith(
        'test@example.com',
        'google',
        'google-42',
      );
      expect(users.confirmEmail).toHaveBeenCalledWith('1');
    });

    it('does not take over an account that has the same email', async () => {
      users.findByIdentity.mockResolvedValue(null);
      users.createWithIdentity.mockRejectedValue(new ConflictException());

      await expect(service.loginWithGoogle('code')).rejects.toThrow(
        ConflictException,
      );
    });

    it('fails when Google does not confirm who the user is', async () => {
      google.identify.mockRejectedValue(new UnauthorizedException());

      await expect(service.loginWithGoogle('code')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(users.findByIdentity).not.toHaveBeenCalled();
    });
  });
});
