import type { Params } from '../registry/registry.types';

/**
 * Format of a workflow definition: the body clients send to /workflows and the content of the
 * `definition` JSONB column. Decision and rules: docs/adr/0003-workflow-engine.md.
 *
 * Every node has an `id` unique in the workflow; later nodes read its published keys with
 * `{{<id>.<key>}}` inside their string params.
 */
export interface TriggerNode {
  id: string;
  service: string;
  /** Action id in the registry */
  action: string;
  params: Params;
}

export interface ReactionStep {
  kind: 'reaction';
  id: string;
  service: string;
  /** Reaction id in the registry */
  reaction: string;
  params: Params;
}

export const CONDITION_OPS = [
  'equals',
  'not_equals',
  'contains',
  'greater_than',
  'less_than',
] as const;
export type ConditionOp = (typeof CONDITION_OPS)[number];

/** Single condition of a workflow: always the last step, its branches end the workflow. */
export interface ConditionStep {
  kind: 'condition';
  id: string;
  /** Compared values; may contain {{ }} references */
  left: string;
  op: ConditionOp;
  right: string;
  then: ReactionStep[];
  else: ReactionStep[];
}

export type Step = ReactionStep | ConditionStep;

export interface WorkflowDefinition {
  trigger: TriggerNode;
  steps: Step[];
}
