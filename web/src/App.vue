<script setup lang="ts">
import { nextTick, useTemplateRef, watch, watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { LOCALES, setLocale, type Locale } from '@/i18n'
import { useAuthStore } from '@/stores/auth'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const main = useTemplateRef('main')

watchEffect(() => {
  document.title = route.meta.title ? `${t(route.meta.title)} · AREA` : 'AREA'
})

// After client-side navigation, move focus to the new page so screen readers announce it
watch(
  () => route.path,
  (_, from) => {
    if (from !== undefined) nextTick(() => main.value?.focus())
  },
)

function logout() {
  auth.logout()
  router.push({ name: 'home' })
}

const link =
  'rounded-lg px-3 py-1.5 text-sm font-medium text-muted hover:bg-surface-2 hover:text-ink aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand'
</script>

<template>
  <a
    href="#main"
    class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-20 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lg"
  >
    {{ t('app.skip') }}
  </a>
  <header class="sticky top-0 z-10 border-b border-line-soft bg-surface/90 backdrop-blur">
    <div class="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
      <RouterLink to="/" class="flex items-center gap-2 rounded-lg text-lg font-bold tracking-tight">
        <span aria-hidden="true" class="grid size-8 place-items-center rounded-lg bg-brand text-sm text-on-brand">A</span>
        {{ t('app.name') }}
      </RouterLink>
      <nav :aria-label="t('app.nav')" class="flex flex-1 flex-wrap items-center gap-1">
        <RouterLink to="/" :class="link">{{ t('nav.home') }}</RouterLink>
        <template v-if="auth.isAuthenticated">
          <RouterLink to="/dashboard" :class="link">{{ t('nav.dashboard') }}</RouterLink>
          <button type="button" :class="link" @click="logout">{{ t('nav.logout') }}</button>
        </template>
        <template v-else>
          <RouterLink to="/login" :class="link">{{ t('nav.login') }}</RouterLink>
          <RouterLink to="/register" class="btn btn-primary ml-1 py-1.5 text-sm">{{ t('nav.register') }}</RouterLink>
        </template>
      </nav>
      <label class="flex items-center gap-2 text-sm text-muted">
        {{ t('app.language') }}
        <select
          :value="locale"
          class="rounded-lg border border-line bg-surface px-2 py-1 text-ink"
          @change="setLocale(($event.target as HTMLSelectElement).value as Locale)"
        >
          <option v-for="l in LOCALES" :key="l" :value="l" :lang="l">
            {{ l === 'fr' ? 'Français' : 'English' }}
          </option>
        </select>
      </label>
    </div>
  </header>
  <main id="main" ref="main" tabindex="-1" class="mx-auto w-full max-w-5xl px-4 py-10 outline-none sm:px-6">
    <RouterView />
  </main>
</template>
