import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { t } from '../i18n'
import { MAX_SECONDS, shrink, type Area } from '../media'

export const canCapture = () =>
  typeof navigator.mediaDevices?.getDisplayMedia === 'function' && !matchMedia('(pointer: coarse)').matches

/** Precisa ser chamada direto do clique. Devolve undefined se a pessoa cancelar. */
export async function askScreen(): Promise<MediaStream | undefined> {
  const options: DisplayMediaStreamOptions & { controller?: unknown } = { video: { frameRate: 30 }, audio: true }
  // No Chrome, evita pular para a aba escolhida: a prévia aparece aqui.
  const Controller = (window as { CaptureController?: new () => { setFocusBehavior(b: string): void } }).CaptureController
  if (Controller) {
    const controller = new Controller()
    try {
      controller.setFocusBehavior('no-focus-change')
      options.controller = controller
    } catch {
      // Sem suporte: segue o comportamento normal.
    }
  }
  try {
    return await navigator.mediaDevices.getDisplayMedia(options)
  } catch {
    return undefined
  }
}

const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm']

interface Props {
  stream: MediaStream
  onDone: (blob: Blob) => void
  onClose: () => void
}

export function Capture({ stream, onDone, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const recorder = useRef<MediaRecorder>(undefined)
  const start = useRef<{ x: number; y: number }>(undefined)
  const [seconds, setSeconds] = useState<number>()
  const [frozen, setFrozen] = useState(false)
  const [ended, setEnded] = useState(false)
  const [error, setError] = useState('')
  // Em fração da imagem, de 0 a 1.
  const [area, setArea] = useState<Area>()

  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal()
    video.current!.srcObject = stream
    const onEnd = () => setEnded(true)
    const [track] = stream.getVideoTracks()
    track.addEventListener('ended', onEnd)
    return () => {
      track.removeEventListener('ended', onEnd)
    }
  }, [stream])

  useEffect(() => {
    if (seconds === undefined) return
    if (seconds >= MAX_SECONDS) {
      if (recorder.current?.state === 'recording') recorder.current.stop()
      return
    }
    const timer = setTimeout(() => setSeconds(seconds + 1), 1000)
    return () => clearTimeout(timer)
  }, [seconds])

  function close() {
    if (recorder.current) recorder.current.onstop = null
    stream.getTracks().forEach((track) => track.stop())
    onClose()
  }

  function finish(blob: Blob) {
    stream.getTracks().forEach((track) => track.stop())
    onDone(blob)
  }

  function freeze() {
    const { videoWidth, videoHeight } = video.current!
    if (!videoWidth) return
    canvas.current!.width = videoWidth
    canvas.current!.height = videoHeight
    canvas.current!.getContext('2d')!.drawImage(video.current!, 0, 0)
    setArea(undefined)
    setFrozen(true)
  }

  function record() {
    try {
      const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type))
      const next = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_000_000, audioBitsPerSecond: 96_000 })
      const parts: Blob[] = []
      next.ondataavailable = (e) => parts.push(e.data)
      next.onstop = () => finish(new Blob(parts, { type: next.mimeType.split(';')[0] }))
      next.start()
      recorder.current = next
      setSeconds(0)
    } catch {
      setError(t('Este navegador não consegue gravar a tela. Use a imagem.'))
    }
  }

  async function useImage() {
    const { width, height } = canvas.current!
    const cut = area && area.width > 0.02 && area.height > 0.02 ? area : { x: 0, y: 0, width: 1, height: 1 }
    finish(
      await shrink(canvas.current!, {
        x: cut.x * width,
        y: cut.y * height,
        width: cut.width * width,
        height: cut.height * height,
      }),
    )
  }

  function point(e: PointerEvent) {
    const box = canvas.current!.getBoundingClientRect()
    const limit = (n: number) => Math.min(1, Math.max(0, n))
    return { x: limit((e.clientX - box.left) / box.width), y: limit((e.clientY - box.top) / box.height) }
  }

  const recording = seconds !== undefined
  return (
    <dialog ref={dialog} className="capture" onCancel={(e) => { e.preventDefault(); close() }} aria-labelledby="capture-title">
      <h2 id="capture-title">{frozen ? t('Escolha a parte que interessa') : t('Capturar tela')}</h2>
      <p className="soft">
        {frozen
          ? t('Arraste sobre a imagem para recortar, ou use a imagem inteira.')
          : t('Deixe o vídeo tocando na outra janela. Quando chegar a parte certa, capture a imagem ou grave até {n} segundos.', { n: MAX_SECONDS })}
      </p>
      <video ref={video} hidden={frozen} autoPlay muted playsInline />
      <div
        className="crop"
        hidden={!frozen}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          start.current = point(e)
          setArea(undefined)
        }}
        onPointerMove={(e) => {
          const from = start.current
          if (!from) return
          const to = point(e)
          setArea({
            x: Math.min(from.x, to.x),
            y: Math.min(from.y, to.y),
            width: Math.abs(to.x - from.x),
            height: Math.abs(to.y - from.y),
          })
        }}
        onPointerUp={() => {
          start.current = undefined
        }}
      >
        <canvas ref={canvas} />
        {area && (
          <div
            className="crop-area"
            style={{
              left: `${area.x * 100}%`,
              top: `${area.y * 100}%`,
              width: `${area.width * 100}%`,
              height: `${area.height * 100}%`,
            }}
          />
        )}
      </div>
      <p role="status" className="tip">
        {error || (ended && !frozen ? t('O compartilhamento da tela terminou.') : '')}
      </p>
      <div className="actions">
        <button type="button" onClick={close}>
          {t('Cancelar')}
        </button>
        {frozen ? (
          <>
            {!ended && (
              <button type="button" onClick={() => setFrozen(false)}>
                {t('Tentar de novo')}
              </button>
            )}
            <button type="button" className="primary" onClick={() => void useImage()}>
              {t('Usar no card')}
            </button>
          </>
        ) : recording ? (
          <button type="button" className="primary" onClick={() => recorder.current?.stop()}>
            {t('Parar e usar ({n} s)', { n: MAX_SECONDS - seconds })}
          </button>
        ) : (
          <>
            <button type="button" onClick={record} disabled={ended}>
              {t('Gravar trecho')}
            </button>
            <button type="button" className="primary" onClick={freeze} disabled={ended}>
              {t('Capturar imagem')}
            </button>
          </>
        )}
      </div>
    </dialog>
  )
}
