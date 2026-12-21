import { RegistryService } from '../registry/registry.service';
import type { ReactionDef, ServiceDef } from '../registry/registry.types';
import type { WorkflowDefinition } from '../workflows/workflow.types';
import { EngineService } from './engine.service';
import { InMemoryRunStore } from './runstore';

// Fake service: "send" records the text it received instead of calling a real API
const sent: string[] = [];
const send: ReactionDef = {
  id: 'send',
  name: 'Send',
  description: '',
  params: [{ name: 'text', type: 'string', description: '', required: true }],
  publishes: [{ name: 'message_id', type: 'string', description: '' }],
  execute: (params) => {
    sent.push(String(params.text));
    return Promise.resolve({ message_id: `msg-${sent.length}` });
  },
};
const broken: ReactionDef = {
  ...send,
  id: 'broken',
  execute: () => Promise.reject(new Error('Chat API is down')),
};
const chat: ServiceDef = {
  id: 'chat',
  name: 'Chat',
  description: '',
  auth: 'none',
  actions: [],
  reactions: [send, broken],
};

// New issue -> 2 messages -> if the label is "bug", one more message, else another one
const definition: WorkflowDefinition = {
  trigger: {
    id: 'trigger',
    service: 'github',
    action: 'new_issue',
    params: {},
  },
  steps: [
    {
      kind: 'reaction',
      id: 'notify',
      service: 'chat',
      reaction: 'send',
      params: { text: 'New issue: {{trigger.title}}' },
    },
    {
      kind: 'reaction',
      id: 'log',
      service: 'chat',
      reaction: 'send',
      params: { text: 'Logged after {{notify.message_id}}' },
    },
    {
      kind: 'condition',
      id: 'is_bug',
      left: '{{trigger.label}}',
      op: 'equals',
      right: 'bug',
      then: [
        {
          kind: 'reaction',
          id: 'alert',
          service: 'chat',
          reaction: 'send',
          params: { text: 'Bug!' },
        },
      ],
      else: [
        {
          kind: 'reaction',
          id: 'thanks',
          service: 'chat',
          reaction: 'send',
          params: { text: 'Thanks' },
        },
      ],
    },
  ],
};

describe('EngineService', () => {
  let store: InMemoryRunStore;
  let engine: EngineService;
  const workflow = { id: 'wf-1', userId: 'user-1', definition };

  beforeEach(() => {
    sent.length = 0;
    store = new InMemoryRunStore();
    engine = new EngineService(new RegistryService([chat]), store, {
      tokenFor: () => Promise.resolve(undefined),
    });
  });

  it('runs trigger + 2 reactions + condition, and records every node', async () => {
    const runId = await engine.execute(workflow, {
      title: 'Login crash',
      label: 'bug',
    });

    expect(store.runs[0]).toMatchObject({ id: runId, status: 'succeeded' });
    // The "else" branch did not run, so it has no step
    expect(store.stepsOf(runId)).toEqual([
      expect.objectContaining({
        nodeId: 'trigger',
        position: 0,
        input: null,
        output: { title: 'Login crash', label: 'bug' },
        status: 'succeeded',
      }),
      expect.objectContaining({
        nodeId: 'notify',
        position: 1,
        input: { text: 'New issue: Login crash' },
        output: { message_id: 'msg-1' },
        status: 'succeeded',
      }),
      expect.objectContaining({
        nodeId: 'log',
        position: 2,
        input: { text: 'Logged after msg-1' },
        status: 'succeeded',
      }),
      expect.objectContaining({
        nodeId: 'is_bug',
        position: 3,
        input: { left: 'bug', right: 'bug' },
        output: { result: true },
        status: 'succeeded',
      }),
      expect.objectContaining({
        nodeId: 'alert',
        position: 4,
        status: 'succeeded',
      }),
    ]);
    expect(sent).toEqual([
      'New issue: Login crash',
      'Logged after msg-1',
      'Bug!',
    ]);
  });

  it('runs the "else" branch when the condition is false', async () => {
    const runId = await engine.execute(workflow, {
      title: 'Dark mode',
      label: 'feature',
    });

    expect(store.runs[0].status).toBe('succeeded');
    expect(store.stepsOf(runId).map((s) => s.nodeId)).toEqual([
      'trigger',
      'notify',
      'log',
      'is_bug',
      'thanks',
    ]);
    expect(sent.at(-1)).toBe('Thanks');
  });

  it('stops the run when a reaction fails', async () => {
    // Same workflow, but "notify" uses the reaction that always fails
    const failing: WorkflowDefinition = {
      ...definition,
      steps: [
        {
          kind: 'reaction',
          id: 'notify',
          service: 'chat',
          reaction: 'broken',
          params: { text: 'New issue: {{trigger.title}}' },
        },
        definition.steps[1],
      ],
    };
    const runId = await engine.execute(
      { ...workflow, definition: failing },
      { title: 'Login crash', label: 'bug' },
    );

    expect(store.runs[0]).toMatchObject({
      status: 'failed',
      error: 'Chat API is down',
    });
    expect(store.stepsOf(runId).map((s) => [s.nodeId, s.status])).toEqual([
      ['trigger', 'succeeded'],
      ['notify', 'failed'],
    ]);
    expect(sent).toEqual([]); // "log" never ran
  });

  it('fails the node when a referenced value is missing', async () => {
    const runId = await engine.execute(workflow, { label: 'bug' }); // no title

    expect(store.runs[0]).toMatchObject({
      status: 'failed',
      error: 'Missing value for {{trigger.title}}',
    });
    expect(store.stepsOf(runId)[1]).toMatchObject({
      nodeId: 'notify',
      status: 'failed',
      // Recorded as written, since it could not be filled
      input: { text: 'New issue: {{trigger.title}}' },
    });
    expect(sent).toEqual([]); // nothing incomplete was sent
  });

  it('keeps a copy of the definition in the run', async () => {
    await engine.execute(workflow, { title: 'x', label: 'bug' });
    expect(store.runs[0].definition).toEqual(definition);
    expect(store.runs[0].definition).not.toBe(definition);
  });
});
