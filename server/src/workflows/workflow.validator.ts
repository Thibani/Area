import type { RegistryService } from '../registry/registry.service';
import type {
  ActionDef,
  Params,
  ReactionDef,
} from '../registry/registry.types';
import { CONDITION_OPS } from './workflow.types';

const ID = /^[a-z][a-z0-9_]*$/;
// One quantifier only (spaces are trimmed in code): overlapping \s* around the capture made
// matching polynomial on '{{' followed by many spaces (ReDoS, CodeQL js/polynomial-redos)
const REF = /\{\{([^{}]*)\}\}/g;
const REF_PATH = /^([a-z][a-z0-9_]*)\.([A-Za-z0-9_]+)$/;

/** Keys readable at a point of the chain: node id -> keys it publishes. */
type Scope = Map<string, Set<string>>;
type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Save-time validation of a workflow definition coming from a client (untrusted JSON).
 * Returns error messages prefixed with the path of the faulty field; empty = valid, and the
 * input can then be used as a `WorkflowDefinition`. Rules: docs/adr/0003-workflow-engine.md.
 */
export function validateWorkflow(
  input: unknown,
  registry: RegistryService,
): string[] {
  const errors: string[] = [];
  const err = (path: string, msg: string) => errors.push(`${path}: ${msg}`);
  const ids = new Set<string>();

  const checkId = (path: string, id: unknown) => {
    if (typeof id !== 'string' || !ID.test(id))
      err(`${path}.id`, 'must match [a-z][a-z0-9_]*');
    else if (ids.has(id)) err(`${path}.id`, `duplicate id "${id}"`);
    else ids.add(id);
  };

  const checkRefs = (path: string, text: string, scope: Scope) => {
    for (const [, raw] of text.matchAll(REF)) {
      const ref = raw.trim();
      const m = REF_PATH.exec(ref);
      if (!m) err(path, `malformed reference "{{${ref}}}"`);
      else if (!scope.has(m[1]))
        err(path, `"${m[1]}" is not a node that runs before this one`);
      else if (!scope.get(m[1])!.has(m[2]))
        err(path, `"${m[1]}" does not publish "${m[2]}"`);
    }
  };

  const checkParams = (
    path: string,
    node: ActionDef | ReactionDef,
    params: unknown,
    scope: Scope,
  ) => {
    if (!isObj(params)) return err(`${path}.params`, 'must be an object');
    // shortcut: references are only read inside string params, allow whole-reference numbers/booleans if a service needs them
    for (const [name, v] of Object.entries(params))
      if (typeof v === 'string') checkRefs(`${path}.params.${name}`, v, scope);
    for (const m of registry.validateParams(node, params as Params))
      err(`${path}.params`, m);
  };

  const publish = (
    scope: Scope,
    id: unknown,
    node: ActionDef | ReactionDef,
  ) => {
    if (typeof id === 'string')
      scope.set(id, new Set(node.publishes.map((k) => k.name)));
  };

  const reaction = (path: string, s: Obj, scope: Scope) => {
    checkId(path, s.id);
    const def =
      typeof s.service === 'string' && typeof s.reaction === 'string'
        ? registry.reaction(s.service, s.reaction)
        : undefined;
    if (!def)
      return err(
        path,
        `unknown reaction "${String(s.service)}.${String(s.reaction)}"`,
      );
    checkParams(path, def, s.params, scope);
    publish(scope, s.id, def);
  };

  const branch = (
    path: string,
    list: unknown,
    scope: Scope,
    required: boolean,
  ) => {
    if (!Array.isArray(list)) return err(path, 'must be an array');
    if (required && list.length === 0)
      err(path, 'must contain at least one reaction');
    const own: Scope = new Map(scope); // keys published in one branch are not visible in the other
    list.forEach((s: unknown, i) => {
      const p = `${path}[${i}]`;
      if (!isObj(s) || s.kind !== 'reaction')
        err(
          p,
          'a branch only contains reactions (conditions cannot be nested)',
        );
      else reaction(p, s, own);
    });
  };

  if (!isObj(input)) return ['workflow: must be an object'];
  const scope: Scope = new Map();

  const t = input.trigger;
  if (!isObj(t)) err('trigger', 'required');
  else {
    checkId('trigger', t.id);
    const def =
      typeof t.service === 'string' && typeof t.action === 'string'
        ? registry.action(t.service, t.action)
        : undefined;
    if (!def)
      err(
        'trigger',
        `unknown action "${String(t.service)}.${String(t.action)}"`,
      );
    else {
      checkParams('trigger', def, t.params, scope);
      publish(scope, t.id, def);
    }
  }

  const steps = input.steps;
  if (!Array.isArray(steps) || steps.length === 0)
    return [...errors, 'steps: must be a non-empty array'];
  steps.forEach((s: unknown, i) => {
    const path = `steps[${i}]`;
    if (!isObj(s)) return err(path, 'must be an object');
    if (s.kind === 'reaction') return reaction(path, s, scope);
    if (s.kind !== 'condition')
      return err(`${path}.kind`, 'must be "reaction" or "condition"');
    // Branches end the workflow and never merge back, so the condition is the last step
    if (i !== steps.length - 1)
      err(
        path,
        'the condition must be the last step (its branches end the workflow)',
      );
    checkId(path, s.id);
    for (const side of ['left', 'right'] as const) {
      const v = s[side];
      if (typeof v !== 'string') err(`${path}.${side}`, 'must be a string');
      else checkRefs(`${path}.${side}`, v, scope);
    }
    if (!CONDITION_OPS.includes(s.op as never))
      err(`${path}.op`, `must be one of ${CONDITION_OPS.join(', ')}`);
    branch(`${path}.then`, s.then, scope, true);
    branch(`${path}.else`, s.else, scope, false);
  });
  return errors;
}
