import { createHash } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EngineService } from '../engine/engine.service';
import { RegistryService } from '../registry/registry.service';
import type { Output } from '../registry/registry.types';
import { RunStep } from '../runs/entities/run-step.entity';
import { TOKEN_SOURCE, type TokenSource } from '../subscriptions/token-source';
import { Run } from '../runs/entities/run.entity';
import { Workflow } from '../workflows/entities/workflow.entity';
import type { TriggerNode } from '../workflows/workflow.types';
import { HookEvent } from './entities/hook-event.entity';

/** Timers fire on round minutes: checking twice a minute keeps them at most 30 s late. */
const POLL_MS = 30_000;

/**
 * Polls the trigger of every enabled workflow (#24). Each new occurrence is recorded in
 * hook_events and starts a run, in one transaction: an occurrence never starts two runs,
 * even after a restart.
 */
@Injectable()
export class HooksScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(HooksScheduler.name);
  private timer?: NodeJS.Timeout;
  private polling = false;
  /** Last check per workflow, in memory: after a restart the scheduler starts from the last edit */
  private readonly lastCheck = new Map<string, Date>();

  constructor(
    private readonly registry: RegistryService,
    private readonly dataSource: DataSource,
    private readonly engine: EngineService,
    @Inject(TOKEN_SOURCE) private readonly tokens: TokenSource,
  ) {}

  onApplicationBootstrap() {
    // Tests call poll() themselves
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.poll(), POLL_MS);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async poll(): Promise<void> {
    // A slow poll (many workflows, slow provider) must not overlap the next one
    if (this.polling) return;
    this.polling = true;
    try {
      // shortcut: loads every enabled workflow each poll, page through them past a few thousand
      const workflows = await this.dataSource
        .getRepository(Workflow)
        .findBy({ enabled: true });
      const seen = new Set(workflows.map((w) => w.id));
      for (const id of this.lastCheck.keys())
        if (!seen.has(id)) this.lastCheck.delete(id);
      for (const workflow of workflows)
        // One broken workflow (provider down, bad token) must not stop the others
        await this.check(workflow).catch((e: Error) =>
          this.logger.error(`Workflow ${workflow.id}: ${e.message}`),
        );
    } finally {
      this.polling = false;
    }
  }

  private async check(workflow: Workflow): Promise<void> {
    const { trigger } = workflow.definition as { trigger: TriggerNode };
    const action = this.registry.action(trigger.service, trigger.action);
    // Pushed triggers arrive through the webhook endpoint instead
    if (!action?.execute) return;

    const checkedAt = new Date();
    // Never before the last edit: ticks while disabled, or of the old trigger, are not replayed
    const last = this.lastCheck.get(workflow.id);
    const since = last && last > workflow.updatedAt ? last : workflow.updatedAt;
    const occurrences = await action.execute(trigger.params, {
      userId: workflow.userId,
      // The user's token for this service (#18), refreshed if needed
      accessToken: await this.tokens.tokenFor(workflow.userId, trigger.service),
      since,
    });
    for (const output of occurrences) {
      const runId = await this.record(workflow, trigger.id, output);
      // After the commit, so a slow reaction never holds the transaction open
      if (runId) await this.engine.continueRun(runId, workflow, output);
    }
    this.lastCheck.set(workflow.id, checkedAt);
  }

  /**
   * Records the occurrence and creates its run, unless the occurrence was already seen.
   * Returns the id of the new run, or undefined for an occurrence already seen.
   * Also used by the webhook endpoint, with the provider's id as `externalEventId`.
   */
  record(
    workflow: Workflow,
    triggerId: string,
    output: Output,
    externalEventId = hash(output),
  ): Promise<string | undefined> {
    return this.dataSource.transaction(async (em) => {
      const inserted = await em
        .createQueryBuilder()
        .insert()
        .into(HookEvent)
        .values({ workflowId: workflow.id, externalEventId })
        .orIgnore()
        .returning('id')
        .execute();
      const hookEvent = (inserted.raw as { id: string }[])[0];
      if (!hookEvent) return undefined;

      // Stays "running" until the engine (#19) walks its steps, after the commit
      const run = await em.save(
        em.create(Run, {
          workflowId: workflow.id,
          hookEventId: hookEvent.id,
          definition: workflow.definition,
        }),
      );
      await em.save(
        em.create(RunStep, {
          runId: run.id,
          nodeId: triggerId,
          position: 0,
          status: 'succeeded',
          output,
          attempts: 1,
          finishedAt: new Date(),
        }),
      );
      return run.id;
    });
  }
}

// Polled triggers have no provider id: the output identifies the occurrence (for the timer, the tick)
const hash = (output: Output) =>
  createHash('sha256').update(JSON.stringify(output)).digest('hex');
