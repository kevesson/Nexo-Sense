import { afterEach, expect, test } from 'vitest'
import { setLanguage, t } from './i18n'
import { translations } from './translations'

afterEach(() => {
  setLanguage('pt')
})

test('todas as traduções mantêm os espaços de valores do original', () => {
  const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
  for (const [key, list] of Object.entries(translations)) {
    for (const text of list) {
      expect(text.trim(), key).not.toBe('')
      expect(slots(text), key).toEqual(slots(key))
    }
  }
})

test('troca o idioma e preenche valores', () => {
  expect(t('{n} cards', { n: 3 })).toBe('3 cards')
  setLanguage('fr')
  expect(t('{n} cards', { n: 3 })).toBe('3 cartes')
  setLanguage('es')
  expect(t('Excluir “{name}”?', { name: 'A{n}B' })).toBe('¿Eliminar “A{n}B”?')
})
