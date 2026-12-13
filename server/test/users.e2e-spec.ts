import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { UsersService } from '../src/users/users.service';

// Runs against a real PostgreSQL (see setup-env.ts): the constraints, the
// cascade and the transactions are checked for real, not mocked.
describe('UsersService (e2e, PostgreSQL)', () => {
  let service: UsersService;
  let dataSource: DataSource;
  let close: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = await moduleRef.init();
    close = () => app.close();
    service = app.get(UsersService);
    dataSource = app.get(DataSource);

    // Safety net: these tests delete every user
    const { current_database: name } = (
      await dataSource.query<{ current_database: string }[]>(
        'SELECT current_database()',
      )
    )[0];
    if (!name.endsWith('_test')) {
      throw new Error(
        `Refusing to run: database "${name}" is not a test database (*_test)`,
      );
    }
  });

  beforeEach(async () => {
    // Identities go with their users (ON DELETE CASCADE)
    await dataSource.query('DELETE FROM users');
  });

  afterAll(async () => {
    await close?.();
  });

  /** Raw row, to check what is really stored */
  async function rawUser(email: string) {
    const rows = await dataSource.query<{ password_hash: string | null }[]>(
      'SELECT password_hash FROM users WHERE email = $1',
      [email],
    );
    return rows[0];
  }

  describe('create', () => {
    it('stores the email trimmed and lowercased', async () => {
      const user = await service.create('  Pierre@Epitech.EU ', 'S3cret-pass');
      expect(user.email).toBe('pierre@epitech.eu');
    });

    it('stores an Argon2id hash, never the password', async () => {
      await service.create('pierre@epitech.eu', 'S3cret-pass');
      const { password_hash } = await rawUser('pierre@epitech.eu');
      expect(password_hash).toMatch(/^\$argon2id\$/);
      expect(password_hash).not.toContain('S3cret-pass');
    });

    it('never returns the password hash', async () => {
      const user = await service.create('pierre@epitech.eu', 'S3cret-pass');
      expect(user.passwordHash).toBeUndefined();
      expect(JSON.stringify(user)).not.toContain('argon2');
    });

    it('refuses an email already used, whatever its case', async () => {
      await service.create('pierre@epitech.eu', 'S3cret-pass');
      await expect(
        service.create('PIERRE@epitech.eu', 'other'),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('lets the database refuse two simultaneous sign-ups with one email', async () => {
      const results = await Promise.allSettled([
        service.create('race@area.dev', 'a'),
        service.create('race@area.dev', 'b'),
      ]);
      const rejected = results.filter(
        (r): r is PromiseRejectedResult => r.status === 'rejected',
      );
      expect(rejected).toHaveLength(1);
      expect(rejected[0].reason).toBeInstanceOf(ConflictException);
    });
  });

  describe('createWithIdentity', () => {
    it('creates the user without password and links the identity', async () => {
      const user = await service.createWithIdentity(
        'Diana@Gmail.com',
        'google',
        'g-1',
      );
      expect(user.email).toBe('diana@gmail.com');
      expect((await rawUser('diana@gmail.com')).password_hash).toBeNull();
      expect((await service.findByIdentity('google', 'g-1'))?.id).toBe(user.id);
    });

    it('creates nothing when the identity is already linked (transaction)', async () => {
      await service.createWithIdentity('a@area.dev', 'google', 'g-1');
      await expect(
        service.createWithIdentity('b@area.dev', 'google', 'g-1'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(await service.findByEmail('b@area.dev')).toBeNull();
    });

    it('refuses an email that already has a local account', async () => {
      await service.create('pierre@epitech.eu', 'S3cret-pass');
      await expect(
        service.createWithIdentity('Pierre@Epitech.eu', 'google', 'g-1'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(await service.findByIdentity('google', 'g-1')).toBeNull();
    });
  });

  describe('find', () => {
    it('finds a user by id and by email, whatever its case', async () => {
      const user = await service.create('pierre@epitech.eu', 'S3cret-pass');
      expect((await service.findById(user.id))?.email).toBe(
        'pierre@epitech.eu',
      );
      expect((await service.findByEmail('PIERRE@Epitech.eu'))?.id).toBe(
        user.id,
      );
    });

    it('returns null for unknown users', async () => {
      expect(
        await service.findById('00000000-0000-4000-8000-000000000000'),
      ).toBeNull();
      expect(await service.findByEmail('ghost@area.dev')).toBeNull();
      expect(await service.findByIdentity('google', 'nobody')).toBeNull();
    });
  });

  describe('verifyCredentials', () => {
    beforeEach(async () => {
      await service.create('pierre@epitech.eu', 'S3cret-pass');
    });

    it('returns the user, without hash, for the right password', async () => {
      const user = await service.verifyCredentials(
        'Pierre@Epitech.eu',
        'S3cret-pass',
      );
      expect(user?.email).toBe('pierre@epitech.eu');
      expect(user?.passwordHash).toBeUndefined();
    });

    it('returns null for a wrong password or an unknown email', async () => {
      expect(
        await service.verifyCredentials('pierre@epitech.eu', 'wrong'),
      ).toBeNull();
      expect(
        await service.verifyCredentials('ghost@area.dev', 'S3cret-pass'),
      ).toBeNull();
    });

    it('returns null for an account without password', async () => {
      await service.createWithIdentity('diana@gmail.com', 'google', 'g-1');
      expect(await service.verifyCredentials('diana@gmail.com', '')).toBeNull();
    });
  });

  describe('identities', () => {
    it('links an identity, and linking it again changes nothing', async () => {
      const user = await service.create('pierre@epitech.eu', 'S3cret-pass');
      await service.linkIdentity(user.id, 'github', 'gh-1');
      await service.linkIdentity(user.id, 'github', 'gh-1');
      const identities = await service.listIdentities(user.id);
      expect(identities).toHaveLength(1);
      expect((await service.findByIdentity('github', 'gh-1'))?.id).toBe(
        user.id,
      );
    });

    it('refuses an identity linked to another user', async () => {
      await service.createWithIdentity('diana@gmail.com', 'github', 'gh-1');
      const user = await service.create('pierre@epitech.eu', 'S3cret-pass');
      await expect(
        service.linkIdentity(user.id, 'github', 'gh-1'),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('refuses to link an identity to an unknown user', async () => {
      await expect(
        service.linkIdentity(
          '00000000-0000-4000-8000-000000000000',
          'github',
          'gh-1',
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('unlinks an identity when the user has a password', async () => {
      const user = await service.create('pierre@epitech.eu', 'S3cret-pass');
      await service.linkIdentity(user.id, 'github', 'gh-1');
      await service.unlinkIdentity(user.id, 'github');
      expect(await service.listIdentities(user.id)).toHaveLength(0);
    });

    it('unlinks an identity when another one is left', async () => {
      const user = await service.createWithIdentity(
        'diana@gmail.com',
        'google',
        'g-1',
      );
      await service.linkIdentity(user.id, 'github', 'gh-1');
      await service.unlinkIdentity(user.id, 'google');
      expect(await service.listIdentities(user.id)).toHaveLength(1);
    });

    it('refuses to unlink the last way to sign in', async () => {
      const user = await service.createWithIdentity(
        'diana@gmail.com',
        'google',
        'g-1',
      );
      await expect(
        service.unlinkIdentity(user.id, 'google'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(await service.listIdentities(user.id)).toHaveLength(1);
    });

    it('fails to unlink an identity the user does not have', async () => {
      const user = await service.create('pierre@epitech.eu', 'S3cret-pass');
      await expect(
        service.unlinkIdentity(user.id, 'github'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('confirmEmail', () => {
    it('sets the confirmation date once', async () => {
      const user = await service.create('pierre@epitech.eu', 'S3cret-pass');
      expect(user.emailConfirmedAt).toBeNull();
      const first = await service.confirmEmail(user.id);
      const second = await service.confirmEmail(user.id);
      expect(first.emailConfirmedAt).toBeInstanceOf(Date);
      expect(second.emailConfirmedAt?.getTime()).toBe(
        first.emailConfirmedAt?.getTime(),
      );
    });

    it('fails for an unknown user', async () => {
      await expect(
        service.confirmEmail('00000000-0000-4000-8000-000000000000'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('deletes the user and, through the cascade, their identities', async () => {
      const user = await service.createWithIdentity(
        'diana@gmail.com',
        'google',
        'g-1',
      );
      await service.remove(user.id);
      expect(await service.findById(user.id)).toBeNull();
      const [{ count }] = await dataSource.query<{ count: string }[]>(
        'SELECT count(*) FROM user_identities WHERE user_id = $1',
        [user.id],
      );
      expect(Number(count)).toBe(0);
    });

    it('fails for an unknown user', async () => {
      await expect(
        service.remove('00000000-0000-4000-8000-000000000000'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
