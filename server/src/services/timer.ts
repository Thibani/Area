import type {
  ActionDef,
  KeySpec,
  Output,
  ServiceDef,
} from '../registry/registry.types';

const MINUTE = 60_000;
// An explicit offset avoids "12:00" meaning UTC on the server but local time for the user
const ISO_WITH_ZONE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

const publishes: KeySpec[] = [
  {
    name: 'fired_at',
    type: 'string',
    description:
      'When the timer fired, ISO 8601 in UTC (2026-12-15T11:00:00.000Z)',
  },
  {
    name: 'iso_date',
    type: 'string',
    description: 'Day the timer fired, in UTC (2026-12-15)',
  },
];

const occurrence = (at: number): Output => {
  const iso = new Date(at).toISOString();
  return { fired_at: iso, iso_date: iso.slice(0, 10) };
};

const everyMinutes: ActionDef = {
  id: 'every_minutes',
  name: 'Every N minutes',
  description:
    'Fires every N minutes, on round times counted in UTC (every 60 minutes = on the hour)',
  params: [
    {
      name: 'minutes',
      type: 'number',
      description: 'Interval in minutes (whole number, at least 1)',
      required: true,
    },
  ],
  publishes,
  validate: ({ minutes }) =>
    Number.isInteger(minutes) && (minutes as number) >= 1
      ? []
      : ['"minutes" must be a whole number of at least 1'],
  execute: (params, { since }) => {
    if (!since) return Promise.resolve([]);
    const period = (params.minutes as number) * MINUTE;
    const latest = Math.floor(Date.now() / period) * period;
    // Only the latest tick: after a downtime the missed ones are not replayed
    return Promise.resolve(
      latest > since.getTime() ? [occurrence(latest)] : [],
    );
  },
};

const atDatetime: ActionDef = {
  id: 'at_datetime',
  name: 'At a date and time',
  description: 'Fires once, at the given date and time',
  params: [
    {
      name: 'datetime',
      type: 'string',
      description:
        'ISO 8601 date and time with its timezone, e.g. 2026-12-15T12:00:00+01:00',
      required: true,
    },
  ],
  publishes,
  validate: ({ datetime }) =>
    ISO_WITH_ZONE.test(String(datetime)) && !isNaN(Date.parse(String(datetime)))
      ? []
      : [
          '"datetime" must be an ISO 8601 date and time with a timezone, e.g. 2026-12-15T12:00:00+01:00',
        ],
  execute: (params, { since }) => {
    const at = Date.parse(params.datetime as string);
    return Promise.resolve(
      since && at > since.getTime() && at <= Date.now() ? [occurrence(at)] : [],
    );
  },
};

export const timerService: ServiceDef = {
  id: 'timer',
  name: 'Timer',
  description:
    'Fires at regular intervals or at a given time. No account needed.',
  auth: 'none',
  actions: [everyMinutes, atDatetime],
  reactions: [],
};
