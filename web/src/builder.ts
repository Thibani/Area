import type { About, ConditionStep, NodeInfo, ReactionStep, Value, WorkflowDefinition } from '@/api'

/** Where a node sits: a main step, or a reaction inside the condition's then/else branch. */
export interface Position {
  step: number
  branch?: 'then' | 'else'
  index?: number
}

export function findNode(
  about: About | undefined,
  kind: 'actions' | 'reactions',
  service: string,
  id: string,
): NodeInfo | undefined {
  return about?.server.services.find((s) => s.id === service)?.[kind].find((n) => n.id === id)
}

/**
 * `{{id.key}}` references a node at `pos` may use: keys published by the nodes that run before it
 * on its path (same rule as the server validation, ADR-0003).
 */
export function refsBefore(about: About | undefined, def: WorkflowDefinition, pos: Position): string[] {
  const before: { id: string; node?: NodeInfo }[] = [
    { id: def.trigger.id, node: findNode(about, 'actions', def.trigger.service, def.trigger.action) },
  ]
  const add = (r: ReactionStep) =>
    before.push({ id: r.id, node: findNode(about, 'reactions', r.service, r.reaction) })
  for (const s of def.steps.slice(0, pos.step)) if (s.kind === 'reaction') add(s)
  if (pos.branch) (def.steps[pos.step] as ConditionStep)[pos.branch].slice(0, pos.index).forEach(add)
  return before.flatMap(({ id, node }) => (node?.publishes ?? []).map((k) => `{{${id}.${k.name}}}`))
}

/** A node id not used yet in the workflow: step_1, step_2… */
export function freshId(def: WorkflowDefinition): string {
  const used = new Set([
    def.trigger.id,
    ...def.steps.flatMap((s) => (s.kind === 'reaction' ? [s.id] : [s.id, ...s.then.map((r) => r.id), ...s.else.map((r) => r.id)])),
  ])
  let i = 1
  while (used.has(`step_${i}`)) i++
  return `step_${i}`
}

export const newReaction = (id: string): ReactionStep => ({ kind: 'reaction', id, service: '', reaction: '', params: {} })

/** Copy to send to the server: empty optional fields are left out instead of sent as "". */
export function toDefinition(def: WorkflowDefinition): WorkflowDefinition {
  const clean = (params: Record<string, Value>) =>
    Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && !(typeof v === 'number' && isNaN(v))))
  const reaction = (r: ReactionStep): ReactionStep => ({ ...r, params: clean(r.params) })
  return {
    trigger: { ...def.trigger, params: clean(def.trigger.params) },
    steps: def.steps.map((s) =>
      // oxlint-disable-next-line unicorn/no-thenable -- `then` is the condition's branch (ADR-0003), an array, not a promise method
      s.kind === 'reaction' ? reaction(s) : { ...s, then: s.then.map(reaction), else: s.else.map(reaction) },
    ),
  }
}
