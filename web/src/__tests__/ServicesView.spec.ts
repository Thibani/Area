import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ServicesView from '@/views/ServicesView.vue'
import router from '@/router'
import { i18n, setLocale } from '@/i18n'

const services = [
  { id: 'timer', name: 'Timer', description: 'Time based', auth: 'none', actions: [], reactions: [] },
  { id: 'github', name: 'GitHub', description: 'Code hosting', auth: 'oauth2', actions: [], reactions: [] },
]

// Fake server: the catalogue, the user's subscriptions, and how connect answers
function serve(subscriptions: unknown[], connectStatus = 200) {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>((url, init) => {
    const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))
    if (url.endsWith('/about.json')) return json({ version: 1, server: { current_time: 0, services } })
    if (url.endsWith('/connect')) return json({ url: 'https://github.com/login/oauth/authorize?x=1' }, connectStatus)
    if (init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
    return json(subscriptions)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function open(query = '') {
  setLocale('en')
  localStorage.setItem('token', 'jwt')
  // The router guard reads the auth store
  const pinia = createPinia()
  setActivePinia(pinia)
  await router.push(`/services${query}`)
  const wrapper = mount(ServicesView, { global: { plugins: [pinia, router, i18n] } })
  await flushPromises()
  return wrapper
}

const card = (wrapper: Awaited<ReturnType<typeof open>>, name: string) =>
  wrapper.findAll('li').find((li) => li.text().includes(name))!

describe('ServicesView', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('lists the services of /about.json with their status', async () => {
    serve([])
    const wrapper = await open()
    expect(card(wrapper, 'Timer').text()).toContain('No account needed')
    expect(card(wrapper, 'GitHub').text()).toContain('Not connected')
    expect(card(wrapper, 'GitHub').get('button').attributes('aria-label')).toBe('Connect GitHub')
  })

  it('sends the browser to the provider to connect', async () => {
    serve([])
    const assign = vi.fn<(url: string) => void>()
    vi.stubGlobal('location', { ...location, assign })
    const wrapper = await open()
    await card(wrapper, 'GitHub').get('button').trigger('click')
    await flushPromises()
    expect(assign).toHaveBeenCalledWith('https://github.com/login/oauth/authorize?x=1')
  })

  it('disconnects a connected service', async () => {
    const fetchMock = serve([{ service: 'github', status: 'active', scope: null, connectedAt: '' }])
    const wrapper = await open()
    expect(card(wrapper, 'GitHub').text()).toContain('Connected')
    await card(wrapper, 'GitHub').get('button[aria-label="Disconnect GitHub"]').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8080/subscriptions/github',
      expect.objectContaining({ method: 'DELETE' }),
    )
    expect(card(wrapper, 'GitHub').text()).toContain('Not connected')
    expect(wrapper.get('[role=status]').text()).toBe('GitHub is disconnected.')
  })

  it('offers to reconnect an expired service', async () => {
    serve([{ service: 'github', status: 'expired', scope: null, connectedAt: '' }])
    const wrapper = await open()
    expect(card(wrapper, 'GitHub').text()).toContain('Expired')
    expect(card(wrapper, 'GitHub').find('button[aria-label="Reconnect GitHub"]').exists()).toBe(true)
  })

  it('announces the result when the provider sends the user back', async () => {
    serve([{ service: 'github', status: 'active', scope: null, connectedAt: '' }])
    const wrapper = await open('?connected=github')
    expect(wrapper.get('[role=status]').text()).toBe('GitHub is connected.')
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('shows why a connection failed', async () => {
    serve([])
    const wrapper = await open('?error=access_denied')
    expect(wrapper.get('[role=alert]').text()).toContain('access_denied')
  })

  it('explains a service not set up on the server', async () => {
    serve([], 503)
    const wrapper = await open()
    await card(wrapper, 'GitHub').get('button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role=alert]').text()).toContain('not set up on this server')
  })
})
