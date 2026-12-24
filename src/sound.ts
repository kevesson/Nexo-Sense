let context: AudioContext | undefined

/** Som curto e suave. Se o navegador bloquear, o estudo segue em silêncio. */
export function playTone(kind: 'remembered' | 'again' | 'end') {
  try {
    context ??= new AudioContext()
    void context.resume()
    const notes = { remembered: [660], again: [330], end: [523, 784] }[kind]
    notes.forEach((frequency, i) => {
      const at = context!.currentTime + i * 0.14
      const oscillator = context!.createOscillator()
      const volume = context!.createGain()
      oscillator.frequency.value = frequency
      volume.gain.setValueAtTime(0, at)
      volume.gain.linearRampToValueAtTime(0.08, at + 0.015)
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.2)
      oscillator.connect(volume).connect(context!.destination)
      oscillator.start(at)
      oscillator.stop(at + 0.22)
    })
  } catch {
    // Sem áudio disponível.
  }
}
