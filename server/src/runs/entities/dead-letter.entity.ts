import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { RunStep } from './run-step.entity';

/**
 * A step whose retries are exhausted (ENG-RETRY, #63): kept so it can be
 * inspected and replayed once the cause of the failure is removed.
 */
@Entity('dead_letters')
// At most one dead letter waiting per step; replayed ones stay as history
@Index('UQ_dead_letters_open_step', ['runStepId'], {
  unique: true,
  where: '"replayed_at" IS NULL',
})
export class DeadLetter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Indexed (FK, cascade, "the dead letters of a step")
  @Index('IDX_dead_letters_run_step_id')
  @Column({ name: 'run_step_id', type: 'uuid' })
  runStepId: string;

  // Deleting the step (run, workflow, user) deletes its dead letters
  @ManyToOne(() => RunStep, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'run_step_id' })
  runStep: RunStep;

  // Last error, as the evaluator will read it
  @Column({ type: 'text' })
  reason: string;

  // Attempts made before giving up
  @Column({ type: 'integer' })
  attempts: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  // When it was replayed; null while it waits
  @Column({ name: 'replayed_at', type: 'timestamptz', nullable: true })
  replayedAt: Date | null;
}
