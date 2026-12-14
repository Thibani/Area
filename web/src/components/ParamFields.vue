<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ParamSpec, Value } from '@/api'

const props = defineProps<{
  specs: ParamSpec[]
  /** Unique prefix for the field ids of this node */
  idPrefix: string
  /** `{{id.key}}` references the fields may use */
  refs: string[]
}>()
const params = defineModel<Record<string, Value>>({ required: true })
const { t } = useI18n()

const fieldId = (p: ParamSpec) => `${props.idPrefix}-${p.name}`

function set(p: ParamSpec, e: Event) {
  const el = e.target as HTMLInputElement
  if (p.type === 'boolean') params.value[p.name] = el.checked
  else if (p.type === 'number') params.value[p.name] = el.value === '' ? '' : Number(el.value)
  else params.value[p.name] = el.value
}

function insert(p: ParamSpec, e: Event) {
  const select = e.target as HTMLSelectElement
  if (!select.value) return
  params.value[p.name] = `${params.value[p.name] ?? ''}${select.value}`
  select.value = ''
  document.getElementById(fieldId(p))?.focus()
}
</script>

<template>
  <div v-for="p in specs" :key="p.name" class="mt-4">
    <label v-if="p.type === 'boolean'" class="flex items-center gap-2 text-sm font-semibold">
      <input
        :id="fieldId(p)"
        type="checkbox"
        :checked="params[p.name] === true"
        :aria-describedby="`${fieldId(p)}-hint`"
        @change="set(p, $event)"
      />
      {{ p.name }}
    </label>
    <template v-else>
      <label :for="fieldId(p)" class="label font-mono">
        {{ p.name }}<span v-if="p.required" aria-hidden="true" class="text-danger"> *</span>
      </label>
      <input
        :id="fieldId(p)"
        :type="p.type === 'number' ? 'number' : 'text'"
        :value="params[p.name] ?? ''"
        :required="p.required"
        :aria-describedby="`${fieldId(p)}-hint`"
        class="field"
        @input="set(p, $event)"
      />
    </template>
    <p :id="`${fieldId(p)}-hint`" class="hint">{{ p.description }}</p>
    <!-- Values published by earlier nodes, inserted as {{id.key}} -->
    <select
      v-if="p.type === 'string' && refs.length"
      :aria-label="t('builder.insertValue', { param: p.name })"
      class="mt-2 block max-w-full rounded-md border border-line bg-surface-2 px-2 py-1 font-mono text-xs text-ink"
      @change="insert(p, $event)"
    >
      <option value="">{{ t('builder.insertValue', { param: p.name }) }}</option>
      <option v-for="r in refs" :key="r" :value="r">{{ r }}</option>
    </select>
  </div>
</template>
