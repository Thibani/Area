<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AuthForm from '@/components/AuthForm.vue'
import { api, errorKey, type Credentials } from '@/api'

const { t } = useI18n()
const error = ref<string>()
const busy = ref(false)
const done = ref(false)

async function submit(credentials: Credentials) {
  busy.value = true
  error.value = undefined
  try {
    await api.register(credentials)
    done.value = true
  } catch (e) {
    error.value = errorKey(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="card mx-auto max-w-md p-8">
    <h1 class="mb-6 text-2xl font-bold tracking-tight">{{ t('auth.registerTitle') }}</h1>
    <p v-if="done" role="status" class="alert-success">
      {{ t('auth.registered') }}
    </p>
    <AuthForm
      v-else
      :submit-label="t('auth.registerSubmit')"
      password-autocomplete="new-password"
      :error="error"
      :busy="busy"
      @submit="submit"
    />
    <p class="mt-6 text-center text-sm text-muted">
      {{ t('auth.hasAccount') }}
      <RouterLink to="/login" class="link">{{ t('nav.login') }}</RouterLink>
    </p>
  </div>
</template>
