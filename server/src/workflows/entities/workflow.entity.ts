import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import type { WorkflowDefinition } from '../workflow.types';

// Re-exported for the entities that copy a definition (runs)
export type { WorkflowDefinition };

/**
 * A user's automation. The whole node chain is one JSONB document, validated
 * by the server before it is saved (ADR-0003).
 */
@Entity('workflows')
@Check(
  'CHK_workflows_definition_object',
  `jsonb_typeof("definition") = 'object'`,
)
export class Workflow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Needed to list a user's workflows and for the cascade (PostgreSQL does
  // not index foreign keys by itself)
  @Index('IDX_workflows_user_id')
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  // Deleting a user deletes their workflows (enforced by the database)
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  // A disabled workflow is kept but its trigger is no longer watched
  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'jsonb' })
  definition: WorkflowDefinition;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
