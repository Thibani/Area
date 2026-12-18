import {
  BadRequestException,
  Controller,
  HttpCode,
  Logger,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnauthorizedException,
  type RawBodyRequest,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiNotFoundResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { Public } from '../auth/decorators/public.decorator';
import { EngineService } from '../engine/engine.service';
import { RegistryService } from '../registry/registry.service';
import { Workflow } from '../workflows/entities/workflow.entity';
import type { TriggerNode } from '../workflows/workflow.types';
import { HooksScheduler } from './hooks.scheduler';

@ApiTags('hooks')
@Controller('hooks')
export class HooksController {
  private readonly logger = new Logger(HooksController.name);

  constructor(
    private readonly registry: RegistryService,
    private readonly dataSource: DataSource,
    private readonly scheduler: HooksScheduler,
    private readonly engine: EngineService,
  ) {}

  /** Where services push events (#24). Authenticated by the service's signature, not by a user token. */
  @Public()
  @Post(':workflowId')
  @HttpCode(202)
  @ApiAcceptedResponse({ description: 'Received; new occurrences start a run' })
  @ApiUnauthorizedResponse({ description: 'Missing or wrong signature' })
  @ApiNotFoundResponse({ description: 'No enabled workflow waits for this' })
  async receive(
    @Param('workflowId', ParseUUIDPipe) id: string,
    @Req() req: RawBodyRequest<Request>,
  ): Promise<void> {
    const workflow = await this.dataSource
      .getRepository(Workflow)
      .findOneBy({ id, enabled: true });
    const trigger = (workflow?.definition as { trigger?: TriggerNode })
      ?.trigger;
    const action =
      trigger && this.registry.action(trigger.service, trigger.action);
    // Same answer for unknown, disabled and polled workflows: callers can't probe which exist
    if (!workflow || !trigger || !action?.receive)
      throw new NotFoundException();
    if (!req.rawBody) throw new BadRequestException('Expected a JSON body');

    const occurrences = action.receive(trigger.params, {
      headers: req.headers,
      rawBody: req.rawBody,
      body: req.body,
    });
    if (!occurrences) throw new UnauthorizedException('Invalid signature');

    for (const { id: eventId, output } of occurrences) {
      const runId = await this.scheduler.record(
        workflow,
        trigger.id,
        output,
        eventId,
      );
      // Not awaited: providers expect a quick answer (GitHub gives up after 10 s), the run is stored
      if (runId)
        this.engine
          .continueRun(runId, workflow, output)
          .catch((e: Error) => this.logger.error(`Run ${runId}: ${e.message}`));
    }
  }
}
