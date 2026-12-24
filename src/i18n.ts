import { translations } from './translations'

export const languageNames = { pt: 'Português', en: 'English', es: 'Español', fr: 'Français' }
export type Language = keyof typeof languageNames
export type Text = keyof typeof translations

const KEY = 'nexo-sense:language'
const locales = { pt: 'pt-BR', en: 'en-US', es: 'es-ES', fr: 'fr-FR' }
const isLanguage = (value?: string | null): value is Language => Boolean(value && value in languageNames)

function detect(): Language {
  if (typeof document === 'undefined') return 'pt'
  const saved = localStorage.getItem(KEY)
  if (isLanguage(saved)) return saved
  // Quem já usava o app antes dos idiomas continua em português.
  if (localStorage.getItem('nexo-sense:theme')) return 'pt'
  const mine = navigator.language.slice(0, 2)
  return isLanguage(mine) ? mine : 'en'
}

let current: Language

export function setLanguage(next: Language): Language {
  current = next
  if (typeof document !== 'undefined') {
    localStorage.setItem(KEY, next)
    document.documentElement.lang = locales[next]
  }
  return next
}

export const language = () => current
export const locale = () => locales[current]

/** A chave é o próprio texto em português. */
export function t(text: Text, values: Record<string, string | number> = {}): string {
  const found = current === 'pt' ? text : translations[text][current === 'en' ? 0 : current === 'es' ? 1 : 2]
  return found.replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all))
}

setLanguage(detect())
