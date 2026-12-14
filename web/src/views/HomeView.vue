<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const auth = useAuthStore()
const steps = ['connect', 'build', 'relax'] as const
</script>

<template>
  <section class="py-8 text-center sm:py-14">
    <p class="mb-4 inline-block rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">
      {{ t('home.badge') }}
    </p>
    <h1 class="mx-auto max-w-2xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">{{ t('home.title') }}</h1>
    <p class="mx-auto mt-5 max-w-xl text-lg text-pretty text-muted">{{ t('home.lede') }}</p>
    <div class="mt-8 flex flex-wrap justify-center gap-3">
      <RouterLink v-if="auth.isAuthenticated" to="/workflows/new" class="btn btn-primary px-5 py-2.5">
        {{ t('dashboard.create') }}
      </RouterLink>
      <template v-else>
        <RouterLink to="/register" class="btn btn-primary px-5 py-2.5">{{ t('home.cta') }}</RouterLink>
        <RouterLink to="/login" class="btn btn-secondary px-5 py-2.5">{{ t('nav.login') }}</RouterLink>
      </template>
    </div>
  </section>

  <section aria-labelledby="how" class="mt-6">
    <h2 id="how" class="sr-only">{{ t('home.howTitle') }}</h2>
    <ol class="grid gap-4 sm:grid-cols-3">
      <li v-for="(s, i) in steps" :key="s" class="card">
        <span aria-hidden="true" class="grid size-9 place-items-center rounded-full bg-brand-soft font-bold text-brand">
          {{ i + 1 }}
        </span>
        <h3 class="mt-4 font-semibold">{{ t(`home.steps.${s}.title`) }}</h3>
        <p class="mt-1 text-sm text-muted">{{ t(`home.steps.${s}.text`) }}</p>
      </li>
    </ol>
  </section>
</template>
