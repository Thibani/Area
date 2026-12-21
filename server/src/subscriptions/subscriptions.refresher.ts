import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service';

const EVERY_MS = 60_000;

/**
 * Refreshes access tokens before they expire, so hooks running with every
 * client closed always find a valid token (#18).
 */
@Injectable()
export class SubscriptionsRefresher
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(SubscriptionsRefresher.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly subscriptions: SubscriptionsService) {}

  onApplicationBootstrap() {
    // Tests call refreshExpiring() themselves
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), EVERY_MS);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async tick() {
    const refreshed = await this.subscriptions
      .refreshExpiring()
      .catch((e: Error) => this.logger.error(e.message));
    if (refreshed) this.logger.log(`Refreshed ${refreshed} token(s)`);
  }
}
