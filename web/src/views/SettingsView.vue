<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { api, API_URL, ApiError, errorKey, type Identity } from '@/api'
import { useAuthStore } from '@/stores/auth'

const { t, d } = useI18n()
const auth = useAuthStore()
const router = useRouter()

const email = ref('')
const identities = ref<Identity[] | null>(null)
const error = ref('')
const busy = ref(false)

const google = computed(() => identities.value?.find((i) => i.provider === 'google'))

async function fail(e: unknown) {
  if (e instanceof ApiError && e.status === 401) {
    auth.logout()
    await router.push({ name: 'login', query: { redirect: '/settings' } })
  } else error.value = t(errorKey(e))
}

onMounted(async () => {
  try {
    const [me, list] = await Promise.all([api.me(auth.token!), api.identities(auth.token)])
    email.value = me.email
    identities.value = list
  } catch (e) {
    await fail(e)
  }
})

async function link() {
  error.value = ''
  busy.value = true
  try {
    const { link } = await api.googleLink(auth.token)
    // Google's page, then back to /auth/callback#linked=google
    location.assign(`${API_URL}/auth/google?link=${link}`)
  } catch (e) {
    busy.value = false
    await fail(e)
  }
}

async function unlink() {
  error.value = ''
  busy.value = true
  try {
    await api.unlinkIdentity('google', auth.token)
    identities.value = identities.value!.filter((i) => i.provider !== 'google')
  } catch (e) {
    // 409: Google is the only way into this account (it has no password)
    if (e instanceof ApiError && e.status === 409) error.value = t('settings.lastSignIn')
    else await fail(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <h1 class="mb-8 text-3xl font-bold tracking-tight">{{ t('settings.title') }}</h1>

  <p v-if="error" role="alert" class="alert-error mb-4">{{ error }}</p>

  <section class="card mb-4" aria-labelledby="account-title">
    <h2 id="account-title" class="font-semibold">{{ t('settings.account') }}</h2>
    <p class="mt-1 text-sm text-muted">{{ email }}</p>
  </section>

  <section class="card" aria-labelledby="sign-in-title">
    <h2 id="sign-in-title" class="font-semibold">{{ t('settings.signIn') }}</h2>
    <p v-if="!identities && !error" role="status" class="mt-1 text-sm text-muted">{{ t('dashboard.loading') }}</p>
    <div v-else-if="identities" class="mt-3 flex flex-wrap items-center gap-4">
      <div class="min-w-0 flex-1">
        <p class="font-medium">Google</p>
        <p class="text-sm text-muted">
          {{ google ? t('settings.linkedSince', { date: d(new Date(google.createdAt)) }) : t('settings.notLinked') }}
        </p>
      </div>
      <button v-if="google" type="button" class="btn btn-danger" :disabled="busy" @click="unlink">
        {{ t('settings.unlink') }}
      </button>
      <button v-else type="button" class="btn btn-secondary" :disabled="busy" @click="link">
        {{ t('settings.link') }}
      </button>
    </div>
  </section>
</template>
