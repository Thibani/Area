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
import { Run } from './run.entity';

export type RunStepStatus =
  'running' | 'retrying' | 'succeeded' | 'failed' | 'suspended';

/**
 * The execution of one node of a run: what it received, what it published,
 * and its attempts (#19, ENG-RETRY). Nodes of the branch not taken have no row.
 */
@Entity('run_steps')
// A node runs at most once per run (retries are attempts of the same row)
@Unique('UQ_run_steps_run_node', ['runId', 'nodeId'])
// Execution order inside the run; also serves "the steps of a run" and the cascade
@Unique('UQ_run_steps_run_position', ['runId', 'position'])
@Check(
  'CHK_run_steps_status',
  `"status" IN ('running', 'retrying', 'succeeded', 'failed', 'suspended')`,
)
@Check('CHK_run_steps_attempts', `"attempts" >= 0`)
@Check(
  'CHK_run_steps_input_object',
  `"input" IS NULL OR jsonb_typeof("input") = 'object'`,
)
@Check(
  'CHK_run_steps_output_object',
  `"output" IS NULL OR jsonb_typeof("output") = 'object'`,
)
export class RunStep {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'run_id', type: 'uuid' })
  runId: string;

  // Deleting a run (or its workflow, or its user) deletes its steps
  @ManyToOne(() => Run, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'run_id' })
  run: Run;

  // Id of the node inside the run's copy of the definition (ADR-0003)
  @Column({ name: 'node_id', type: 'varchar', length: 64 })
  nodeId: string;

  // 0 for the trigger, then 1, 2... in execution order
  @Column({ type: 'integer' })
  position: number;

  // "retrying": failed, another attempt is planned at next_attempt_at;
  // "suspended": a review node waiting for a human answer
  @Column({ type: 'varchar', length: 16, default: 'running' })
  status: RunStepStatus;

  // Params actually used, after {{ ... }} substitution; null for the trigger
  @Column({ type: 'jsonb', nullable: true })
  input: Record<string, unknown> | null;

  // Values the node published, readable by later nodes through key paths;
  // for the trigger, the occurrence's data
  @Column({ type: 'jsonb', nullable: true })
  output: Record<string, unknown> | null;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  // Executions done so far (bounded by the retry policy, ENG-RETRY)
  @Column({ type: 'integer', default: 0 })
  attempts: number;

  // When the next attempt is due; stored so retries survive a restart
  // without a broker. Indexed: the retry loop looks for due steps.
  @Index('IDX_run_steps_next_attempt_at')
  @Column({ name: 'next_attempt_at', type: 'timestamptz', nullable: true })
  nextAttemptAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'finished_at', type: 'timestamptz', nullable: true })
  finishedAt: Date | null;
}
