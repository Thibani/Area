import { Inject, Injectable } from '@nestjs/common';
import { RegistryService } from '../registry/registry.service';
import { TOKEN_SOURCE, type TokenSource } from '../subscriptions/token-source';
import { Output, Params } from '../registry/registry.types';
import { ReactionStep, WorkflowDefinition } from '../workflows/workflow.types';
import { evaluate } from './condition';
import type { IRunStore } from './interface-runstore';
import { substitute } from './substitute';

export const RUN_STORE = Symbol('RUN_STORE');

export interface WorkflowToRun {
  id: string;
  userId: string;
  definition: WorkflowDefinition;
}

interface RunState {
  id: string;
  userId: string;
  outputs: Map<string, Output>;
  position: number;
}

// helper functions for the service

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

function fill(params: Params, outputs: Map<string, Output>): Params {
  return Object.fromEntries(
    Object.entries(params).map(([name, value]) => [
      name,
      typeof value === 'string' ? substitute(value, outputs) : value,
    ]),
  );
}

////

@Injectable()
export class EngineService {
  constructor(
    private readonly registry: RegistryService,
    @Inject(RUN_STORE) private readonly store: IRunStore,
    @Inject(TOKEN_SOURCE) private readonly tokens: TokenSource,
  ) {}

  private async runNode(
    run: RunState,
    nodeId: string,
    params: Params | null,
    work: (input: Params) => Promise<Output>,
  ): Promise<Output> {
    let input = params;
    let failure: Error | null = null;

    try {
      if (params) input = fill(params, run.outputs);
    } catch (error) {
      failure = error instanceof Error ? error : new Error(String(error));
    }

    const stepId = await this.store.startStep(
      run.id,
      nodeId,
      run.position++,
      input,
    );

    try {
      if (failure) throw failure;

      const output = await work(input ?? {});
      await this.store.succeedStep(stepId, output);

      run.outputs.set(nodeId, output);
      return output;
    } catch (error) {
      await this.store.failStep(stepId, message(error));
      throw error;
    }
  }

  async execute(workflow: WorkflowToRun, triggerOutput: Output) {
    const { definition } = workflow;
    const runId = await this.store.createRun(workflow.id, definition);

    const stepId = await this.store.startStep(
      runId,
      definition.trigger.id,
      0,
      null,
    );
    await this.store.succeedStep(stepId, triggerOutput);

    await this.continueRun(runId, workflow, triggerOutput);
    return runId;
  }

  async continueRun(
    runId: string,
    workflow: WorkflowToRun,
    triggerOutput: Output,
  ) {
    const { definition } = workflow;

    const run: RunState = {
      id: runId,
      userId: workflow.userId,
      outputs: new Map([[definition.trigger.id, triggerOutput]]),
      position: 1,
    };

    try {
      for (const step of definition.steps) {
        if (step.kind === 'reaction') {
          await this.runReaction(run, step);
          continue;
        }

        const { result } = await this.runNode(
          run,
          step.id,
          { left: step.left, right: step.right },
          (input) =>
            Promise.resolve({
              result: evaluate(
                String(input.left),
                step.op,
                String(input.right),
              ),
            }),
        );

        for (const reaction of result ? step.then : step.else)
          await this.runReaction(run, reaction);
      }

      await this.store.succeedRun(runId);
    } catch (e) {
      await this.store.failRun(runId, message(e));
    }
  }

  private runReaction(run: RunState, step: ReactionStep) {
    return this.runNode(run, step.id, step.params, async (input) => {
      const node = this.registry.reaction(step.service, step.reaction);

      if (!node) {
        throw new Error(`Unknown reaction "${step.service}.${step.reaction}"`);
      }
      // The user's token for this service (#18); a missing connection fails the step
      const accessToken = await this.tokens.tokenFor(run.userId, step.service);
      return node.execute(input, { userId: run.userId, accessToken });
    });
  }
}
