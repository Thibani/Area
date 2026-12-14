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
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export type SubscriptionStatus = 'active' | 'expired';

/**
 * A user's connected account on an `oauth2` service of the registry: the
 * delegated tokens the engine uses to run that service's nodes on their behalf.
 * One account per service and user.
 */
@Entity('subscriptions')
@Unique('UQ_subscriptions_user_service', ['userId', 'service'])
@Check('CHK_subscriptions_status', `"status" IN ('active', 'expired')`)
export class Subscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // PostgreSQL does not index foreign keys by itself; the unique constraint
  // above starts with user_id, so it already serves "a user's subscriptions"
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  // Deleting a user deletes their subscriptions (enforced by the database)
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  // Service id from the registry (GET /about.json), e.g. "discord"
  @Column({ type: 'varchar', length: 64 })
  service: string;

  // Stored encrypted by the server, never in clear (SEC-CRYPTO).
  // Never loaded by default, so they cannot leak into an API response.
  @Column({ name: 'access_token', type: 'text', select: false })
  accessToken: string;

  @Column({
    name: 'refresh_token',
    type: 'text',
    nullable: true,
    select: false,
  })
  refreshToken: string | null;

  // Null when the provider gives no expiry
  @Index('IDX_subscriptions_token_expires_at')
  @Column({ name: 'token_expires_at', type: 'timestamptz', nullable: true })
  tokenExpiresAt: Date | null;

  // Scopes granted by the user, as returned by the provider (space-separated)
  @Column({ type: 'text', nullable: true })
  scope: string | null;

  // "expired": the refresh failed; the user must reconnect, their workflows
  // using this service are paused and they are notified
  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: SubscriptionStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
