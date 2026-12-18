import { Controller, Get, Req } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../auth/decorators/public.decorator';
import { RegistryService } from './registry.service';
import type { ActionDef, ReactionDef } from './registry.types';

/** Bump when a field is renamed or removed (adding fields keeps the version), see docs/about-json.md */
export const ABOUT_SCHEMA_VERSION = 1;

const node = ({
  id,
  name,
  description,
  params,
  publishes,
}: ActionDef | ReactionDef) => ({
  id,
  name,
  description,
  params,
  publishes,
});

@ApiTags('discovery')
@Controller()
export class AboutController {
  constructor(private readonly registry: RegistryService) {}

  @Public()
  @Get('about.json')
  @ApiOkResponse({
    description:
      'Services, actions and reactions offered by the server (schema: docs/about-json.md)',
  })
  about(@Req() req: Request) {
    return {
      version: ABOUT_SCHEMA_VERSION,
      client: { host: req.ip },
      server: {
        current_time: Math.floor(Date.now() / 1000),
        services: this.registry.list().map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          auth: s.auth,
          // webhook: the service pushes events to POST /hooks/<workflow id> instead of being polled
          actions: s.actions.map((a) => ({ ...node(a), webhook: !!a.receive })),
          reactions: s.reactions.map(node),
        })),
      },
    };
  }
}
