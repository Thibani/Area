import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { User } from './user.entity';

/**
 * An external account (OIDC provider) linked to a user, used to sign in.
 * `subject` is the stable id the provider gives to that person.
 */
@Entity('user_identities')
// One external account can only be linked to a single user
@Unique('UQ_user_identities_provider_subject', ['provider', 'subject'])
export class UserIdentity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // e.g. "google", "github"
  @Column({ type: 'varchar', length: 50 })
  provider: string;

  @Column({ type: 'varchar', length: 255 })
  subject: string;

  // PostgreSQL does not index foreign keys by itself: needed to list a user's identities fast
  @Index('IDX_user_identities_user_id')
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  // Deleting a user deletes their identities (enforced by the database)
  @ManyToOne(() => User, (user) => user.identities, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
