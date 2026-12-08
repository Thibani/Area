import { describe, expect, it } from 'vitest'
import { i18n, setLocale } from '@/i18n'
import en from '@/locales/en.json'
import fr from '@/locales/fr.json'

const keys = (o: object, p = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]))

describe('i18n', () => {
  it('switches language, persists it and updates <html lang>', () => {
    setLocale('fr')
    expect(i18n.global.t('nav.login')).toBe('Connexion')
    expect(localStorage.getItem('locale')).toBe('fr')
    expect(document.documentElement.lang).toBe('fr')
  })

  it('has the same keys in FR and EN', () => {
    expect(keys(fr).sort()).toEqual(keys(en).sort())
  })
})
