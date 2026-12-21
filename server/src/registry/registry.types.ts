/** Value types a parameter or a published key can hold. */
export type ValueType = 'string' | 'number' | 'boolean';
export type Value = string | number | boolean;
export type Params = Record<string, Value>;
/** Values a node publishes, readable by later nodes through key paths. */
export type Output = Record<string, Value>;

export interface ParamSpec {
  name: string;
  type: ValueType;
  description: string;
  required: boolean;
}

export interface KeySpec {
  name: string;
  type: ValueType;
  description: string;
}

/** What a node receives when it runs. */
export interface NodeContext {
  userId: string;
  /** OAuth access token of the user for this service (#18); absent for services without auth */
  accessToken?: string;
  /**
   * Actions only: when this trigger was last checked (#24). An action returns the occurrences
   * after it, so each one fires once. The scheduler passes the last check, or the workflow's last edit
   * after a restart. Absent: return nothing, only the starting point is set.
   */
  since?: Date;
}

interface NodeDef {
  /** Stable identifier, unique inside its service: lowercase letters, digits, underscores */
  id: string;
  name: string;
  description: string;
  params: ParamSpec[];
  /** Keys this node publishes: save-time validation of key paths checks against them (#16) */
  publishes: KeySpec[];
  /** Extra checks beyond the param types (e.g. a cron range); returns error messages */
  validate?(params: Params): string[];
}

/** An occurrence pushed by a service, with the provider's own id to deduplicate it (#24). */
export interface Occurrence {
  id: string;
  output: Output;
}

/** A request a service sent to `POST /hooks/:workflowId`. */
export interface WebhookRequest {
  headers: Record<string, string | string[] | undefined>;
  /** Exact bytes received: signatures are computed on them, not on the parsed body */
  rawBody: Buffer;
  body: unknown;
}

/** Trigger: polled (`execute`) or pushed by the service (`receive`), #24. */
export interface ActionDef extends NodeDef {
  /** Returns the new occurrences since the last check */
  execute?(params: Params, ctx: NodeContext): Promise<Output[]>;
  /** Returns the occurrences of a pushed request, or null when the request is not authentic */
  receive?(params: Params, req: WebhookRequest): Occurrence[] | null;
}

/** Effect: `execute` performs it and returns its published values. */
export interface ReactionDef extends NodeDef {
  execute(params: Params, ctx: NodeContext): Promise<Output>;
}

/**
 * How a user connects their account on the service (#18). The client id and
 * secret come from the environment: `<SERVICE ID>_CLIENT_ID`, `<SERVICE ID>_CLIENT_SECRET`.
 */
export interface OAuthConfig {
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
  /** Revokes a token at the provider on unsubscribe, when the provider offers it */
  revoke?(
    accessToken: string,
    client: { id: string; secret: string },
  ): Promise<void>;
}

export interface ServiceDef {
  id: string;
  name: string;
  description: string;
  /** 'oauth2': the user must subscribe (connect an account) before using the service */
  auth: 'none' | 'oauth2';
  /** For `auth: 'oauth2'`: without it, users cannot connect the service */
  oauth?: OAuthConfig;
  actions: ActionDef[];
  reactions: ReactionDef[];
}
