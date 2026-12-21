<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { api, ApiError, errorKey, type ServiceInfo, type Subscription } from '@/api'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const services = ref<ServiceInfo[] | null>(null)
const subscriptions = ref<Subscription[]>([])
// Result of the last connect/disconnect, announced to screen readers
const notice = ref('')
const error = ref('')
const busy = ref('')

const subscription = (s: ServiceInfo) => subscriptions.value.find((x) => x.service === s.id)
const name = (id: string) => services.value?.find((s) => s.id === id)?.name ?? id

async function fail(e: unknown) {
  if (e instanceof ApiError && e.status === 401) {
    auth.logout()
    await router.push({ name: 'login', query: { redirect: '/services' } })
  } else if (e instanceof ApiError && e.status === 503) error.value = t('services.notConfigured')
  else error.value = t(errorKey(e))
}

onMounted(async () => {
  try {
    const [about, list] = await Promise.all([api.about(), api.subscriptions(auth.token)])
    services.value = about.server.services
    subscriptions.value = list
  } catch (e) {
    await fail(e)
  }
  // Back from the provider: /services?connected=<id> or ?error=<message> (server subscriptions.controller)
  const { connected, error: failed } = route.query
  if (typeof connected === 'string') notice.value = t('services.connected', { name: name(connected) })
  if (typeof failed === 'string') error.value = t('services.connectFailed', { reason: failed })
  if (connected || failed) await router.replace({ query: {} })
})

async function connect(s: ServiceInfo) {
  error.value = notice.value = ''
  busy.value = s.id
  try {
    const { url } = await api.connectService(s.id, auth.token)
    location.assign(url)
  } catch (e) {
    busy.value = ''
    await fail(e)
  }
}

async function disconnect(s: ServiceInfo) {
  error.value = notice.value = ''
  busy.value = s.id
  try {
    await api.disconnectService(s.id, auth.token)
    subscriptions.value = subscriptions.value.filter((x) => x.service !== s.id)
    notice.value = t('services.disconnected', { name: s.name })
  } catch (e) {
    await fail(e)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <h1 class="mb-2 text-3xl font-bold tracking-tight">{{ t('services.title') }}</h1>
  <p class="mb-8 text-muted">{{ t('services.intro') }}</p>

  <p role="status" class="mb-4" :class="{ 'sr-only': !notice }">{{ notice }}</p>
  <p v-if="error" role="alert" class="alert-error mb-4">{{ error }}</p>

  <p v-if="!services && !error" role="status" class="text-muted">{{ t('dashboard.loading') }}</p>
  <ul v-else-if="services" class="space-y-3">
    <li v-for="s in services" :key="s.id" class="card flex flex-wrap items-center gap-4">
      <div class="min-w-0 flex-1">
        <h2 class="font-semibold">{{ s.name }}</h2>
        <p class="mt-0.5 text-sm text-muted">{{ s.description }}</p>
      </div>
      <p v-if="s.auth === 'none'" class="text-sm text-muted">{{ t('services.noAccount') }}</p>
      <template v-else>
        <p class="text-sm font-medium">
          {{
            !subscription(s)
              ? t('services.status.none')
              : subscription(s)!.status === 'expired'
                ? t('services.status.expired')
                : t('services.status.active')
          }}
        </p>
        <button
          v-if="!subscription(s) || subscription(s)!.status === 'expired'"
          type="button"
          class="btn btn-primary"
          :disabled="busy === s.id"
          :aria-label="t(subscription(s) ? 'services.reconnectLabel' : 'services.connectLabel', { name: s.name })"
          @click="connect(s)"
        >
          {{ t(subscription(s) ? 'services.reconnect' : 'services.connect') }}
        </button>
        <button
          v-if="subscription(s)"
          type="button"
          class="btn btn-danger"
          :disabled="busy === s.id"
          :aria-label="t('services.disconnectLabel', { name: s.name })"
          @click="disconnect(s)"
        >
          {{ t('services.disconnect') }}
        </button>
      </template>
    </li>
  </ul>
</template>
