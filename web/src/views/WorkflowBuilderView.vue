<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import ParamFields from '@/components/ParamFields.vue'
import ReactionEditor from '@/components/ReactionEditor.vue'
import {
  api,
  ApiError,
  CONDITION_OPS,
  errorKey,
  type About,
  type ConditionStep,
  type WorkflowDefinition,
} from '@/api'
import { findNode, freshId, newReaction, refsBefore, toDefinition } from '@/builder'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const about = ref<About>()
const loadError = ref<string>()
const name = ref('')
const def = reactive<WorkflowDefinition>({
  trigger: { id: 'trigger', service: '', action: '', params: {} },
  steps: [],
})
const errors = ref<string[]>([])
const saved = ref(false)
const busy = ref(false)

onMounted(async () => {
  try {
    about.value = await api.about()
  } catch (e) {
    loadError.value = errorKey(e)
  }
})

const triggerServices = computed(() => about.value?.server.services.filter((s) => s.actions.length) ?? [])
const triggerNode = computed(() => findNode(about.value, 'actions', def.trigger.service, def.trigger.action))
const conditionIndex = computed(() => def.steps.findIndex((s) => s.kind === 'condition'))
const condition = computed(() => def.steps[conditionIndex.value] as ConditionStep | undefined)

function pickTrigger(e: Event) {
  const [service = '', action = ''] = (e.target as HTMLSelectElement).value.split('.')
  Object.assign(def.trigger, { service, action, params: {} })
}

/** Adds a node and moves the focus to its first field, so keyboard users land on it */
async function focusNew(id: string) {
  await nextTick()
  document.getElementById(`${id}-node`)?.focus()
}

function addReaction() {
  const r = newReaction(freshId(def))
  // The condition always stays last (ADR-0003): new reactions go before it
  def.steps.splice(condition.value ? conditionIndex.value : def.steps.length, 0, r)
  void focusNew(r.id)
}

function addCondition() {
  const id = freshId(def)
  // oxlint-disable-next-line unicorn/no-thenable -- `then` is the condition's branch (ADR-0003), an array, not a promise method
  const cond: ConditionStep = { kind: 'condition', id, left: '', op: 'equals', right: '', then: [], else: [] }
  cond.then.push(newReaction(freshId({ ...def, steps: [...def.steps, cond] })))
  def.steps.push(cond)
  void focusNew(`${id}`)
}

function addToBranch(branch: 'then' | 'else') {
  const r = newReaction(freshId(def))
  condition.value![branch].push(r)
  void focusNew(r.id)
}

async function save() {
  errors.value = []
  saved.value = false
  if (!name.value.trim()) {
    errors.value = [t('builder.nameRequired')]
    return
  }
  busy.value = true
  try {
    await api.createWorkflow({ name: name.value.trim(), definition: toDefinition(def) }, auth.token)
    saved.value = true
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      // Session expired: log in again, then come back here
      auth.logout()
      await router.push({ name: 'login', query: { redirect: route.fullPath } })
    } else if (e instanceof ApiError && e.status === 400 && e.details.length) {
      errors.value = e.details
    } else if (e instanceof ApiError && e.status === 404) {
      errors.value = [t('builder.saveUnavailable')]
    } else {
      errors.value = [t(errorKey(e))]
    }
  } finally {
    busy.value = false
  }
}

</script>

<template>
  <div class="mx-auto max-w-3xl">
    <header class="mb-8">
      <h1 class="text-3xl font-bold tracking-tight">{{ t('builder.title') }}</h1>
      <p class="mt-2 text-muted">{{ t('builder.lede') }}</p>
    </header>

    <p v-if="loadError" role="alert" class="alert-error">{{ t(loadError) }}</p>
    <p v-else-if="!about" role="status" class="text-muted">{{ t('builder.loading') }}</p>

    <form v-else novalidate @submit.prevent="save">
      <div class="card">
        <label for="workflow-name" class="label">{{ t('builder.name') }}</label>
        <input id="workflow-name" v-model="name" type="text" required maxlength="100" class="field" />
      </div>

      <div aria-hidden="true" class="ml-9 h-6 w-px bg-line"></div>

      <div class="card border-brand/40">
        <fieldset class="min-w-0">
          <legend class="mb-4 flex items-center gap-2 font-semibold">
            <span aria-hidden="true" class="grid size-7 place-items-center rounded-full bg-brand text-xs text-on-brand">⚡</span>
            {{ t('builder.trigger') }}
          </legend>
          <label for="trigger-node" class="label">{{ t('builder.action') }}</label>
          <select
            id="trigger-node"
            :value="def.trigger.service ? `${def.trigger.service}.${def.trigger.action}` : ''"
            required
            class="field"
            @change="pickTrigger"
          >
            <option value="" disabled>{{ t('builder.choose') }}</option>
            <optgroup v-for="s in triggerServices" :key="s.id" :label="s.name">
              <option v-for="a in s.actions" :key="a.id" :value="`${s.id}.${a.id}`">{{ a.name }}</option>
            </optgroup>
          </select>
          <p v-if="triggerNode" class="hint">{{ triggerNode.description }}</p>
          <ParamFields
            v-if="triggerNode"
            v-model="def.trigger.params"
            :specs="triggerNode.params"
            id-prefix="trigger"
            :refs="[]"
          />
        </fieldset>
      </div>

      <template v-for="(s, i) in def.steps" :key="s.id">
        <div aria-hidden="true" class="ml-9 h-6 w-px bg-line"></div>
        <ReactionEditor
          v-if="s.kind === 'reaction'"
          :model-value="s"
          :about="about"
          :legend="t('builder.step', { n: i + 1 })"
          :refs="refsBefore(about, def, { step: i })"
          @remove="def.steps.splice(i, 1)"
        />
        <div v-else class="card border-2 border-brand/50">
          <fieldset class="min-w-0">
            <legend class="mb-4 flex items-center gap-2 font-semibold">
              <span aria-hidden="true" class="grid size-7 place-items-center rounded-full bg-brand-soft text-xs text-brand">?</span>
              {{ t('builder.condition') }}
            </legend>
            <div class="grid gap-4 sm:grid-cols-3">
              <div>
                <label :for="`${s.id}-node`" class="label">{{ t('builder.left') }}</label>
                <input :id="`${s.id}-node`" v-model="s.left" type="text" class="field font-mono" />
              </div>
              <div>
                <label :for="`${s.id}-op`" class="label">{{ t('builder.op') }}</label>
                <select :id="`${s.id}-op`" v-model="s.op" class="field">
                  <option v-for="op in CONDITION_OPS" :key="op" :value="op">{{ t(`builder.ops.${op}`) }}</option>
                </select>
              </div>
              <div>
                <label :for="`${s.id}-right`" class="label">{{ t('builder.right') }}</label>
                <input :id="`${s.id}-right`" v-model="s.right" type="text" class="field font-mono" />
              </div>
            </div>
            <p class="hint mt-3">
              {{ t('builder.conditionHint') }}
              <code
                v-for="r in refsBefore(about, def, { step: i })"
                :key="r"
                class="mr-1.5 rounded bg-surface-2 px-1.5 py-0.5 text-xs text-ink"
                >{{ r }}</code
              >
            </p>

            <div class="mt-6 grid gap-4 lg:grid-cols-2">
              <section
                v-for="branch in ['then', 'else'] as const"
                :key="branch"
                :aria-labelledby="`${s.id}-${branch}`"
                class="space-y-4 rounded-xl bg-surface-2 p-4"
              >
                <h2
                  :id="`${s.id}-${branch}`"
                  class="inline-block rounded-full px-3 py-1 text-sm font-semibold"
                  :class="branch === 'then' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'"
                >
                  {{ t(`builder.${branch}`) }}
                </h2>
                <ReactionEditor
                  v-for="(r, j) in s[branch]"
                  :key="r.id"
                  :model-value="r"
                  :about="about"
                  :legend="t(`builder.${branch}Step`, { n: j + 1 })"
                  :refs="refsBefore(about, def, { step: i, branch, index: j })"
                  @remove="s[branch].splice(j, 1)"
                />
                <button type="button" class="btn btn-secondary w-full border-dashed" @click="addToBranch(branch)">
                  + {{ t(`builder.add${branch === 'then' ? 'Then' : 'Else'}`) }}
                </button>
              </section>
            </div>
            <div class="mt-4 flex justify-end">
              <button type="button" class="btn btn-danger" @click="def.steps.splice(i, 1)">
                {{ t('builder.remove', { node: t('builder.condition') }) }}
              </button>
            </div>
          </fieldset>
        </div>
      </template>

      <div aria-hidden="true" class="ml-9 h-6 w-px bg-line"></div>
      <div class="flex flex-wrap gap-3">
        <button type="button" class="btn btn-secondary border-dashed" @click="addReaction">
          + {{ t('builder.addReaction') }}
        </button>
        <button v-if="!condition" type="button" class="btn btn-secondary border-dashed" @click="addCondition">
          + {{ t('builder.addCondition') }}
        </button>
      </div>

      <div class="mt-8 space-y-4">
        <div v-if="errors.length" role="alert" class="alert-error">
          <ul class="list-inside list-disc space-y-1 font-mono text-sm">
            <li v-for="e in errors" :key="e">{{ e }}</li>
          </ul>
        </div>
        <p v-if="saved" role="status" class="alert-success">{{ t('builder.saved') }}</p>

        <div class="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-soft bg-surface/95 p-3 shadow-lg backdrop-blur">
          <details class="text-sm">
            <summary class="cursor-pointer rounded px-2 py-1 font-medium text-muted hover:text-ink">
              {{ t('builder.json') }}
            </summary>
            <pre class="mt-2 max-h-80 max-w-[min(42rem,85vw)] overflow-auto rounded-lg bg-surface-2 p-3 font-mono text-xs">{{
              JSON.stringify(toDefinition(def), null, 2)
            }}</pre>
          </details>
          <button type="submit" :disabled="busy" class="btn btn-primary">{{ t('builder.save') }}</button>
        </div>
      </div>
    </form>
  </div>
</template>
