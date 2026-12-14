<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { api } from '@/api'

const { t } = useI18n()
const route = useRoute()
const state = ref<'pending' | 'ok' | 'failed'>('pending')

// Link sent by email: /confirm-email?token=...
onMounted(async () => {
  const token = route.query.token
  if (typeof token !== 'string' || !token) {
    state.value = 'failed'
    return
  }
  try {
    await api.confirmEmail(token)
    state.value = 'ok'
  } catch {
    state.value = 'failed'
  }
})
</script>

<template>
  <div class="card mx-auto max-w-md p-8">
    <h1 class="mb-4 text-2xl font-bold tracking-tight">{{ t('auth.confirmTitle') }}</h1>
    <p role="status">
      <template v-if="state === 'pending'">{{ t('auth.confirming') }}</template>
      <template v-else-if="state === 'ok'">
        {{ t('auth.confirmed') }}
        <RouterLink to="/login" class="link">{{ t('nav.login') }}</RouterLink>
      </template>
      <template v-else>{{ t('auth.confirmFailed') }}</template>
    </p>
  </div>
</template>
