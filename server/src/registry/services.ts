import type { ServiceDef } from './registry.types';
import { discordService } from '../services/discord';
import { githubService } from '../services/github';
import { timerService } from '../services/timer';

/**
 * Every service the server offers. Adding a service = writing its module and adding it here;
 * /about.json and the workflow validation pick it up with no other change.
 */
export const ALL_SERVICES: ServiceDef[] = [
  timerService,
  discordService,
  githubService,
];
