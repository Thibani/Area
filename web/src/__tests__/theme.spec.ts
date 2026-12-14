import { beforeAll, describe, expect, it, vi } from 'vitest'

let mod: typeof import('@/theme')
const meta = () => document.querySelector('meta[name="color-scheme"]')!.getAttribute('content')

describe('theme', () => {
  beforeAll(async () => {
    // jsdom has no matchMedia: pretend the system is dark
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {} }))
    document.head.innerHTML = '<meta name="color-scheme" content="light dark">'
    mod = await import('@/theme')
  })

  it('starts on what the system uses', () => {
    expect(mod.scheme.value).toBe('dark')
  })

  it('remembers a pick that differs from the system', () => {
    mod.setScheme('light')
    expect(mod.scheme.value).toBe('light')
    expect(meta()).toBe('light')
    expect(localStorage.getItem('color-scheme')).toBe('light')
  })

  it('picking what the system uses goes back to following the system', () => {
    mod.setScheme('dark')
    expect(mod.scheme.value).toBe('dark')
    expect(meta()).toBe('light dark')
    expect(localStorage.getItem('color-scheme')).toBeNull()
  })
})
