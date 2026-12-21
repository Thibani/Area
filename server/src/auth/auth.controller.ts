import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Param,
  Query,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { Request, Response } from 'express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';
import { ConfirmQueryDto } from './dto/confirm-query.dto';
import { LoginResponseDto } from './dto/login-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { GoogleOIDCService } from './googleAuth/google-oidc.service';
import { ConfigService } from '@nestjs/config';

/** Deep link of the Android app (intent filter in mobile/android/app/src/main/AndroidManifest.xml) */
export const MOBILE_CALLBACK = 'eu.epitech.area://auth/callback';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly google: GoogleOIDCService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('register')
  @ApiCreatedResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid input' })
  @ApiConflictResponse({ description: 'Email already used' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Get('confirm')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Email confirmed' })
  @ApiBadRequestResponse({ description: 'Invalid or expired token' })
  confirm(@Query() query: ConfirmQueryDto) {
    return this.authService.confirm(query.token);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid input' })
  @ApiUnauthorizedResponse({
    description: 'Wrong credentials or email not confirmed',
  })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  // google

  @Public()
  @Get('google')
  googleLogin(
    @Query('client') client: string,
    @Query('link') link: string | undefined,
    @Res() res: Response,
  ) {
    const state = randomBytes(16).toString('hex');
    const nonce = randomBytes(16).toString('hex');
    const url = this.google.authUrl(state, nonce);
    if (!url)
      throw new ServiceUnavailableException('Google sign-in is not configured');

    if (link) {
      // Burn the one-time key from POST /auth/google/link and tie the request to
      // this login's state, which the callback checks against the cookie
      const userId = this.authService.takeGoogleLink(link);
      if (!userId) throw new UnauthorizedException('Invalid or expired link');
      this.authService.startGoogleLink(userId, state);
    }

    // Both are checked in the callback: state against the URL, nonce against the ID token
    const cookie = {
      httpOnly: true,
      sameSite: 'lax' as const,
      maxAge: 10 * 60 * 1000,
    };
    res.cookie('google_state', state, cookie);
    res.cookie('google_nonce', nonce, cookie);
    // Where to send the user back: the app's deep link or the web page. Only
    // these two fixed targets exist, so the callback cannot redirect elsewhere
    res.cookie('google_client', client === 'mobile' ? 'mobile' : 'web', cookie);
    res.redirect(url);
  }

  @Public()
  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const cookies = req.headers.cookie;
    const savedState = cookies?.match(/google_state=(\w+)/)?.[1];
    const nonce = cookies?.match(/google_nonce=(\w+)/)?.[1];
    const back =
      cookies?.match(/google_client=(\w+)/)?.[1] === 'mobile'
        ? MOBILE_CALLBACK
        : `${this.config.get('WEB_URL')}/auth/callback`;
    res.clearCookie('google_state');
    res.clearCookie('google_nonce');
    res.clearCookie('google_client');

    if (!code || !state || state !== savedState || !nonce) {
      return res.redirect(`${back}#error=google_failed`);
    }

    const linkingUser = this.authService.takeGoogleLink(state);
    if (linkingUser) {
      try {
        await this.authService.linkGoogle(linkingUser, code, nonce);
        return res.redirect(`${back}#linked=google`);
      } catch (e) {
        const error =
          e instanceof ConflictException ? 'already_linked' : 'google_failed';
        return res.redirect(`${back}#error=${error}`);
      }
    }

    try {
      const { accessToken } = await this.authService.loginWithGoogle(
        code,
        nonce,
      );
      res.redirect(`${back}#token=${accessToken}`);
    } catch (e) {
      const error =
        e instanceof ConflictException ? 'email_taken' : 'google_failed';
      res.redirect(`${back}#error=${error}`);
    }
  }

  //

  @Post('google/link')
  @ApiBearerAuth()
  @ApiCreatedResponse({
    description:
      'One-time key, valid 10 minutes: open GET /auth/google?link=<key> to link a Google account to the signed-in user',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  googleLink(@Req() req: { user: { sub: string } }) {
    return { link: this.authService.startGoogleLink(req.user.sub) };
  }

  @Get('identities')
  @ApiBearerAuth()
  @ApiOkResponse({
    description:
      'Providers linked to the signed-in user: [{ provider, createdAt }]',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  identities(@Req() req: { user: { sub: string } }) {
    return this.authService.identities(req.user.sub);
  }

  @Delete('identities/:provider')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: 'Unlinked' })
  @ApiNotFoundResponse({ description: 'This provider is not linked' })
  @ApiConflictResponse({
    description: 'Refused: it is the last way to sign in to this account',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  async unlink(
    @Req() req: { user: { sub: string } },
    @Param('provider') provider: string,
  ) {
    await this.authService.unlinkIdentity(req.user.sub, provider);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOkResponse({ type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  me(@Req() req: { user: { sub: string } }) {
    return this.authService.me(req.user.sub);
  }
}
