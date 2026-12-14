import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { HookEvent } from '../../hooks/entities/hook-event.entity';
import { Workflow } from '../../workflows/entities/workflow.entity';
import type { WorkflowDefinition } from '../../workflows/entities/workflow.entity';

export type RunStatus =
  'running' | 'suspended' | 'succeeded' | 'failed' | 'rejected';

/**
 * One execution of a workflow, started by an occurrence of its trigger.
 * The history the clients show ("what did the product do last night?").
 */
@Entity('runs')
@Index('IDX_runs_workflow_created_at', ['workflowId', 'createdAt'])
// One occurrence starts at most one run
@Unique('UQ_runs_hook_event_id', ['hookEventId'])
@Check(
  'CHK_runs_status',
  `"status" IN ('running', 'suspended', 'succeeded', 'failed', 'rejected')`,
)
@Check('CHK_runs_definition_object', `jsonb_typeof("definition") = 'object'`)
export class Run {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Indexed with created_at (see above): a workflow's history, newest first,
  // and the cascade
  @Column({ name: 'workflow_id', type: 'uuid' })
  workflowId: string;

  // Deleting a workflow (or its user) deletes its runs
  @ManyToOne(() => Workflow, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_id' })
  workflow: Workflow;

  // The occurrence that started this run (unique, see above). Set to null if
  // the event is purged, so the run stays in the history.
  @Column({ name: 'hook_event_id', type: 'uuid', nullable: true })
  hookEventId: string | null;

  @ManyToOne(() => HookEvent, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'hook_event_id' })
  hookEvent: HookEvent | null;

  // running → succeeded | failed (#19); "suspended": stopped on a review
  // node until a human answers, "rejected": the review was refused (AI-REVIEW)
  @Index('IDX_runs_status')
  @Column({ type: 'varchar', length: 16, default: 'running' })
  status: RunStatus;

  // Copy of the workflow definition this run executes: editing the workflow
  // later never changes what a past run did (ADR-0003)
  @Column({ type: 'jsonb' })
  definition: WorkflowDefinition;

  // Why the run failed, shown to the user; null otherwise
  @Column({ type: 'text', nullable: true })
  error: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'finished_at', type: 'timestamptz', nullable: true })
  finishedAt: Date | null;
}
