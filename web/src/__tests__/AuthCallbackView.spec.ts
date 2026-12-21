import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import AuthCallbackView from '@/views/AuthCallbackView.vue'
import router from '@/router'
import { i18n, setLocale } from '@/i18n'

// The server ends the Google flow at /auth/callback#<hash>
async function arriveWith(hash: string) {
  history.replaceState(null, '', `/auth/callback#${hash}`)
  const wrapper = mount(AuthCallbackView, { global: { plugins: [createPinia(), router, i18n] } })
  await flushPromises()
  return wrapper
}

describe('AuthCallbackView', () => {
  afterEach(() => localStorage.clear())

  it('stores the token and removes it from the address bar', async () => {
    await arriveWith('token=jwt')
    expect(localStorage.getItem('token')).toBe('jwt')
    expect(location.hash).toBe('')
  })

  it.each([
    ['linked=google', 'Your Google account is linked'],
    ['error=email_taken', 'log in with your password'],
    ['error=already_linked', 'already linked to another account'],
    ['error=google_failed', 'Google sign-in failed'],
    ['', 'Google sign-in failed'],
  ])('#%s explains what happened', async (hash, text) => {
    setLocale('en')
    const wrapper = await arriveWith(hash)
    expect(wrapper.text()).toContain(text)
    expect(localStorage.getItem('token')).toBeNull()
  })
})
