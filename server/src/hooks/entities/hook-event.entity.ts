import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Workflow } from '../../workflows/entities/workflow.entity';

/**
 * An occurrence of a trigger already seen by the hooks (polling or webhook).
 * Inserting the same occurrence twice for a workflow fails on the unique
 * constraint: that is how the hooks know it was already handled, even after
 * a server restart (#24).
 */
@Entity('hook_events')
@Unique('UQ_hook_events_workflow_external_event', [
  'workflowId',
  'externalEventId',
])
export class HookEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // No separate index: the unique constraint starts with workflow_id, so it
  // already serves the cascade and "the events of a workflow"
  @Column({ name: 'workflow_id', type: 'uuid' })
  workflowId: string;

  // Deleting a workflow (or its user) deletes its events
  @ManyToOne(() => Workflow, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_id' })
  workflow: Workflow;

  // Stable id of the occurrence: the provider's id (GitHub issue id, message
  // id...) or, when there is none, a hash of what identifies the occurrence
  @Column({ name: 'external_event_id', type: 'varchar', length: 255 })
  externalEventId: string;

  // When the hooks first saw it
  @CreateDateColumn({ name: 'received_at', type: 'timestamptz' })
  receivedAt: Date;
}
