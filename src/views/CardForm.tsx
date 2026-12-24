import { useRef, useState, type ClipboardEvent, type FormEvent } from 'react'
import { hasCloze } from '../cloze'
import { db } from '../db'
import type { CardText } from '../decks'
import { t } from '../i18n'
import { MAX_BYTES, prepareFile, saveMedia } from '../media'
import { MediaView } from '../MediaView'
import { askScreen, canCapture, Capture } from './Capture'

interface Props {
  initial?: CardText
  submit: string
  /** A frente já vem pronta: começa pelo verso. */
  startAtBack?: boolean
  onSave: (text: CardText) => Promise<void>
  onCancel?: () => void
}

type Side = 'front' | 'back'
type Draft = Partial<Record<Side, string | Blob>>

export function CardForm({ initial, submit, startAtBack, onSave, onCancel }: Props) {
  const [front, setFront] = useState(initial?.front ?? '')
  const [back, setBack] = useState(initial?.back ?? '')
  const [media, setMedia] = useState<Draft>({ front: initial?.frontMedia, back: initial?.backMedia })
  const [capture, setCapture] = useState<{ side: Side; stream: MediaStream }>()
  const [tip, setTip] = useState('')
  const first = useRef<HTMLTextAreaElement>(null)
  const saving = useRef(false)
  const cloze = hasCloze(front)
  const valid = Boolean((front.trim() || media.front) && (cloze || back.trim() || media.back))

  function makeGap() {
    const field = first.current!
    const { selectionStart: from, selectionEnd: to } = field
    const selected = front.slice(from, to)
    const word = selected.trim()
    if (!word) {
      setTip(t('Selecione na frente a palavra que será a lacuna.'))
      field.focus()
      return
    }
    setTip('')
    const start = from + selected.indexOf(word)
    setFront(`${front.slice(0, start)}{{${word}}}${front.slice(start + word.length)}`)
  }

  function attach(side: Side, blob?: Blob) {
    if (blob && blob.size > MAX_BYTES) return setTip(t('Este vídeo é grande demais. O limite é 8 MB, cerca de 15 segundos.'))
    setTip('')
    setMedia((m) => ({ ...m, [side]: blob }))
  }

  async function addFile(side: Side, file: Blob) {
    setTip(t('Preparando...'))
    try {
      attach(side, await prepareFile(file))
    } catch (e) {
      setTip((e as Error).message)
    }
  }

  function paste(side: Side, e: ClipboardEvent) {
    const file = [...e.clipboardData.files].find((f) => /^(image|video)\//.test(f.type))
    if (!file) return
    e.preventDefault()
    void addFile(side, file)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (saving.current || !valid) return
    saving.current = true
    try {
      const store = async (m?: string | Blob) => (m instanceof Blob ? saveMedia(db, m) : m)
      await onSave({ front, back, frontMedia: await store(media.front), backMedia: await store(media.back) })
      setTip('')
      if (!initial) {
        setFront('')
        setBack('')
        setMedia({})
        first.current?.focus()
      }
    } catch {
      setTip(t('Não foi possível salvar. Veja se há espaço livre no aparelho.'))
    } finally {
      saving.current = false
    }
  }

  const tools = (side: Side) => {
    const current = media[side]
    return (
      <div className="media-tools">
        {current && <MediaView media={current} small={typeof current === 'string'} />}
        <label className="button quiet file">
          {current ? t('Trocar') : t('Imagem ou vídeo')}
          <input
            type="file"
            accept="image/*,video/*"
            aria-label={side === 'front' ? t('Imagem ou vídeo da frente') : t('Imagem ou vídeo do verso')}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void addFile(side, file)
            }}
          />
        </label>
        {!current && canCapture() && (
          <button
            type="button"
            className="quiet"
            aria-label={side === 'front' ? t('Capturar tela para a frente') : t('Capturar tela para o verso')}
            onClick={async () => {
              const stream = await askScreen()
              if (stream) setCapture({ side, stream })
              else setTip(t('A captura foi cancelada ou não foi permitida.'))
            }}
          >
            {t('Capturar tela')}
          </button>
        )}
        {current && (
          <button type="button" className="quiet" onClick={() => attach(side)}>
            {t('Remover')}
          </button>
        )}
      </div>
    )
  }

  return (
    <>
      <form className="card-form" onSubmit={save}>
        <div>
          <label>
            {t('Frente')}
            <textarea
              ref={first}
              rows={startAtBack ? 4 : 2}
              value={front}
              onChange={(e) => setFront(e.target.value)}
              onPaste={(e) => paste('front', e)}
              autoFocus={!!initial && !startAtBack}
            />
          </label>
          {tools('front')}
        </div>
        <div>
          <label>
            {cloze ? t('Verso (opcional)') : t('Verso')}
            <textarea
              rows={2}
              value={back}
              onChange={(e) => setBack(e.target.value)}
              onPaste={(e) => paste('back', e)}
              autoFocus={startAtBack}
            />
          </label>
          {tools('back')}
        </div>
        <div className="actions start-align">
          <button className="primary" disabled={!valid}>
            {submit}
          </button>
          <button type="button" onClick={makeGap}>
            {t('Criar lacuna')}
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel}>
              {t('Cancelar')}
            </button>
          )}
        </div>
        <p className="soft tip" role="status">
          {tip}
        </p>
      </form>
      {capture && (
        <Capture
          stream={capture.stream}
          onClose={() => setCapture(undefined)}
          onDone={(blob) => {
            attach(capture.side, blob)
            setCapture(undefined)
          }}
        />
      )}
    </>
  )
}
