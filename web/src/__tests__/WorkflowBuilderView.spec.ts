import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { i18n, setLocale } from '@/i18n'
import router from '@/router'
import WorkflowBuilderView from '@/views/WorkflowBuilderView.vue'

const node = (id: string, params: object[], keys: string[]) => ({
  id,
  name: id,
  description: `${id} description`,
  params,
  publishes: keys.map((name) => ({ name, type: 'string', description: '' })),
})
const about = {
  version: 1,
  server: {
    current_time: 0,
    services: [
      {
        id: 'timer', name: 'Timer', description: '', auth: 'none', reactions: [],
        actions: [node('every_minutes', [{ name: 'minutes', type: 'number', description: 'Interval', required: true }], ['fired_at'])],
      },
      {
        id: 'chat', name: 'Chat', description: '', auth: 'none', actions: [],
        reactions: [node('send', [{ name: 'text', type: 'string', description: 'Message', required: true }], ['message_id'])],
      },
    ],
  },
}

/** Fake server: /about.json, and POST /workflows answering with `save` */
function serve(save: { status: number; body: unknown }) {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>((url) =>
    Promise.resolve(
      url.endsWith('/about.json')
        ? new Response(JSON.stringify(about), { status: 200 })
        : new Response(JSON.stringify(save.body), { status: save.status }),
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function mountBuilder() {
  setLocale('en')
  const wrapper = mount(WorkflowBuilderView, { global: { plugins: [createPinia(), router, i18n] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

describe('WorkflowBuilderView', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('builds trigger + reaction from /about.json and sends the ADR-0003 format', async () => {
    const fetchMock = serve({ status: 201, body: { id: 'w1' } })
    const w = await mountBuilder()

    await w.get('#workflow-name').setValue('Hourly ping')
    await w.get('#trigger-node').setValue('timer.every_minutes')
    await w.get('#trigger-minutes').setValue('60')
    await w.get('button[type=button]').trigger('click') // Add a reaction
    await w.get('#step_1-node').setValue('chat.send')
    // The reaction can insert the value published by the trigger
    const insert = w.get('select[aria-label="Insert a value into text…"]')
    expect(insert.findAll('option').map((o) => o.text())).toContain('{{trigger.fired_at}}')
    await insert.setValue('{{trigger.fired_at}}')
    await w.get('form').trigger('submit')
    await flushPromises()

    const [url, init = {}] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1]!
    expect(url).toMatch(/\/workflows$/)
    expect(JSON.parse(init.body as string)).toEqual({
      name: 'Hourly ping',
      definition: {
        trigger: { id: 'trigger', service: 'timer', action: 'every_minutes', params: { minutes: 60 } },
        steps: [{ kind: 'reaction', id: 'step_1', service: 'chat', reaction: 'send', params: { text: '{{trigger.fired_at}}' } }],
      },
    })
    expect(w.text()).toContain('Workflow saved.')
  })

  it('shows every validation error returned by the server', async () => {
    serve({ status: 400, body: { message: ['steps: must be a non-empty array'], statusCode: 400 } })
    const w = await mountBuilder()
    await w.get('#workflow-name').setValue('Empty')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.get('[role=alert]').text()).toContain('steps: must be a non-empty array')
  })

  it('says when the server cannot save workflows yet', async () => {
    serve({ status: 404, body: { message: 'Cannot POST /workflows' } })
    const w = await mountBuilder()
    await w.get('#workflow-name').setValue('Later')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.get('[role=alert]').text()).toBe(i18n.global.t('builder.saveUnavailable'))
  })
})
