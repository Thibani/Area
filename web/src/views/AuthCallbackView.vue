<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const failed = ref(false)

onMounted(() => {
  const token = new URLSearchParams(location.hash.slice(1)).get('token')
  if (token) {
    auth.setToken(token)
    router.replace('/dashboard')
  } else {
    failed.value = true
  }
})
</script>

<template>
  <div class="card mx-auto max-w-md p-8">
    <p v-if="failed" role="alert" class="alert-error">
      {{ t('auth.googleFailed') }}
      <RouterLink to="/login" class="link">{{ t('nav.login') }}</RouterLink>
    </p>
    <p v-else role="status">{{ t('auth.signingIn') }}</p>
  </div>
</template>