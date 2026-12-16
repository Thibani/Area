import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RegistryService } from '../registry/registry.service';
import { CreateWorkflowDto } from './dto/create-workflow.dto';
import { UpdateWorkflowDto } from './dto/update-workflow.dto';
import { Workflow } from './entities/workflow.entity';
import { validateWorkflow } from './workflow.validator';

@Injectable()
export class WorkflowsService {
  constructor(
    @InjectRepository(Workflow)
    private readonly workflows: Repository<Workflow>,
    private readonly registry: RegistryService,
  ) {}

  create(userId: string, dto: CreateWorkflowDto): Promise<Workflow> {
    this.check(dto.definition);
    return this.workflows.save(this.workflows.create({ ...dto, userId }));
  }

  list(userId: string): Promise<Workflow[]> {
    return this.workflows.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  /** Someone else's workflow answers 404 like a missing one: ids are not confirmed to other users. */
  async get(userId: string, id: string): Promise<Workflow> {
    const workflow = await this.workflows.findOneBy({ id, userId });
    if (!workflow) throw new NotFoundException('Workflow not found');
    return workflow;
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateWorkflowDto,
  ): Promise<Workflow> {
    const workflow = await this.get(userId, id);
    if (dto.definition !== undefined) this.check(dto.definition);
    return this.workflows.save(Object.assign(workflow, dto));
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.workflows.remove(await this.get(userId, id));
  }

  // The client's JSON is untrusted: the database only checks that it is an object
  private check(definition: unknown) {
    const errors = validateWorkflow(definition, this.registry);
    if (errors.length) throw new BadRequestException(errors);
  }
}
