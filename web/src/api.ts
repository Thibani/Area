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

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export class ApiError extends Error {
  // status 0 = the server could not be reached
  constructor(public status: number) {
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
  if (!res.ok) throw new ApiError(res.status)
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
}

/** i18n key for an API failure, shown to the user. */
export function errorKey(e: unknown): string {
  if (!(e instanceof ApiError)) return 'errors.unknown'
  if (e.status === 0) return 'errors.network'
  return [400, 401, 409].includes(e.status) ? `errors.${e.status}` : 'errors.unknown'
}
