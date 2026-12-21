<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
// i18n key of the message to show; empty while signing in
const message = ref('')
const errors: Record<string, string> = {
  email_taken: 'auth.googleEmailTaken',
  already_linked: 'auth.googleAlreadyLinked',
}

onMounted(() => {
  const params = new URLSearchParams(location.hash.slice(1))
  const token = params.get('token')
  // Drop the token or error from the address bar and history
  history.replaceState(null, '', location.pathname)
  if (token) {
    auth.setToken(token)
    router.replace('/dashboard')
  } else if (params.get('linked')) {
    message.value = 'auth.googleLinked'
  } else {
    message.value = errors[params.get('error') ?? ''] ?? 'auth.googleFailed'
  }
})
</script>

<template>
  <div class="card mx-auto max-w-md p-8">
    <p v-if="message === 'auth.googleLinked'" role="status">
      {{ t(message) }}
      <RouterLink to="/settings" class="link">{{ t('nav.settings') }}</RouterLink>
    </p>
    <p v-else-if="message" role="alert" class="alert-error">
      {{ t(message) }}
      <RouterLink :to="auth.isAuthenticated ? '/dashboard' : '/login'" class="link">
        {{ t(auth.isAuthenticated ? 'nav.dashboard' : 'nav.login') }}
      </RouterLink>
    </p>
    <p v-else role="status">{{ t('auth.signingIn') }}</p>
  </div>
</template>