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

const link = 'rounded px-1 hover:underline'
</script>

<template>
  <a
    href="#main"
    class="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded focus:bg-white focus:px-3 focus:py-2"
  >
    {{ t('app.skip') }}
  </a>
  <header class="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-gray-300 px-4 py-3">
    <RouterLink to="/" class="rounded text-xl font-bold">{{ t('app.name') }}</RouterLink>
    <nav :aria-label="t('app.nav')" class="flex flex-1 flex-wrap gap-4">
      <RouterLink to="/" :class="link">{{ t('nav.home') }}</RouterLink>
      <template v-if="auth.isAuthenticated">
        <RouterLink to="/dashboard" :class="link">{{ t('nav.dashboard') }}</RouterLink>
        <button type="button" :class="link" @click="logout">{{ t('nav.logout') }}</button>
      </template>
      <template v-else>
        <RouterLink to="/login" :class="link">{{ t('nav.login') }}</RouterLink>
        <RouterLink to="/register" :class="link">{{ t('nav.register') }}</RouterLink>
      </template>
    </nav>
    <label class="flex items-center gap-2 text-sm">
      {{ t('app.language') }}
      <select
        :value="locale"
        class="rounded border border-gray-400 px-2 py-1"
        @change="setLocale(($event.target as HTMLSelectElement).value as Locale)"
      >
        <option v-for="l in LOCALES" :key="l" :value="l" :lang="l">
          {{ l === 'fr' ? 'Français' : 'English' }}
        </option>
      </select>
    </label>
  </header>
  <main id="main" ref="main" tabindex="-1" class="mx-auto max-w-3xl p-4 outline-none">
    <RouterView />
  </main>
</template>
