import { Inject, Injectable } from '@nestjs/common';
import type {
  ActionDef,
  Params,
  ReactionDef,
  ServiceDef,
} from './registry.types';

/** Injection token for the list of services the registry loads at startup. */
export const SERVICES = Symbol('SERVICES');

const ID = /^[a-z][a-z0-9_]*$/;

@Injectable()
export class RegistryService {
  private readonly services = new Map<string, ServiceDef>();

  constructor(@Inject(SERVICES) services: ServiceDef[]) {
    services.forEach((s) => this.register(s));
  }

  /** Fails at startup on a bad or duplicate id, so a broken catalogue never reaches clients. */
  private register(service: ServiceDef) {
    if (!ID.test(service.id))
      throw new Error(`Invalid service id "${service.id}"`);
    if (this.services.has(service.id))
      throw new Error(`Duplicate service id "${service.id}"`);
    for (const nodes of [service.actions, service.reactions]) {
      const seen = new Set<string>();
      for (const n of nodes) {
        if (!ID.test(n.id) || seen.has(n.id))
          throw new Error(
            `Invalid or duplicate node id "${service.id}.${n.id}"`,
          );
        seen.add(n.id);
      }
    }
    this.services.set(service.id, service);
  }

  service(id: string): ServiceDef | undefined {
    return this.services.get(id);
  }

  list(): ServiceDef[] {
    return [...this.services.values()];
  }

  action(serviceId: string, id: string): ActionDef | undefined {
    return this.services.get(serviceId)?.actions.find((a) => a.id === id);
  }

  reaction(serviceId: string, id: string): ReactionDef | undefined {
    return this.services.get(serviceId)?.reactions.find((r) => r.id === id);
  }

  /** Checks params against the node's declared schema; returns error messages (empty = valid). */
  validateParams(node: ActionDef | ReactionDef, params: Params): string[] {
    const errors: string[] = [];
    for (const p of node.params) {
      const v = params[p.name];
      if (v === undefined) {
        if (p.required) errors.push(`Missing required param "${p.name}"`);
      } else if (typeof v !== p.type) {
        errors.push(`Param "${p.name}" must be a ${p.type}`);
      }
    }
    const known = new Set(node.params.map((p) => p.name));
    for (const name of Object.keys(params))
      if (!known.has(name)) errors.push(`Unknown param "${name}"`);
    // Node-specific checks only make sense once the types are right
    return errors.length ? errors : (node.validate?.(params) ?? []);
  }
}
