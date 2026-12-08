import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import router from '@/router'

describe('auth guard', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('sends a guest to login, remembering the page', async () => {
    await router.push('/dashboard')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/dashboard')
  })

  it('lets a logged-in user in and keeps them out of login', async () => {
    useAuthStore().token = 'jwt'
    await router.push('/dashboard')
    expect(router.currentRoute.value.name).toBe('dashboard')
    await router.push('/login')
    expect(router.currentRoute.value.name).toBe('dashboard')
  })
})
