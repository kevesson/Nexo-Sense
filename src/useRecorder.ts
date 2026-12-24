import { useCallback, useEffect, useRef, useState } from 'react'

export const MAX_VOICE_SECONDS = 20

export const canRecord = () =>
  typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)

/** Grava a voz só na memória. Nada é salvo nem enviado, e o microfone é solto ao parar. */
export function useRecorder() {
  const [state, setState] = useState<'idle' | 'asking' | 'recording'>('idle')
  const [url, setUrl] = useState<string>()
  const [error, setError] = useState<'denied' | 'failed'>()
  const recorder = useRef<MediaRecorder>(undefined)
  // Muda a cada gravação: uma resposta atrasada do microfone é ignorada.
  const turn = useRef(0)

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }, [])

  const reset = useCallback(() => {
    turn.current++
    stop()
    setState('idle')
    setUrl(undefined)
    setError(undefined)
  }, [stop])

  useEffect(() => reset, [reset])
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  /** A gravação saiu vazia ou ilegível: avisa, em vez de mostrar um áudio mudo. */
  const fail = useCallback(() => {
    setUrl(undefined)
    setError('failed')
  }, [])

  async function start() {
    reset()
    const mine = turn.current
    setState('asking')
    let stream: MediaStream | undefined
    const release = () => stream?.getTracks().forEach((track) => track.stop())
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (mine !== turn.current) return release()
      const chunks: Blob[] = []
      const rec = new MediaRecorder(stream)
      const timer = setTimeout(() => rec.state === 'recording' && rec.stop(), MAX_VOICE_SECONDS * 1000)
      rec.ondataavailable = (e) => chunks.push(e.data)
      rec.onstop = () => {
        clearTimeout(timer)
        release()
        if (mine !== turn.current) return
        const blob = new Blob(chunks, { type: rec.mimeType })
        if (blob.size) setUrl(URL.createObjectURL(blob))
        else setError('failed')
        setState('idle')
      }
      recorder.current = rec
      rec.start()
      setState('recording')
    } catch (e) {
      release()
      if (mine !== turn.current) return
      setError((e as Error).name === 'NotAllowedError' ? 'denied' : 'failed')
      setState('idle')
    }
  }

  return { state, url, error, start, stop, fail }
}
