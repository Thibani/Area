import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Output, Params } from '../registry/registry.types';
import { RunStep } from '../runs/entities/run-step.entity';
import { Run } from '../runs/entities/run.entity';
import type { WorkflowDefinition } from '../workflows/workflow.types';
import type { IRunStore } from './interface-runstore';

@Injectable()
export class TypeOrmRunStore implements IRunStore {
  constructor(
    @InjectRepository(Run) private readonly runs: Repository<Run>,
    @InjectRepository(RunStep) private readonly steps: Repository<RunStep>,
  ) {}

  async createRun(workflowId: string, definition: WorkflowDefinition) {
    const run = await this.runs.save(
      this.runs.create({ workflowId, definition }),
    );
    return run.id;
  }

  async startStep(
    runId: string,
    nodeId: string,
    position: number,
    input: Params | null,
  ) {
    const step = await this.steps.save(
      this.steps.create({ runId, nodeId, position, input, attempts: 1 }),
    );
    return step.id;
  }

  async succeedStep(stepId: string, output: Output) {
    await this.steps.update(stepId, {
      status: 'succeeded',
      output,
      finishedAt: new Date(),
    });
  }

  async failStep(stepId: string, error: string) {
    await this.steps.update(stepId, {
      status: 'failed',
      error,
      finishedAt: new Date(),
    });
  }

  async succeedRun(runId: string) {
    await this.runs.update(runId, {
      status: 'succeeded',
      finishedAt: new Date(),
    });
  }

  async failRun(runId: string, error: string) {
    await this.runs.update(runId, {
      status: 'failed',
      error,
      finishedAt: new Date(),
    });
  }
}
