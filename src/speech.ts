import { useEffect, useState } from 'react'

export const languages = [
  { id: 'pt-BR', label: 'Português' },
  { id: 'en-US', label: 'Inglês' },
  { id: 'es-ES', label: 'Espanhol' },
  { id: 'fr-FR', label: 'Francês' },
  { id: 'it-IT', label: 'Italiano' },
  { id: 'de-DE', label: 'Alemão' },
  { id: 'ja-JP', label: 'Japonês' },
  { id: 'ko-KR', label: 'Coreano' },
  { id: 'zh-CN', label: 'Chinês' },
] as const

const synth = typeof window === 'undefined' ? undefined : window.speechSynthesis
const normalize = (lang: string) => lang.replace('_', '-').toLowerCase()

function findVoice(voices: SpeechSynthesisVoice[], lang: string) {
  const wanted = normalize(lang)
  return (
    voices.find((v) => normalize(v.lang) === wanted) ??
    voices.find((v) => normalize(v.lang).split('-')[0] === wanted.split('-')[0])
  )
}

/** Diz se há voz para o idioma. As vozes podem carregar depois da página. */
export function useCanSpeak(lang?: string): boolean {
  const [voices, setVoices] = useState(() => synth?.getVoices() ?? [])
  useEffect(() => {
    const update = () => setVoices(synth?.getVoices() ?? [])
    update()
    synth?.addEventListener?.('voiceschanged', update)
    return () => synth?.removeEventListener?.('voiceschanged', update)
  }, [])
  return Boolean(synth && lang && findVoice(voices, lang))
}

// Interromper uma fala também a encerra: só a última pode chamar `onEnd`.
let turn = 0

export function speak(text: string, lang: string, { rate = 1, onEnd }: { rate?: number; onEnd?: () => void } = {}) {
  if (!synth) return
  const mine = ++turn
  synth.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = lang
  utterance.voice = findVoice(synth.getVoices(), lang) ?? null
  utterance.rate = rate
  utterance.onend = () => {
    if (mine === turn) onEnd?.()
  }
  synth.speak(utterance)
}

export function stopSpeaking() {
  turn++
  synth?.cancel()
}
