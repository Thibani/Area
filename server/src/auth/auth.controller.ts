import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { Request, Response } from 'express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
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
  googleLogin(@Res() res: Response) {
    const state = randomBytes(16).toString('hex');
    const url = this.google.authUrl(state);
    if (!url)
      throw new ServiceUnavailableException('Google sign-in is not configured');

    res.cookie('google_state', state, {
      httpOnly: true,
      maxAge: 10 * 60 * 1000,
    });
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
    const webUrl = `${this.config.get('WEB_URL')}/auth/callback`;
    const savedState = req.headers.cookie?.match(/google_state=(\w+)/)?.[1];
    res.clearCookie('google_state');

    if (!code || !state || state !== savedState) {
      return res.redirect(`${webUrl}#error=google_failed`);
    }

    try {
      const { accessToken } = await this.authService.loginWithGoogle(code);
      res.redirect(`${webUrl}#token=${accessToken}`);
    } catch (e) {
      const error =
        e instanceof ConflictException ? 'email_taken' : 'google_failed';
      res.redirect(`${webUrl}#error=${error}`);
    }
  }

  //

  @Get('me')
  @ApiBearerAuth()
  @ApiOkResponse({ type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  me(@Req() req: { user: { sub: string } }) {
    return this.authService.me(req.user.sub);
  }
}
