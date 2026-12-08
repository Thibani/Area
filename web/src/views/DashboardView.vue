<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <h1 class="mb-6 text-2xl font-bold">{{ t('dashboard.title') }}</h1>
  <p class="text-gray-700">{{ t('dashboard.empty') }}</p>
</template>
