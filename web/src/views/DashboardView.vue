<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { api, ApiError, errorKey, type About, type Workflow } from '@/api'
import { findNode } from '@/builder'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const auth = useAuthStore()
const router = useRouter()

const workflows = ref<Workflow[] | null>(null)
const about = ref<About | null>(null)
const error = ref('')

async function fail(e: unknown) {
  if (e instanceof ApiError && e.status === 401) {
    // Session expired: log in again, then come back here
    auth.logout()
    await router.push({ name: 'login', query: { redirect: '/dashboard' } })
  } else error.value = t(errorKey(e))
}

onMounted(async () => {
  try {
    workflows.value = await api.listWorkflows(auth.token)
    // Only for readable trigger names: ids are shown if it fails
    about.value = await api.about().catch(() => null)
  } catch (e) {
    await fail(e)
  }
})

const triggerName = (w: Workflow) => {
  const { service, action } = w.definition.trigger
  return about.value ? (findNode(about.value, 'actions', service, action)?.name ?? `${service}.${action}`) : `${service}.${action}`
}

const reactionCount = (w: Workflow) =>
  w.definition.steps.reduce((n, s) => n + (s.kind === 'reaction' ? 1 : s.then.length + s.else.length), 0)

async function toggle(w: Workflow) {
  error.value = ''
  const enabled = !w.enabled
  w.enabled = enabled
  try {
    await api.updateWorkflow(w.id, { enabled }, auth.token)
  } catch (e) {
    w.enabled = !enabled
    await fail(e)
  }
}

async function remove(w: Workflow) {
  if (!window.confirm(t('dashboard.confirmDelete', { name: w.name }))) return
  error.value = ''
  try {
    await api.deleteWorkflow(w.id, auth.token)
    workflows.value = workflows.value!.filter((x) => x.id !== w.id)
  } catch (e) {
    await fail(e)
  }
}
</script>

<template>
  <div class="mb-8 flex flex-wrap items-center justify-between gap-4">
    <h1 class="text-3xl font-bold tracking-tight">{{ t('dashboard.title') }}</h1>
    <RouterLink to="/workflows/new" class="btn btn-primary">{{ t('dashboard.create') }}</RouterLink>
  </div>

  <p v-if="error" role="alert" class="alert-error mb-4">{{ error }}</p>

  <p v-if="!workflows && !error" role="status" class="text-muted">{{ t('dashboard.loading') }}</p>
  <div v-else-if="workflows && !workflows.length" class="card flex flex-col items-center border-dashed py-14 text-center">
    <span aria-hidden="true" class="grid size-12 place-items-center rounded-full bg-brand-soft text-2xl text-brand">+</span>
    <p class="mt-4 font-semibold">{{ t('dashboard.empty') }}</p>
    <p class="mt-1 max-w-sm text-sm text-muted">{{ t('dashboard.emptyHint') }}</p>
  </div>
  <ul v-else-if="workflows" class="space-y-3">
    <li v-for="w in workflows" :key="w.id" class="card flex flex-wrap items-center gap-4">
      <div class="min-w-0 flex-1">
        <h2 class="truncate font-semibold" :class="{ 'text-muted': !w.enabled }">{{ w.name }}</h2>
        <p class="mt-0.5 text-sm text-muted">
          {{ t('dashboard.trigger', { node: triggerName(w) }) }} ·
          {{ t('dashboard.steps', { n: reactionCount(w) }, reactionCount(w)) }}
        </p>
      </div>
      <label class="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          role="switch"
          :checked="w.enabled"
          :aria-label="t('dashboard.toggle', { name: w.name })"
          class="size-4"
          @change="toggle(w)"
        />
        {{ t('dashboard.enabled') }}
      </label>
      <button type="button" class="btn btn-danger" :aria-label="t('dashboard.delete', { name: w.name })" @click="remove(w)">
        {{ t('dashboard.deleteShort') }}
      </button>
    </li>
  </ul>
</template>
