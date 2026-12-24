import { t } from './i18n'

const KEY = 'nexo-sense:settings'

/** 0 é a sessão livre, sem limite de tempo. */
export const durations = [2, 5, 10, 0]
export const textSizes = [
  { id: 'normal', label: 'Normal' },
  { id: 'large', label: 'Grande' },
  { id: 'huge', label: 'Muito grande' },
] as const

export const heatColors = [
  { color: undefined, label: 'Verde' },
  { color: '#2868e8', label: 'Azul' },
  { color: '#7b3ff2', label: 'Roxo' },
  { color: '#d9508a', label: 'Rosa' },
  { color: '#e07a1f', label: 'Laranja' },
] as const

export const durationLabel = (minutes: number) => 
  minutes ? t('{n} minutos', { n: minutes }) : t('Livre, sem tempo')

export interface Settings {
  newPerDay: number
  minutes: number
  textSize: (typeof textSizes)[number]['id']
  animations: boolean
  sounds: boolean
  autoSpeak: boolean
  /** Cor do mapa de dias, como #1a7a3c. Ausente: verde do tema. */
  heatColor?: string
  lastBackupAt?: string
}

const defaults: Settings = {
  newPerDay: 10,
  minutes: 5,
  textSize: 'normal',
  animations: true,
  sounds: false,
  autoSpeak: false,
}

/** Valores inválidos ou ausentes voltam ao padrão, um a um. */
export function cleanSettings(saved: unknown): Settings {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<Settings>
  const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
  const n = s.newPerDay
  return {
    newPerDay: typeof n === 'number' && n >= 0 && n <= 999 ? Math.floor(n) : defaults.newPerDay,
    minutes: durations.includes(s.minutes!) ? s.minutes! : defaults.minutes,
    textSize: textSizes.some((t) => t.id === s.textSize) ? s.textSize! : defaults.textSize,
    animations: flag(s.animations, defaults.animations),
    sounds: flag(s.sounds, defaults.sounds),
    autoSpeak: flag(s.autoSpeak, defaults.autoSpeak),
    heatColor: /^#[0-9a-f]{6}$/i.test(String(s.heatColor)) ? s.heatColor : undefined,
    lastBackupAt: typeof s.lastBackupAt === 'string' ? s.lastBackupAt : undefined,
  }
}

export function loadSettings(): Settings {
  try {
    return cleanSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return defaults
  }
}

export function saveSettings(change: Partial<Settings>): Settings {
  const next = { ...loadSettings(), ...change }
  localStorage.setItem(KEY, JSON.stringify(next))
  return next
}
