import { describe, expect, it } from 'vitest'
import type { About, WorkflowDefinition } from '@/api'
import { freshId, refsBefore, toDefinition } from '@/builder'

const node = (id: string, keys: string[]) => ({
  id,
  name: id,
  description: '',
  params: [],
  publishes: keys.map((name) => ({ name, type: 'string' as const, description: '' })),
})
const about: About = {
  version: 1,
  server: {
    current_time: 0,
    services: [
      { id: 'timer', name: 'Timer', description: '', auth: 'none', actions: [node('every_minutes', ['fired_at'])], reactions: [] },
      { id: 'chat', name: 'Chat', description: '', auth: 'oauth2', actions: [], reactions: [node('send', ['message_id'])] },
    ],
  },
}
const send = (id: string) => ({ kind: 'reaction' as const, id, service: 'chat', reaction: 'send', params: {} })
const def: WorkflowDefinition = {
  trigger: { id: 'trigger', service: 'timer', action: 'every_minutes', params: { minutes: 5 } },
  steps: [
    send('step_1'),
    send('step_2'),
    // oxlint-disable-next-line unicorn/no-thenable -- `then` is the condition's branch (ADR-0003), an array, not a promise method
    { kind: 'condition', id: 'step_3', left: '', op: 'equals', right: '', then: [send('step_4'), send('step_5')], else: [send('step_6')] },
  ],
}

describe('builder', () => {
  it('offers the keys of the nodes that run before, never later ones', () => {
    expect(refsBefore(about, def, { step: 0 })).toEqual(['{{trigger.fired_at}}'])
    expect(refsBefore(about, def, { step: 2 })).toEqual([
      '{{trigger.fired_at}}',
      '{{step_1.message_id}}',
      '{{step_2.message_id}}',
    ])
  })

  it('inside a branch, adds the earlier reactions of that branch only', () => {
    expect(refsBefore(about, def, { step: 2, branch: 'then', index: 1 })).toContain('{{step_4.message_id}}')
    expect(refsBefore(about, def, { step: 2, branch: 'else', index: 0 })).not.toContain('{{step_4.message_id}}')
  })

  it('picks the first unused id, branches included', () => {
    expect(freshId(def)).toBe('step_7')
    expect(freshId({ ...def, steps: [send('step_2')] })).toBe('step_1')
  })

  it('drops empty optional params before sending', () => {
    const out = toDefinition({
      trigger: { ...def.trigger, params: { minutes: 5, label: '' } },
      steps: [{ ...send('a'), params: { text: 'hi', count: NaN } }],
    })
    expect(out.trigger.params).toEqual({ minutes: 5 })
    expect(out.steps[0]).toMatchObject({ params: { text: 'hi' } })
  })
})
