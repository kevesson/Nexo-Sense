import { useSyncExternalStore } from 'react'

// Rotas no hash (#/...), porque o GitHub Pages não redireciona endereços internos.
const subscribe = (notify: () => void) => {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}

export function useRoute(): string[] {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean)
}

export function go(path: string) {
  location.hash = `#/${path}`
}
