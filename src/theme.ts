export const themes = [
  { id: 'auto', label: 'Automático' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Escuro' },
  { id: 'calm', label: 'Baixa estimulação' },
] as const

export type Theme = (typeof themes)[number]['id']

const KEY = 'nexo-sense:theme'

export function loadTheme(): Theme {
  const saved = localStorage.getItem(KEY)
  return themes.find((t) => t.id === saved)?.id ?? 'auto'
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  localStorage.setItem(KEY, theme)
}
