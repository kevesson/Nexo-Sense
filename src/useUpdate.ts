import { useEffect, useState } from 'react'

/** Verdadeiro quando uma versão nova já foi baixada e basta recarregar. */
export function useUpdateReady(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const sw = navigator.serviceWorker
    if (!sw) return
    const hadVersion = Boolean(sw.controller)
    const onChange = () => hadVersion && setReady(true)
    // Apps instalados ficam abertos por dias: procura versão nova ao voltar.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      sw.getRegistration()
        .then((r) => r?.update())
        .catch(() => {})
    }
    sw.addEventListener('controllerchange', onChange)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      sw.removeEventListener('controllerchange', onChange)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return ready
}
