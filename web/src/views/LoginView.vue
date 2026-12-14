<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AuthForm from '@/components/AuthForm.vue'
import { errorKey, type Credentials } from '@/api'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const error = ref<string>()
const busy = ref(false)

async function submit(credentials: Credentials) {
  busy.value = true
  error.value = undefined
  try {
    await auth.login(credentials)
    const redirect = route.query.redirect
    // Only same-site paths: "//evil.com" would be an open redirect
    const safe = typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')
    await router.push(safe ? redirect : '/dashboard')
  } catch (e) {
    error.value = errorKey(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="card mx-auto max-w-md p-8">
    <h1 class="mb-6 text-2xl font-bold tracking-tight">{{ t('auth.loginTitle') }}</h1>
    <AuthForm
      :submit-label="t('auth.loginSubmit')"
      password-autocomplete="current-password"
      :error="error"
      :busy="busy"
      @submit="submit"
    />
    <p class="mt-6 text-center text-sm text-muted">
      {{ t('auth.noAccount') }}
      <RouterLink to="/register" class="link">{{ t('nav.register') }}</RouterLink>
    </p>
  </div>
</template>
