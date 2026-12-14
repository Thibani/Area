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
import { RunStep } from '../../runs/entities/run-step.entity';
import { User } from '../../users/entities/user.entity';

export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'expired';

/**
 * A human validation requested by a review node (AI-REVIEW, #66): the run is
 * suspended on that step until someone approves, rejects, or the delay runs out.
 */
@Entity('reviews')
// One review per review-node step; also serves the FK and the cascade
@Unique('UQ_reviews_run_step_id', ['runStepId'])
// The expiry loop looks for pending reviews past their deadline
@Index('IDX_reviews_pending_expires_at', ['expiresAt'], {
  where: `"status" = 'pending'`,
})
@Check(
  'CHK_reviews_status',
  `"status" IN ('pending', 'approved', 'rejected', 'expired')`,
)
export class Review {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'run_step_id', type: 'uuid' })
  runStepId: string;

  // Deleting the step (run, workflow, user) deletes its review
  @ManyToOne(() => RunStep, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'run_step_id' })
  runStep: RunStep;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: ReviewStatus;

  // The value produced before the review node, shown to the reviewer
  @Column({ name: 'proposed_value', type: 'jsonb' })
  proposedValue: unknown;

  // The value following nodes receive: the proposed one, or the one the
  // reviewer edited before approving; null until approved
  @Column({ name: 'final_value', type: 'jsonb', nullable: true })
  finalValue: unknown;

  // Who answered; kept as null if that user is deleted. Indexed: deleting a
  // user looks up the reviews they answered
  @Index('IDX_reviews_decided_by')
  @Column({ name: 'decided_by', type: 'uuid', nullable: true })
  decidedBy: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'decided_by' })
  decider: User | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  // Deadline: past it, an unanswered review becomes "expired" and the run
  // reaches the configured terminal state
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
