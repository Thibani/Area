import type { Output, Params } from '../registry/registry.types';
import { randomUUID } from 'node:crypto';
import type { RunStatus } from '../runs/entities/run.entity';
import type { RunStepStatus } from '../runs/entities/run-step.entity';
import type { WorkflowDefinition } from '../workflows/workflow.types';
import type { IRunStore } from './interface-runstore';

export interface MemoryRun {
  id: string;
  workflowId: string;
  definition: WorkflowDefinition;
  status: RunStatus;
  error: string | null;
}

export interface MemoryStep {
  id: string;
  runId: string;
  nodeId: string;
  position: number;
  input: Params | null;
  output: Output | null;
  status: RunStepStatus;
  error: string | null;
}

export class InMemoryRunStore implements IRunStore {
  readonly runs: MemoryRun[] = [];
  readonly steps: MemoryStep[] = [];

  createRun(workflowId: string, definition: WorkflowDefinition) {
    const id = randomUUID();
    this.runs.push({
      id,
      workflowId,
      definition: structuredClone(definition),
      status: 'running',
      error: null,
    });
    return Promise.resolve(id);
  }

  startStep(
    runId: string,
    nodeId: string,
    position: number,
    input: Params | null,
  ) {
    const id = randomUUID();
    this.steps.push({
      id,
      runId,
      nodeId,
      position,
      input,
      output: null,
      status: 'running',
      error: null,
    });
    return Promise.resolve(id);
  }

  succeedStep(stepId: string, output: Output) {
    Object.assign(this.step(stepId), { status: 'succeeded', output });
    return Promise.resolve();
  }

  failStep(stepId: string, error: string) {
    Object.assign(this.step(stepId), { status: 'failed', error });
    return Promise.resolve();
  }

  succeedRun(runId: string) {
    this.run(runId).status = 'succeeded';
    return Promise.resolve();
  }

  failRun(runId: string, error: string) {
    Object.assign(this.run(runId), { status: 'failed', error });
    return Promise.resolve();
  }

  stepsOf(runId: string): MemoryStep[] {
    return this.steps
      .filter((s) => s.runId === runId)
      .sort((a, b) => a.position - b.position);
  }

  private run(id: string): MemoryRun {
    const run = this.runs.find((r) => r.id === id);
    if (!run) throw new Error(`Unknown run ${id}`);
    return run;
  }

  private step(id: string): MemoryStep {
    const step = this.steps.find((s) => s.id === id);
    if (!step) throw new Error(`Unknown step ${id}`);
    return step;
  }
}
