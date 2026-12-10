import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { UserIdentity } from './user-identity.entity';

/**
 * An account of the product. It can sign in with a local password,
 * with one or more external identities (OIDC), or both.
 */
@Entity('users')
@Unique('UQ_users_email', ['email'])
export class User {
  // UUID rather than an incrementing number: ids cannot be guessed in URLs
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Stored lowercase by the service, so the unique constraint is case-insensitive in practice
  @Column({ type: 'varchar', length: 320 })
  email: string;

  // Never loaded by default (select: false), so it cannot leak into an API response.
  // Null for accounts created through an external identity only.
  @Column({
    name: 'password_hash',
    type: 'varchar',
    nullable: true,
    select: false,
  })
  passwordHash: string | null;

  // Null until the user confirms their email address
  @Column({ name: 'email_confirmed_at', type: 'timestamptz', nullable: true })
  emailConfirmedAt: Date | null;

  @OneToMany(() => UserIdentity, (identity) => identity.user)
  identities: UserIdentity[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
