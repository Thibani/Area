import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CreateWorkflowDto } from './dto/create-workflow.dto';
import { UpdateWorkflowDto } from './dto/update-workflow.dto';
import { WorkflowsService } from './workflows.service';

type AuthRequest = { user: { sub: string } };

@ApiTags('workflows')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
@Controller('workflows')
export class WorkflowsController {
  constructor(private readonly workflows: WorkflowsService) {}

  @Post()
  @ApiBadRequestResponse({
    description: 'Invalid workflow, one message per problem',
  })
  create(@Req() req: AuthRequest, @Body() dto: CreateWorkflowDto) {
    return this.workflows.create(req.user.sub, dto);
  }

  @Get()
  list(@Req() req: AuthRequest) {
    return this.workflows.list(req.user.sub);
  }

  @Get(':id')
  @ApiNotFoundResponse()
  get(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflows.get(req.user.sub, id);
  }

  /** Edit, enable or disable (`{ "enabled": false }`). */
  @Patch(':id')
  @ApiBadRequestResponse({
    description: 'Invalid workflow, one message per problem',
  })
  @ApiNotFoundResponse()
  update(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkflowDto,
  ) {
    return this.workflows.update(req.user.sub, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  remove(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.workflows.remove(req.user.sub, id);
  }
}
