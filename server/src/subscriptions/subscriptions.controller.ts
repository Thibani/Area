import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiFoundResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/decorators/public.decorator';
import {
  ConnectResponseDto,
  SubscriptionResponseDto,
} from './dto/subscription-response.dto';
import { SubscriptionsService } from './subscriptions.service';

type AuthRequest = { user: { sub: string } };

@ApiTags('subscriptions')
@Controller()
export class SubscriptionsController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Starts connecting a service: returns the provider page to send the browser
   * to. (A redirect could not carry the bearer token, hence a URL.)
   */
  @Get('services/:id/connect')
  @ApiBearerAuth()
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiNotFoundResponse({ description: 'The service has no account to connect' })
  @ApiServiceUnavailableResponse({
    description: 'The service has no OAuth client configured on this server',
  })
  async connect(
    @Req() req: AuthRequest,
    @Param('id') id: string,
  ): Promise<ConnectResponseDto> {
    return { url: await this.subscriptions.connectUrl(req.user.sub, id) };
  }

  /**
   * Where the provider sends the user back. Stores the tokens, then redirects
   * the browser to the web client: `<WEB_URL>/services?connected=<id>`, or
   * `?error=<message>` when the connection failed.
   */
  @Public()
  @Get('services/:id/callback')
  @ApiFoundResponse({ description: 'Redirect to the web client' })
  async callback(
    @Param('id') id: string,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    const back = new URL(
      '/services',
      this.config.get<string>('WEB_URL') ?? 'http://localhost:8081',
    );
    try {
      // The user refused at the provider, or the provider failed
      if (error || !code || !state)
        throw new Error(error ?? 'The connection was not completed');
      await this.subscriptions.completeConnection(id, code, state);
      back.searchParams.set('connected', id);
    } catch (e) {
      back.searchParams.set('error', (e as Error).message);
    }
    res.redirect(302, back.toString());
  }

  /** The services the user connected, without their tokens. */
  @Get('subscriptions')
  @ApiBearerAuth()
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  list(@Req() req: AuthRequest): Promise<SubscriptionResponseDto[]> {
    return this.subscriptions.list(req.user.sub);
  }

  /** Disconnects a service: revokes the token at the provider, then deletes it. */
  @Delete('subscriptions/:service')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Service not connected' })
  remove(@Req() req: AuthRequest, @Param('service') service: string) {
    return this.subscriptions.remove(req.user.sub, service);
  }
}
