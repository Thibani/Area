import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { hash, verify } from '@node-rs/argon2';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { UserIdentity } from './entities/user-identity.entity';
import { User } from './entities/user.entity';

// Unique constraint names, as declared on the entities
const UQ_EMAIL = 'UQ_users_email';
const UQ_IDENTITY = 'UQ_user_identities_provider_subject';

/** PostgreSQL error code for a unique constraint violation */
const PG_UNIQUE_VIOLATION = '23505';

/**
 * Users and their linked external identities. The rest of the server goes
 * through this service and never touches the users tables directly.
 *
 * The password hash never leaves this service: every user it returns is
 * loaded without it (the column is `select: false`).
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserIdentity)
    private readonly identities: Repository<UserIdentity>,
    private readonly dataSource: DataSource,
  ) {}

  /** Emails are stored lowercase and trimmed, so lookups ignore case */
  static normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /**
   * Creates a local account. The password is hashed with Argon2id
   * (memory-hard, salted) and is never stored as is.
   *
   * @throws ConflictException if the email is already used
   */
  async create(email: string, password: string): Promise<User> {
    const normalized = UsersService.normalizeEmail(email);
    if (await this.users.existsBy({ email: normalized })) {
      throw new ConflictException('Email already in use');
    }
    const user = this.users.create({
      email: normalized,
      passwordHash: await hash(password),
    });
    // The unique constraint stays the real guard if two sign-ups race
    const saved = await this.saveOrConflict(() => this.users.save(user));
    return this.getById(saved.id);
  }

  /**
   * Creates an account for someone signing in through an external provider
   * for the first time: the user and their identity are created together,
   * or not at all.
   *
   * @throws ConflictException if the email or the identity is already used
   */
  async createWithIdentity(
    email: string,
    provider: string,
    subject: string,
  ): Promise<User> {
    const normalized = UsersService.normalizeEmail(email);
    const id = await this.saveOrConflict(() =>
      this.dataSource.transaction(async (manager) => {
        const user = await manager.save(
          manager.create(User, { email: normalized, passwordHash: null }),
        );
        await manager.save(
          manager.create(UserIdentity, { provider, subject, userId: user.id }),
        );
        return user.id;
      }),
    );
    return this.getById(id);
  }

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOneBy({
      email: UsersService.normalizeEmail(email),
    });
  }

  /**
   * Checks an email and password pair, for local sign-in.
   * Returns the user (without hash) when they match, null otherwise, so the
   * caller cannot tell an unknown email from a wrong password.
   */
  async verifyCredentials(
    email: string,
    password: string,
  ): Promise<User | null> {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', {
        email: UsersService.normalizeEmail(email),
      })
      .getOne();
    if (!user?.passwordHash || !(await verify(user.passwordHash, password))) {
      return null;
    }
    return this.getById(user.id);
  }

  /** The user linked to an external account, for OIDC sign-in */
  async findByIdentity(
    provider: string,
    subject: string,
  ): Promise<User | null> {
    const identity = await this.identities.findOne({
      where: { provider, subject },
      relations: { user: true },
    });
    return identity?.user ?? null;
  }

  /** The external accounts linked to a user */
  listIdentities(userId: string): Promise<UserIdentity[]> {
    return this.identities.find({
      where: { userId },
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Links an external account to an existing user. Linking an account that is
   * already linked to this same user does nothing.
   *
   * @throws NotFoundException if the user does not exist
   * @throws ConflictException if the account is linked to another user
   */
  async linkIdentity(
    userId: string,
    provider: string,
    subject: string,
  ): Promise<UserIdentity> {
    const existing = await this.identities.findOneBy({ provider, subject });
    if (existing) {
      if (existing.userId !== userId) {
        throw new ConflictException(
          'This account is already linked to another user',
        );
      }
      return existing;
    }
    await this.getById(userId);
    return this.saveOrConflict(() =>
      this.identities.save(
        this.identities.create({ provider, subject, userId }),
      ),
    );
  }

  /**
   * Unlinks an external account from a user. Refused when it is their last
   * way to sign in (no password and no other identity), so nobody is locked
   * out of their account.
   *
   * @throws NotFoundException if this user has no such identity
   * @throws ConflictException if it is their last way to sign in
   */
  async unlinkIdentity(userId: string, provider: string): Promise<void> {
    const identity = await this.identities.findOneBy({ userId, provider });
    if (!identity) {
      throw new NotFoundException('Identity not found');
    }
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :userId', { userId })
      .getOne();
    const identityCount = await this.identities.countBy({ userId });
    if (!user?.passwordHash && identityCount <= 1) {
      throw new ConflictException(
        'Cannot unlink the last way to sign in to this account',
      );
    }
    await this.identities.delete({ id: identity.id });
  }

  /**
   * Marks the email as confirmed. Confirming twice keeps the first date.
   *
   * @throws NotFoundException if the user does not exist
   */
  async confirmEmail(userId: string): Promise<User> {
    const user = await this.getById(userId);
    if (!user.emailConfirmedAt) {
      await this.users.update(userId, { emailConfirmedAt: new Date() });
    }
    return this.getById(userId);
  }

  /**
   * Deletes a user. The database deletes their identities with them
   * (ON DELETE CASCADE).
   *
   * @throws NotFoundException if the user does not exist
   */
  async remove(userId: string): Promise<void> {
    const { affected } = await this.users.delete(userId);
    if (!affected) {
      throw new NotFoundException('User not found');
    }
  }

  /** Like findById, but throws when the user does not exist */
  private async getById(id: string): Promise<User> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  /** Turns a unique constraint violation into a 409 Conflict */
  private async saveOrConflict<T>(save: () => Promise<T>): Promise<T> {
    try {
      return await save();
    } catch (error) {
      const constraint = uniqueViolation(error);
      if (constraint === UQ_EMAIL) {
        throw new ConflictException('Email already in use');
      }
      if (constraint === UQ_IDENTITY) {
        throw new ConflictException(
          'This account is already linked to another user',
        );
      }
      throw error;
    }
  }
}

/** The violated unique constraint's name, if the error is one */
function uniqueViolation(error: unknown): string | undefined {
  if (!(error instanceof QueryFailedError)) {
    return undefined;
  }
  const driverError = error.driverError as {
    code?: string;
    constraint?: string;
  };
  return driverError.code === PG_UNIQUE_VIOLATION
    ? driverError.constraint
    : undefined;
}
