const KEY = 'nexo-sense:settings'

export interface Settings {
  newPerDay: number
  lastBackupAt?: string
}

export function loadSettings(): Settings {
  let saved: Partial<Settings> = {}
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {
    // Configuração corrompida: volta ao padrão.
  }
  const n = saved.newPerDay
  return { ...saved, newPerDay: typeof n === 'number' && n >= 0 && n <= 999 ? Math.floor(n) : 10 }
}

export function saveSettings(change: Partial<Settings>) {
  localStorage.setItem(KEY, JSON.stringify({ ...loadSettings(), ...change }))
}
