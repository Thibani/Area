import { ConflictException } from '@nestjs/common';
import { QueryFailedError, Repository } from 'typeorm';
import { UserIdentity } from './entities/user-identity.entity';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

// Unit tests, without database. The behaviour against a real PostgreSQL is
// covered by test/users.e2e-spec.ts.
describe('UsersService', () => {
  describe('normalizeEmail', () => {
    it('trims and lowercases', () => {
      expect(UsersService.normalizeEmail('  Pierre@Epitech.EU ')).toBe(
        'pierre@epitech.eu',
      );
    });
  });

  describe('database errors', () => {
    // The email check passed, but another sign-up won the race and the
    // database refused the insert with a unique violation
    function serviceWhoseSaveFails(fields: {
      code: string;
      constraint?: string;
    }) {
      const driverError = Object.assign(new Error('database error'), fields);
      const users = {
        existsBy: jest.fn().mockResolvedValue(false),
        create: jest.fn((user: Partial<User>) => user),
        save: jest
          .fn()
          .mockRejectedValue(
            new QueryFailedError('INSERT ...', [], driverError),
          ),
      } as unknown as Repository<User>;
      return new UsersService(
        users,
        {} as Repository<UserIdentity>,
        {} as never,
      );
    }

    it('turns the email unique violation into a 409 Conflict', async () => {
      const service = serviceWhoseSaveFails({
        code: '23505',
        constraint: 'UQ_users_email',
      });
      await expect(
        service.create('pierre@epitech.eu', 'pw'),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('lets any other database error through unchanged', async () => {
      const service = serviceWhoseSaveFails({ code: '57P01' });
      await expect(
        service.create('pierre@epitech.eu', 'pw'),
      ).rejects.toBeInstanceOf(QueryFailedError);
    });
  });
});
