<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const auth = useAuthStore()
</script>

<template>
  <h1 class="mb-3 text-3xl font-bold">{{ t('home.title') }}</h1>
  <p class="mb-6 text-lg text-gray-700">{{ t('home.lede') }}</p>
  <RouterLink
    v-if="!auth.isAuthenticated"
    to="/register"
    class="inline-block rounded bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800"
  >
    {{ t('home.cta') }}
  </RouterLink>
</template>
