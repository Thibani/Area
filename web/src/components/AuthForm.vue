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
const field = 'mt-1 block w-full rounded border border-gray-500 px-3 py-2'
</script>

<template>
  <form class="space-y-4" novalidate @submit.prevent="emit('submit', { email, password })">
    <p v-if="error" role="alert" class="rounded border border-red-700 bg-red-50 p-3 text-red-800">
      {{ t(error) }}
    </p>
    <div>
      <label for="email" class="font-medium">{{ t('auth.email') }}</label>
      <input id="email" v-model="email" type="email" autocomplete="email" required :class="field" />
    </div>
    <div>
      <label for="password" class="font-medium">{{ t('auth.password') }}</label>
      <input
        id="password"
        v-model="password"
        type="password"
        :autocomplete="passwordAutocomplete"
        minlength="8"
        required
        aria-describedby="password-hint"
        :class="field"
      />
      <p id="password-hint" class="mt-1 text-sm text-gray-700">{{ t('auth.passwordHint') }}</p>
    </div>
    <button
      type="submit"
      :disabled="busy"
      class="w-full rounded bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
    >
      {{ submitLabel }}
    </button>
    <p class="text-center text-sm text-gray-700">{{ t('auth.or') }}</p>
    <!-- OAuth redirect handled by the server (#11 follow-up) -->
    <a
      :href="`${API_URL}/auth/google`"
      class="block w-full rounded border border-gray-500 px-4 py-2 text-center font-medium hover:bg-gray-100"
    >
      {{ t('auth.google') }}
    </a>
  </form>
</template>
