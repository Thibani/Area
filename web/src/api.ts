// Contract of the server auth module (#11).
// shortcut: hand-typed against #11, switch to types generated from /api/docs-json once the auth endpoints are in the spec.
export interface Credentials {
  email: string
  password: string
}
export interface LoginResponse {
  accessToken: string
}
export interface User {
  id: string
  email: string
}
/** An external account linked to the user (GET /auth/identities) */
export interface Identity {
  provider: string
  createdAt: string
}

// Discovery (GET /about.json, server docs/about-json.md) and workflow format (server docs/adr/0003-workflow-engine.md).
// shortcut: hand-typed like the auth contract, switch to generated types with the rest.
export type ValueType = 'string' | 'number' | 'boolean'
export type Value = string | number | boolean
export interface ParamSpec {
  name: string
  type: ValueType
  description: string
  required: boolean
}
export interface KeySpec {
  name: string
  type: ValueType
  description: string
}
export interface NodeInfo {
  id: string
  name: string
  description: string
  params: ParamSpec[]
  publishes: KeySpec[]
  /** Actions only: the service pushes events to `/hooks/<workflow id>` */
  webhook?: boolean
}
export interface ServiceInfo {
  id: string
  name: string
  description: string
  auth: 'none' | 'oauth2'
  actions: NodeInfo[]
  reactions: NodeInfo[]
}
export interface About {
  version: number
  server: { current_time: number; services: ServiceInfo[] }
}

export interface TriggerNode {
  id: string
  service: string
  action: string
  params: Record<string, Value>
}
export interface ReactionStep {
  kind: 'reaction'
  id: string
  service: string
  reaction: string
  params: Record<string, Value>
}
export const CONDITION_OPS = ['equals', 'not_equals', 'contains', 'greater_than', 'less_than'] as const
export type ConditionOp = (typeof CONDITION_OPS)[number]
export interface ConditionStep {
  kind: 'condition'
  id: string
  left: string
  op: ConditionOp
  right: string
  then: ReactionStep[]
  else: ReactionStep[]
}
export type Step = ReactionStep | ConditionStep
export interface WorkflowDefinition {
  trigger: TriggerNode
  steps: Step[]
}
export interface NewWorkflow {
  name: string
  definition: WorkflowDefinition
}

/** A connected account (GET /subscriptions), never with its tokens */
export interface Subscription {
  service: string
  /** expired: the user must connect the service again */
  status: 'active' | 'expired'
  scope: string | null
  connectedAt: string
}

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

/** A saved workflow, as returned by the server. */
export interface Workflow extends NewWorkflow {
  id: string
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export class ApiError extends Error {
  // status 0 = the server could not be reached; details = the server's messages (e.g. 400 validation errors)
  constructor(
    public status: number,
    public details: string[] = [],
  ) {
    super(`API error ${status}`)
  }
}

async function request<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers })
  } catch {
    throw new ApiError(0)
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: unknown } | null
    const message = body?.message
    throw new ApiError(res.status, Array.isArray(message) ? message.map(String) : message ? [String(message)] : [])
  }
  return (res.status === 204 ? undefined : await res.json()) as T
}

export const api = {
  register: (body: Credentials) =>
    request<void>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: Credentials) =>
    request<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  confirmEmail: (token: string) =>
    request<void>(`/auth/confirm?token=${encodeURIComponent(token)}`),
  me: (token: string) => request<User>('/auth/me', {}, token),
  /** One-time key to open `/auth/google?link=<key>`: links a Google account to the signed-in user */
  googleLink: (token: string | null) => request<{ link: string }>('/auth/google/link', { method: 'POST' }, token),
  identities: (token: string | null) => request<Identity[]>('/auth/identities', {}, token),
  unlinkIdentity: (provider: string, token: string | null) =>
    request<void>(`/auth/identities/${encodeURIComponent(provider)}`, { method: 'DELETE' }, token),
  about: () => request<About>('/about.json'),
  subscriptions: (token: string | null) => request<Subscription[]>('/subscriptions', {}, token),
  /** The provider's page to send the browser to */
  connectService: (id: string, token: string | null) =>
    request<{ url: string }>(`/services/${encodeURIComponent(id)}/connect`, {}, token),
  disconnectService: (id: string, token: string | null) =>
    request<void>(`/subscriptions/${encodeURIComponent(id)}`, { method: 'DELETE' }, token),
  createWorkflow: (body: NewWorkflow, token: string | null) =>
    request<Workflow>('/workflows', { method: 'POST', body: JSON.stringify(body) }, token),
  listWorkflows: (token: string | null) => request<Workflow[]>('/workflows', {}, token),
  updateWorkflow: (id: string, body: Partial<NewWorkflow> & { enabled?: boolean }, token: string | null) =>
    request<Workflow>(`/workflows/${id}`, { method: 'PATCH', body: JSON.stringify(body) }, token),
  deleteWorkflow: (id: string, token: string | null) =>
    request<void>(`/workflows/${id}`, { method: 'DELETE' }, token),
}

/** i18n key for an API failure, shown to the user. */
export function errorKey(e: unknown): string {
  if (!(e instanceof ApiError)) return 'errors.unknown'
  if (e.status === 0) return 'errors.network'
  return [400, 401, 409].includes(e.status) ? `errors.${e.status}` : 'errors.unknown'
}
