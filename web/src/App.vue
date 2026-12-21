<script setup lang="ts">
import { nextTick, useTemplateRef, watch, watchEffect } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { LOCALES, setLocale, type Locale } from '@/i18n'
import { useAuthStore } from '@/stores/auth'
import { SCHEMES, scheme, setScheme } from '@/theme'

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

const LOCALE_NAMES: Record<Locale, string> = { fr: 'Français', en: 'English' }

// One option of the header pills (theme, language): a visually hidden radio inside its label
const segment =
  'grid h-8 min-w-8 cursor-pointer place-items-center rounded-full border border-transparent px-2 text-xs font-semibold text-muted hover:text-ink has-checked:border-line-soft has-checked:bg-surface has-checked:text-brand has-checked:shadow-sm has-focus-visible:outline-3 has-focus-visible:outline-brand'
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
          <RouterLink to="/services" :class="link">{{ t('nav.services') }}</RouterLink>
          <RouterLink to="/settings" :class="link">{{ t('nav.settings') }}</RouterLink>
          <button type="button" :class="link" @click="logout">{{ t('nav.logout') }}</button>
        </template>
        <template v-else>
          <RouterLink to="/login" :class="link">{{ t('nav.login') }}</RouterLink>
          <RouterLink to="/register" class="btn btn-primary ml-1 py-1.5 text-sm">{{ t('nav.register') }}</RouterLink>
        </template>
      </nav>
      <div class="flex items-center gap-2">
        <fieldset class="flex rounded-full border border-line-soft bg-surface-2 p-0.5">
          <legend class="sr-only">{{ t('app.theme') }}</legend>
          <label v-for="th in SCHEMES" :key="th" :title="t(`app.themes.${th}`)" :class="segment">
            <input
              type="radio"
              name="theme"
              :value="th"
              :checked="scheme === th"
              class="sr-only"
              @change="setScheme(th)"
            />
            <span class="sr-only">{{ t(`app.themes.${th}`) }}</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              class="size-4"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <template v-if="th === 'light'">
                <circle cx="12" cy="12" r="4" />
                <path
                  d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
                />
              </template>
              <path v-else d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
            </svg>
          </label>
        </fieldset>
        <fieldset class="flex rounded-full border border-line-soft bg-surface-2 p-0.5">
          <legend class="sr-only">{{ t('app.language') }}</legend>
          <label v-for="l in LOCALES" :key="l" :lang="l" :title="LOCALE_NAMES[l]" :class="segment">
            <input
              type="radio"
              name="locale"
              :value="l"
              :checked="locale === l"
              class="sr-only"
              @change="setLocale(l)"
            />
            <span class="sr-only">{{ LOCALE_NAMES[l] }}</span>
            <span aria-hidden="true">{{ l.toUpperCase() }}</span>
          </label>
        </fieldset>
      </div>
    </div>
  </header>
  <main
    id="main"
    ref="main"
    tabindex="-1"
    class="mx-auto w-full max-w-5xl px-4 py-10 outline-none sm:px-6"
  >
    <RouterView />
  </main>
</template>
