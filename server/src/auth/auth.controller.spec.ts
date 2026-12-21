import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Request, Response } from 'express';
import { GoogleOIDCService } from './googleAuth/google-oidc.service';
import { AuthController, MOBILE_CALLBACK } from './auth.controller';
import { AuthService } from './auth.service';

// Records what the controller does with the response
function fakeResponse() {
  const cookies: Record<string, string> = {};
  const res = {
    redirectedTo: '',
    cookies,
    cookie: (name: string, value: string) => (cookies[name] = value),
    clearCookie: () => undefined,
    redirect: (url: string) => (res.redirectedTo = url),
  };
  return res;
}

const request = (cookie: string) => ({ headers: { cookie } }) as Request;

describe('AuthController', () => {
  let controller: AuthController;
  const auth = {
    loginWithGoogle: jest.fn(),
    linkGoogle: jest.fn(),
    startGoogleLink: jest.fn(),
    takeGoogleLink: jest.fn(),
  };

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: auth },
        {
          provide: GoogleOIDCService,
          useValue: { authUrl: () => 'https://g' },
        },
        { provide: ConfigService, useValue: { get: () => 'http://web' } },
      ],
    }).compile();

    controller = module.get(AuthController);
    jest.resetAllMocks();
    auth.loginWithGoogle.mockResolvedValue({ accessToken: 'jwt' });
    auth.takeGoogleLink.mockReturnValue(null);
  });

  describe('Google sign-in: where the user is sent back', () => {
    it.each([
      ['mobile', 'mobile'],
      [undefined, 'web'],
      ['https://evil.example', 'web'],
    ])('?client=%p remembers %p', (client, expected) => {
      const res = fakeResponse();
      controller.googleLogin(
        client as string,
        undefined,
        res as unknown as Response,
      );
      expect(res.cookies.google_client).toBe(expected);
      expect(res.redirectedTo).toBe('https://g');
    });

    it.each([
      ['mobile', `${MOBILE_CALLBACK}#token=jwt`],
      ['web', 'http://web/auth/callback#token=jwt'],
    ])('a login started from %p ends at %p', async (client, target) => {
      const res = fakeResponse();
      await controller.googleCallback(
        'code',
        'state1',
        request(
          `google_state=state1; google_nonce=n1; google_client=${client}`,
        ),
        res as unknown as Response,
      );
      expect(auth.loginWithGoogle).toHaveBeenCalledWith('code', 'n1');
      expect(res.redirectedTo).toBe(target);
    });

    it('sends an error, not a token, when the state does not match', async () => {
      const res = fakeResponse();
      await controller.googleCallback(
        'code',
        'forged',
        request('google_state=state1; google_nonce=n1; google_client=mobile'),
        res as unknown as Response,
      );
      expect(res.redirectedTo).toBe(`${MOBILE_CALLBACK}#error=google_failed`);
    });
  });

  describe('Linking Google to the signed-in user', () => {
    const callback = (res: ReturnType<typeof fakeResponse>) =>
      controller.googleCallback(
        'code',
        'state1',
        request('google_state=state1; google_nonce=n1; google_client=web'),
        res as unknown as Response,
      );

    it('hands out a one-time key for the signed-in user', () => {
      auth.startGoogleLink.mockReturnValue('key1');
      expect(controller.googleLink({ user: { sub: 'u1' } })).toEqual({
        link: 'key1',
      });
      expect(auth.startGoogleLink).toHaveBeenCalledWith('u1');
    });

    it('burns the key and ties the request to the login state', () => {
      auth.takeGoogleLink.mockReturnValue('u1');
      const res = fakeResponse();
      controller.googleLogin('web', 'key1', res as unknown as Response);
      expect(auth.takeGoogleLink).toHaveBeenCalledWith('key1');
      expect(auth.startGoogleLink).toHaveBeenCalledWith(
        'u1',
        res.cookies.google_state,
      );
    });

    it('refuses an unknown or used key before going to Google', () => {
      const res = fakeResponse();
      expect(() =>
        controller.googleLogin('web', 'stolen', res as unknown as Response),
      ).toThrow(UnauthorizedException);
      expect(res.redirectedTo).toBe('');
    });

    it('links instead of logging in when the state belongs to a link request', async () => {
      auth.takeGoogleLink.mockReturnValue('u1');
      const res = fakeResponse();
      await callback(res);
      expect(auth.linkGoogle).toHaveBeenCalledWith('u1', 'code', 'n1');
      expect(auth.loginWithGoogle).not.toHaveBeenCalled();
      expect(res.redirectedTo).toBe('http://web/auth/callback#linked=google');
    });

    it('reports a Google account already linked to someone else', async () => {
      auth.takeGoogleLink.mockReturnValue('u1');
      auth.linkGoogle.mockRejectedValue(new ConflictException());
      const res = fakeResponse();
      await callback(res);
      expect(res.redirectedTo).toBe(
        'http://web/auth/callback#error=already_linked',
      );
    });
  });
});
