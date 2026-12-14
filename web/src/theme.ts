import { computed, ref } from 'vue'

export const SCHEMES = ['light', 'dark'] as const
export type Scheme = (typeof SCHEMES)[number]
const STORAGE_KEY = 'color-scheme'

const meta = () => document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
const read = meta()?.content

/** The user's override, or null to follow the system (the inline script in index.html already applied it). */
const override = ref<Scheme | null>(read === 'light' || read === 'dark' ? read : null)

const media = window.matchMedia('(prefers-color-scheme: dark)')
const system = ref<Scheme>(media.matches ? 'dark' : 'light')
media.addEventListener('change', (e) => (system.value = e.matches ? 'dark' : 'light'))

/** The scheme on screen: the override if any, else what the system prefers. */
export const scheme = computed(() => override.value ?? system.value)

export function setScheme(target: Scheme) {
  // Picking what the system already uses undoes the override, so the page follows the system again.
  // Checked only now, never later: an override the system happens to match afterwards is kept.
  override.value = target === system.value ? null : target
  meta()?.setAttribute('content', override.value ?? 'light dark')
  try {
    if (override.value) localStorage.setItem(STORAGE_KEY, override.value)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage blocked: the scheme still applies to this page, it just won't be remembered
  }
}
