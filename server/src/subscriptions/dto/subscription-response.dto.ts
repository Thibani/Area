import type { SubscriptionStatus } from '../entities/subscription.entity';

/** A connected account as the clients see it: never any token. */
export class SubscriptionResponseDto {
  /** Service id from /about.json */
  service: string;
  /** "expired": the user must connect the service again */
  status: SubscriptionStatus;
  /** Permissions granted at the provider, space-separated */
  scope: string | null;
  connectedAt: Date;
}

export class ConnectResponseDto {
  /** Where to send the user's browser to grant access at the provider */
  url: string;
}
