import type { Output, Params } from '../registry/registry.types';
import type { WorkflowDefinition } from '../workflows/workflow.types';

export interface IRunStore {
  createRun(
    workflowId: string,
    definition: WorkflowDefinition,
  ): Promise<string>;

  startStep(
    runId: string,
    nodeId: string,
    position: number,
    input: Params | null,
  ): Promise<string>;

  succeedStep(stepId: string, output: Output): Promise<void>;

  failStep(stepId: string, error: string): Promise<void>;

  succeedRun(runId: string): Promise<void>;

  failRun(runId: string, error: string): Promise<void>;
}
