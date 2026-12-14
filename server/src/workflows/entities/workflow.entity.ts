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

/**
 * The node chain of a workflow: trigger, reactions, optional condition with
 * its two branches, per-node params and `{{ ... }}` mappings. Its exact shape
 * and its save-time validation belong to the workflow model (#16).
 */
export type WorkflowDefinition = Record<string, unknown>;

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
