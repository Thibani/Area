<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { About, ReactionStep } from '@/api'
import { findNode } from '@/builder'
import ParamFields from './ParamFields.vue'

const props = defineProps<{ about: About; legend: string; refs: string[] }>()
const step = defineModel<ReactionStep>({ required: true })
defineEmits<{ remove: [] }>()
const { t } = useI18n()

const services = computed(() => props.about.server.services.filter((s) => s.reactions.length))
const node = computed(() => findNode(props.about, 'reactions', step.value.service, step.value.reaction))

function pick(e: Event) {
  const [service = '', reaction = ''] = (e.target as HTMLSelectElement).value.split('.')
  step.value.service = service
  step.value.reaction = reaction
  step.value.params = {}
}
</script>

<template>
  <div class="card">
    <fieldset class="min-w-0">
      <legend class="mb-4 flex w-full items-center justify-between gap-3">
        <span class="flex items-center gap-2 font-semibold">
          <span aria-hidden="true" class="grid size-7 place-items-center rounded-full bg-surface-2 text-xs text-muted">↳</span>
          {{ legend }}
        </span>
      </legend>
      <label :for="`${step.id}-node`" class="label">{{ t('builder.reaction') }}</label>
      <select
        :id="`${step.id}-node`"
        :value="step.service ? `${step.service}.${step.reaction}` : ''"
        required
        class="field"
        @change="pick"
      >
        <option value="" disabled>{{ t('builder.choose') }}</option>
        <optgroup v-for="s in services" :key="s.id" :label="s.name">
          <option v-for="r in s.reactions" :key="r.id" :value="`${s.id}.${r.id}`">{{ r.name }}</option>
        </optgroup>
      </select>
      <p v-if="node" class="hint">{{ node.description }}</p>
      <p v-else-if="!services.length" class="hint">{{ t('builder.noReactions') }}</p>
      <ParamFields v-if="node" v-model="step.params" :specs="node.params" :id-prefix="step.id" :refs="refs" />
      <div class="mt-4 flex justify-end">
        <button type="button" class="btn btn-danger" @click="$emit('remove')">
          {{ t('builder.remove', { node: legend }) }}
        </button>
      </div>
    </fieldset>
  </div>
</template>
