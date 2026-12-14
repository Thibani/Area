<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <div class="mb-8 flex flex-wrap items-center justify-between gap-4">
    <h1 class="text-3xl font-bold tracking-tight">{{ t('dashboard.title') }}</h1>
    <RouterLink to="/workflows/new" class="btn btn-primary">{{ t('dashboard.create') }}</RouterLink>
  </div>
  <div class="card flex flex-col items-center border-dashed py-14 text-center">
    <span aria-hidden="true" class="grid size-12 place-items-center rounded-full bg-brand-soft text-2xl text-brand">+</span>
    <p class="mt-4 font-semibold">{{ t('dashboard.empty') }}</p>
    <p class="mt-1 max-w-sm text-sm text-muted">{{ t('dashboard.emptyHint') }}</p>
  </div>
</template>
