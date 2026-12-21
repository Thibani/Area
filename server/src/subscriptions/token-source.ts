/** Injection token of the TokenSource. */
export const TOKEN_SOURCE = Symbol('TOKEN_SOURCE');

/**
 * Where the engine and the hooks get a user's token for a service (#18), without
 * depending on how tokens are stored.
 */
export interface TokenSource {
  /**
   * The access token a node of `serviceId` needs, or undefined for a service
   * without OAuth. Throws when the user must connect (again) the service.
   */
  tokenFor(userId: string, serviceId: string): Promise<string | undefined>;
}
