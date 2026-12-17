import { RegistryService } from '../registry/registry.service';
import type { ServiceDef } from '../registry/registry.types';
import { validateWorkflow } from './workflow.validator';

const timer: ServiceDef = {
  id: 'timer',
  name: 'Timer',
  description: '',
  auth: 'none',
  actions: [
    {
      id: 'every_minutes',
      name: 'Every N minutes',
      description: '',
      params: [
        { name: 'minutes', type: 'number', description: '', required: true },
      ],
      publishes: [{ name: 'time', type: 'string', description: '' }],
      execute: () => Promise.resolve([]),
    },
  ],
  reactions: [],
};

const chat: ServiceDef = {
  id: 'chat',
  name: 'Chat',
  description: '',
  auth: 'oauth2',
  actions: [],
  reactions: [
    {
      id: 'send',
      name: 'Send',
      description: '',
      params: [
        { name: 'text', type: 'string', description: '', required: true },
      ],
      publishes: [{ name: 'message_id', type: 'string', description: '' }],
      execute: () => Promise.resolve({ message_id: '1' }),
    },
  ],
};

const registry = new RegistryService([timer, chat]);
const validate = (w: unknown) => validateWorkflow(w, registry);

const trigger = {
  id: 'trigger',
  service: 'timer',
  action: 'every_minutes',
  params: { minutes: 5 },
};
const send = (id: string, text = 'hi') => ({
  kind: 'reaction',
  id,
  service: 'chat',
  reaction: 'send',
  params: { text },
});
const condition = (then: unknown[], otherwise: unknown[] = []) => ({
  kind: 'condition',
  id: 'cond',
  left: '{{trigger.time}}',
  op: 'equals',
  right: '12:00',
  then,
  else: otherwise,
});

describe('validateWorkflow', () => {
  it('accepts the smallest AREA: one trigger and one reaction', () => {
    expect(validate({ trigger, steps: [send('a')] })).toEqual([]);
  });

  it('accepts 4+ reactions reading keys of earlier nodes, with or without spaces', () => {
    const steps = [
      send('a', 'at {{trigger.time}}'),
      send('b', 'after {{ a.message_id }}'),
      send('c', '{{b.message_id}} {{trigger.time}}'),
      send('d'),
      send('e'),
    ];
    expect(validate({ trigger, steps })).toEqual([]);
  });

  it('accepts a final condition with both branches, and an empty else', () => {
    expect(
      validate({
        trigger,
        steps: [send('a'), condition([send('b')], [send('c')])],
      }),
    ).toEqual([]);
    expect(validate({ trigger, steps: [condition([send('b')])] })).toEqual([]);
  });

  it('rejects input that is not a workflow', () => {
    expect(validate(null)).toEqual(['workflow: must be an object']);
    expect(validate({ trigger })).toEqual(['steps: must be a non-empty array']);
    expect(validate({ steps: [send('a')] })).toEqual(['trigger: required']);
    expect(validate({ trigger, steps: [{ kind: 'loop' }] })).toEqual([
      'steps[0].kind: must be "reaction" or "condition"',
    ]);
  });

  it('rejects actions and reactions missing from the registry', () => {
    expect(
      validate({ trigger: { ...trigger, action: 'nope' }, steps: [send('a')] }),
    ).toEqual(['trigger: unknown action "timer.nope"']);
    expect(
      validate({ trigger, steps: [{ ...send('a'), reaction: 'nope' }] }),
    ).toEqual(['steps[0]: unknown reaction "chat.nope"']);
  });

  it('reports param errors from the registry with their path', () => {
    expect(
      validate({
        trigger: { ...trigger, params: {} },
        steps: [{ ...send('a'), params: 'x' }],
      }),
    ).toEqual([
      'trigger.params: Missing required param "minutes"',
      'steps[0].params: must be an object',
    ]);
  });

  it('rejects malformed and duplicate ids', () => {
    expect(
      validate({ trigger, steps: [send('Bad'), send('trigger')] }),
    ).toEqual([
      'steps[0].id: must match [a-z][a-z0-9_]*',
      'steps[1].id: duplicate id "trigger"',
    ]);
  });

  it('only allows one condition, as the last step, never nested, with a non-empty then', () => {
    expect(
      validate({ trigger, steps: [condition([send('b')]), send('a')] }),
    ).toEqual([
      'steps[0]: the condition must be the last step (its branches end the workflow)',
    ]);
    expect(validate({ trigger, steps: [condition([])] })).toEqual([
      'steps[0].then: must contain at least one reaction',
    ]);
    expect(
      validate({
        trigger,
        steps: [condition([{ ...condition([send('b')]), id: 'inner' }])],
      }),
    ).toEqual([
      'steps[0].then[0]: a branch only contains reactions (conditions cannot be nested)',
    ]);
    expect(
      validate({
        trigger,
        steps: [{ ...condition([send('b')]), op: 'matches' }],
      }),
    ).toEqual([
      'steps[0].op: must be one of equals, not_equals, contains, greater_than, less_than',
    ]);
  });

  it('rejects references to later, unknown or other-branch nodes and to unpublished keys', () => {
    expect(
      validate({ trigger, steps: [send('a', '{{b.message_id}}'), send('b')] }),
    ).toEqual([
      'steps[0].params.text: "b" is not a node that runs before this one',
    ]);
    expect(
      validate({ trigger, steps: [send('a', '{{trigger.nope}} {{oops}}')] }),
    ).toEqual([
      'steps[0].params.text: "trigger" does not publish "nope"',
      'steps[0].params.text: malformed reference "{{oops}}"',
    ]);
    expect(
      validate({
        trigger,
        steps: [condition([send('b')], [send('c', '{{b.message_id}}')])],
      }),
    ).toEqual([
      'steps[0].else[0].params.text: "b" is not a node that runs before this one',
    ]);
    expect(
      validate({
        trigger: { ...trigger, params: { minutes: 5 } },
        steps: [{ ...condition([send('b')]), left: '{{b.message_id}}' }],
      }),
    ).toEqual(['steps[0].left: "b" is not a node that runs before this one']);
  });

  it('stays fast on "{{" followed by many spaces (ReDoS)', () => {
    // The old regex took minutes on 20 000 spaces: this would hang the server on one request
    const start = Date.now();
    expect(
      validate({ trigger, steps: [send('a', `{{${' '.repeat(100_000)}`)] }),
    ).toEqual([]);
    expect(
      validate({ trigger, steps: [send('a', '{{  trigger.time  }}')] }),
    ).toEqual([]);
    expect(Date.now() - start).toBeLessThan(1000);
  });
});
