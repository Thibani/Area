import { RegistryService } from '../registry/registry.service';
import type { ActionDef } from '../registry/registry.types';
import { timerService } from './timer';

const registry = new RegistryService([timerService]);
// Both are polled triggers, so `execute` is defined
const every = registry.action('timer', 'every_minutes') as Required<ActionDef>;
const at = registry.action('timer', 'at_datetime') as Required<ActionDef>;
const ctx = (since?: string) => ({
  userId: 'u',
  since: since ? new Date(since) : undefined,
});

describe('Timer service', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const now = (iso: string) => jest.setSystemTime(new Date(iso));

  describe('every_minutes', () => {
    it('fires once when a tick passed since the last check', async () => {
      now('2026-12-15T11:00:30Z');
      await expect(
        every.execute({ minutes: 15 }, ctx('2026-12-15T10:59:30Z')),
      ).resolves.toEqual([
        { fired_at: '2026-12-15T11:00:00.000Z', iso_date: '2026-12-15' },
      ]);
    });

    it('does not fire between two ticks, nor on the first check', async () => {
      now('2026-12-15T11:05:00Z');
      await expect(
        every.execute({ minutes: 15 }, ctx('2026-12-15T11:01:00Z')),
      ).resolves.toEqual([]);
      await expect(every.execute({ minutes: 15 }, ctx())).resolves.toEqual([]);
    });

    it('only returns the latest tick after a downtime', async () => {
      now('2026-12-15T15:10:00Z');
      await expect(
        every.execute({ minutes: 60 }, ctx('2026-12-15T10:00:00Z')),
      ).resolves.toEqual([
        { fired_at: '2026-12-15T15:00:00.000Z', iso_date: '2026-12-15' },
      ]);
    });

    it('requires a whole number of minutes, at least 1', () => {
      expect(registry.validateParams(every, { minutes: 5 })).toEqual([]);
      for (const minutes of [0, 1.5, -3])
        expect(registry.validateParams(every, { minutes })).toEqual([
          '"minutes" must be a whole number of at least 1',
        ]);
    });
  });

  describe('at_datetime', () => {
    const params = { datetime: '2026-12-15T12:00:00+01:00' }; // 11:00 UTC

    it('fires once, on the first check after the time', async () => {
      now('2026-12-15T11:00:20Z');
      await expect(
        at.execute(params, ctx('2026-12-15T10:59:50Z')),
      ).resolves.toEqual([
        { fired_at: '2026-12-15T11:00:00.000Z', iso_date: '2026-12-15' },
      ]);
      now('2026-12-15T11:00:50Z');
      await expect(
        at.execute(params, ctx('2026-12-15T11:00:20Z')),
      ).resolves.toEqual([]);
    });

    it('does not fire before the time, nor on the first check', async () => {
      now('2026-12-15T10:59:00Z');
      await expect(
        at.execute(params, ctx('2026-12-15T10:58:00Z')),
      ).resolves.toEqual([]);
      now('2026-12-15T11:00:20Z');
      await expect(at.execute(params, ctx())).resolves.toEqual([]);
    });

    it('requires a date and time with a timezone', () => {
      expect(registry.validateParams(at, params)).toEqual([]);
      expect(
        registry.validateParams(at, { datetime: '2026-12-15T12:00:00Z' }),
      ).toEqual([]);
      for (const datetime of [
        '2026-12-15T12:00',
        'tomorrow',
        '2026-13-45T99:00:00Z',
      ])
        expect(registry.validateParams(at, { datetime })).toHaveLength(1);
    });
  });
});
