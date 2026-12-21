import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import SettingsView from '@/views/SettingsView.vue'
import router from '@/router'
import { i18n, setLocale } from '@/i18n'

// Fake server: who is signed in, what is linked, and how DELETE answers
function serve(identities: unknown[], unlinkStatus = 204) {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>((url, init) => {
    const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))
    if (url.endsWith('/auth/me')) return json({ id: 'u1', email: 'me@area.dev' })
    if (url.endsWith('/auth/google/link')) return json({ link: 'key1' }, 201)
    if (init?.method === 'DELETE')
      return unlinkStatus === 204 ? Promise.resolve(new Response(null, { status: 204 })) : json({}, unlinkStatus)
    return json(identities)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function open() {
  setLocale('en')
  localStorage.setItem('token', 'jwt')
  const wrapper = mount(SettingsView, { global: { plugins: [createPinia(), router, i18n] } })
  await flushPromises()
  return wrapper
}

describe('SettingsView', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('shows the account and that Google is not linked', async () => {
    serve([])
    const wrapper = await open()
    expect(wrapper.text()).toContain('me@area.dev')
    expect(wrapper.text()).toContain('Not linked')
  })

  it('starts the Google link with a one-time key', async () => {
    serve([])
    const assign = vi.fn<(url: string) => void>()
    vi.stubGlobal('location', { ...location, assign })
    const wrapper = await open()
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(assign).toHaveBeenCalledWith('http://localhost:8080/auth/google?link=key1')
  })

  it('unlinks Google', async () => {
    const fetchMock = serve([{ provider: 'google', createdAt: '2026-12-21T10:00:00Z' }])
    const wrapper = await open()
    expect(wrapper.text()).toContain('Linked since')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8080/auth/identities/google',
      expect.objectContaining({ method: 'DELETE' }),
    )
    expect(wrapper.text()).toContain('Not linked')
  })

  it('explains why Google cannot be unlinked when it is the only way in', async () => {
    serve([{ provider: 'google', createdAt: '2026-12-21T10:00:00Z' }], 409)
    const wrapper = await open()
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role=alert]').text()).toContain('only way to sign in')
    expect(wrapper.text()).toContain('Linked since')
  })
})
