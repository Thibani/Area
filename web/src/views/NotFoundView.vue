<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <div class="py-16 text-center">
    <p aria-hidden="true" class="text-6xl font-bold text-brand">404</p>
    <h1 class="mt-4 mb-6 text-2xl font-bold tracking-tight">{{ t('notFound.title') }}</h1>
    <RouterLink to="/" class="btn btn-primary">{{ t('notFound.back') }}</RouterLink>
  </div>
</template>
