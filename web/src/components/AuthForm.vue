<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { API_URL, type Credentials } from '@/api'

defineProps<{
  submitLabel: string
  /** 'current-password' on login, 'new-password' on register */
  passwordAutocomplete: 'current-password' | 'new-password'
  /** i18n key of the error to show, if any */
  error?: string
  busy?: boolean
}>()
const emit = defineEmits<{ submit: [Credentials] }>()
const { t } = useI18n()

const email = ref('')
const password = ref('')
</script>

<template>
  <form class="space-y-5" novalidate @submit.prevent="emit('submit', { email, password })">
    <p v-if="error" role="alert" class="alert-error">
      {{ t(error) }}
    </p>
    <div>
      <label for="email" class="label">{{ t('auth.email') }}</label>
      <input id="email" v-model="email" type="email" autocomplete="email" required class="field" />
    </div>
    <div>
      <label for="password" class="label">{{ t('auth.password') }}</label>
      <input
        id="password"
        v-model="password"
        type="password"
        :autocomplete="passwordAutocomplete"
        minlength="8"
        required
        aria-describedby="password-hint"
        class="field"
      />
      <p id="password-hint" class="hint">{{ t('auth.passwordHint') }}</p>
    </div>
    <button
      type="submit"
      :disabled="busy"
      class="btn btn-primary w-full"
    >
      {{ submitLabel }}
    </button>
    <p class="flex items-center gap-3 text-sm text-muted">
      <span class="h-px flex-1 bg-line-soft" aria-hidden="true"></span>{{ t('auth.or') }}<span class="h-px flex-1 bg-line-soft" aria-hidden="true"></span>
    </p>
    <!-- OAuth redirect handled by the server (#11 follow-up) -->
    <a
      :href="`${API_URL}/auth/google`"
      class="btn btn-secondary w-full"
    >
      {{ t('auth.google') }}
    </a>
  </form>
</template>
