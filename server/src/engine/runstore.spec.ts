import type { WorkflowDefinition } from '../workflows/workflow.types';
import { InMemoryRunStore } from './runstore';

describe('InMemoryRunStore', () => {
  const definition: WorkflowDefinition = {
    trigger: { id: 'trigger', service: 'timer', action: 'x', params: {} },
    steps: [],
  };

  it('records a run and its steps with their statuses', async () => {
    const store = new InMemoryRunStore();
    const runId = await store.createRun('wf-1', definition);

    const trigger = await store.startStep(runId, 'trigger', 0, null);
    await store.succeedStep(trigger, { title: 'Login bug' });
    const notify = await store.startStep(runId, 'notify', 1, { text: 'Hi' });
    await store.failStep(notify, 'Discord is down');
    await store.failRun(runId, 'Discord is down');

    expect(store.runs).toEqual([
      expect.objectContaining({
        id: runId,
        workflowId: 'wf-1',
        status: 'failed',
        error: 'Discord is down',
      }),
    ]);
    expect(store.stepsOf(runId)).toEqual([
      expect.objectContaining({
        nodeId: 'trigger',
        status: 'succeeded',
        input: null,
        output: { title: 'Login bug' },
      }),
      expect.objectContaining({
        nodeId: 'notify',
        status: 'failed',
        input: { text: 'Hi' },
        error: 'Discord is down',
      }),
    ]);
  });

  it('keeps a copy of the definition, not the original object', async () => {
    const store = new InMemoryRunStore();
    const original = structuredClone(definition);
    const runId = await store.createRun('wf-1', original);

    original.trigger.action = 'changed';
    expect(store.runs.find((r) => r.id === runId)?.definition).toEqual(
      definition,
    );
  });
});
