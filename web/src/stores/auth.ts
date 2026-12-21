import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api, type Credentials } from '@/api'

const TOKEN_KEY = 'token'

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem(TOKEN_KEY))
  const isAuthenticated = computed(() => token.value !== null)

  async function login(credentials: Credentials) {
    const { accessToken } = await api.login(credentials)
    token.value = accessToken
    localStorage.setItem(TOKEN_KEY, accessToken)
  }

  function logout() {
    token.value = null
    localStorage.removeItem(TOKEN_KEY)
  }

  function setToken(value: string) {
    token.value = value
    localStorage.setItem(TOKEN_KEY, value)
  }

  return { token, isAuthenticated, login, logout, setToken }
})
