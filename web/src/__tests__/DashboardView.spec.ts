import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import DashboardView from '@/views/DashboardView.vue'
import router from '@/router'
import { i18n, setLocale } from '@/i18n'

const workflow = {
  id: 'w1',
  name: 'Hourly ping',
  enabled: true,
  createdAt: '',
  updatedAt: '',
  definition: {
    trigger: { id: 'trigger', service: 'timer', action: 'every_minutes', params: { minutes: 60 } },
    steps: [{ kind: 'reaction', id: 'step_1', service: 'chat', reaction: 'send', params: {} }],
  },
}

const github = {
  id: 'github',
  name: 'GitHub',
  description: '',
  auth: 'none',
  actions: [{ id: 'new_issue', name: 'New issue', description: '', params: [], publishes: [], webhook: true }],
  reactions: [],
}

function serve(list: unknown[], services: unknown[] = []) {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>((url, init) => {
    const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))
    if (url.endsWith('/about.json')) return json({ version: 1, client: { host: '' }, server: { current_time: 0, services } })
    if (init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
    if (init?.method === 'PATCH') return json({ ...workflow, ...(JSON.parse(init.body as string) as object) })
    return json(list)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function mountDashboard() {
  setLocale('en')
  const w = mount(DashboardView, { global: { plugins: [createPinia(), router, i18n] } })
  await flushPromises()
  return w
}

describe('DashboardView', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows the empty state when there is no workflow', async () => {
    serve([])
    const w = await mountDashboard()
    expect(w.text()).toContain('You have no AREA yet.')
  })

  it('shows the webhook URL only for triggers the service pushes', async () => {
    const pushed = structuredClone(workflow)
    Object.assign(pushed, { id: 'w2', name: 'Issues' })
    Object.assign(pushed.definition.trigger, { service: 'github', action: 'new_issue', params: {} })
    serve([structuredClone(workflow), pushed], [github])
    const w = await mountDashboard()

    const urls = w.findAll('input[readonly]').map((i) => (i.element as HTMLInputElement).value)
    expect(urls).toHaveLength(1)
    expect(urls[0]).toMatch(/\/hooks\/w2$/)
    expect(w.get('label[for="w2-webhook"]').text()).toBe('Webhook URL')
  })

  it('lists workflows and disables one', async () => {
    const fetchMock = serve([structuredClone(workflow)])
    const w = await mountDashboard()
    expect(w.text()).toContain('Hourly ping')
    expect(w.text()).toContain('1 reaction')

    await w.get('[role=switch]').trigger('change')
    await flushPromises()
    const [url, init] = fetchMock.mock.calls.find(([, i]) => i?.method === 'PATCH')!
    expect(url).toMatch(/\/workflows\/w1$/)
    expect(JSON.parse(init!.body as string)).toEqual({ enabled: false })
    expect((w.get('[role=switch]').element as HTMLInputElement).checked).toBe(false)
  })

  it('deletes a workflow after confirmation', async () => {
    serve([structuredClone(workflow)])
    vi.stubGlobal('confirm', () => true)
    const w = await mountDashboard()
    await w.get('button.btn-danger').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('You have no AREA yet.')
  })
})
