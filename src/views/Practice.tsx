import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { db } from '../db'
import { cardPhrase, compare, deckSide, isPerfect, pagePhrases, ROUND } from '../dictation'
import { language, t } from '../i18n'
import { tokenize } from '../reading'
import { languages, speak, stopSpeaking, useCanSpeak } from '../speech'
import { canRecord, useRecorder } from '../useRecorder'

type Source = 'deck' | 'texto'
interface Round {
  lang: string
  phrases: string[]
}

function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

async function load(source: Source, id: string, page: number): Promise<Round | undefined> {
  if (source === 'texto') {
    const text = await db.texts.get(id)
    return text && { lang: text.lang, phrases: pagePhrases(text.body, text.lang, page) }
  }
  const deck = await db.decks.get(id)
  const chosen = deck && deckSide(deck, language())
  if (!chosen) return
  const cards = await db.cards.where('deckId').equals(id).toArray()
  const phrases = new Set(cards.flatMap((card) => cardPhrase(card, chosen.side) ?? []))
  return { lang: chosen.lang, phrases: shuffle([...phrases]).slice(0, ROUND) }
}

/** Treino extra: não muda a data dos cards nem conta como revisão. */
export function Practice({ source, id, page }: { source: Source; id: string; page: number }) {
  const [round, setRound] = useState<Round | null>()
  const [mode, setMode] = useState<'write' | 'speak'>('write')
  const [again, setAgain] = useState(0)
  const [index, setIndex] = useState(0)
  const [perfect, setPerfect] = useState(0)
  const back = source === 'deck' ? `#/deck/${id}` : `#/texto/${id}`

  useEffect(() => {
    let active = true
    load(source, id, page).then(
      (found) => active && setRound(found ?? null),
      () => active && setRound(null),
    )
    return () => {
      active = false
    }
  }, [source, id, page, again])
  useEffect(() => stopSpeaking, [])

  function restart(next = mode) {
    stopSpeaking()
    setMode(next)
    setIndex(0)
    setPerfect(0)
    setAgain((n) => n + 1)
  }

  if (round === undefined) return null
  if (!round?.phrases.length) {
    return (
      <main className="narrow">
        <h1>{t('Treino')}</h1>
        <p>{t('Não há frases curtas com áudio para treinar aqui.')}</p>
        <a href={back}>{t('Voltar')}</a>
      </main>
    )
  }

  const { lang, phrases } = round
  const phrase = phrases[index]
  const next = (right?: boolean) => {
    stopSpeaking()
    if (right) setPerfect((n) => n + 1)
    setIndex((n) => n + 1)
  }

  return (
    <main className="narrow practice">
      {/* Sem o nome do texto: ele pode ser a própria frase do ditado. */}
      <a href={back}>← {t('Voltar')}</a>
      <h1>{t('Treino')}</h1>
      <div className="modes" role="group" aria-label={t('Tipo de treino')}>
        <button aria-pressed={mode === 'write'} onClick={() => mode !== 'write' && restart('write')}>
          {t('Ditado')}
        </button>
        <button aria-pressed={mode === 'speak'} onClick={() => mode !== 'speak' && restart('speak')}>
          {t('Fala')}
        </button>
      </div>

      {phrase === undefined ? (
        <section className="center">
          <h2>{t('Treino concluído.')} 🎉</h2>
          {mode === 'write' && <p>{t('{n} de {total} sem erros', { n: perfect, total: phrases.length })}</p>}
          <div className="actions">
            <button onClick={() => restart()}>{t('Treinar de novo')}</button>
            <a className="button primary" href={back}>
              {t('Voltar')}
            </a>
          </div>
        </section>
      ) : (
        <>
          <p className="soft">{t('{n} de {total}', { n: index + 1, total: phrases.length })}</p>
          {mode === 'write' ? (
            <Dictation key={`${again}/${index}`} phrase={phrase} lang={lang} onNext={next} />
          ) : (
            <Speaking key={`${again}/${index}`} phrase={phrase} lang={lang} onNext={next} />
          )}
          <p className="soft">{t('O treino não muda a data de revisão dos cards.')}</p>
        </>
      )}
    </main>
  )
}

interface StepProps {
  phrase: string
  lang: string
  onNext: (right?: boolean) => void
}

function Listen({ phrase, lang }: { phrase: string; lang: string }) {
  const canSpeak = useCanSpeak(lang)
  const label = languages.find((l) => l.id === lang)?.label
  if (!canSpeak) {
    return (
      <p className="soft no-voice">
        {t('Este aparelho não tem voz para este idioma: {lang}.', { lang: label ? t(label) : lang })}
      </p>
    )
  }
  return (
    <div className="actions start-align">
      <button type="button" onClick={() => speak(phrase, lang)}>
        {t('Ouvir')}
      </button>
      <button type="button" onClick={() => speak(phrase, lang, { rate: 0.6 })}>
        {t('Ouvir devagar')}
      </button>
    </div>
  )
}

function Dictation({ phrase, lang, onNext }: StepProps) {
  const [typed, setTyped] = useState('')
  const [checked, setChecked] = useState(false)
  // Depois de ver a resposta, acertar já não conta como "sem erros".
  const [seen, setSeen] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const canSpeak = useCanSpeak(lang)
  const pieces = useMemo(() => (checked ? compare(phrase, typed, lang) : []), [checked, phrase, typed, lang])
  const right = checked && isPerfect(pieces)
  const count = useMemo(() => tokenize(phrase, lang).filter((x) => x.key).length, [phrase, lang])

  useEffect(() => {
    if (canSpeak) speak(phrase, lang)
  }, [canSpeak, phrase, lang])
  useEffect(() => {
    if (checked) nextButton.current?.focus()
    else field.current?.focus()
  }, [checked])

  function check(e?: FormEvent) {
    e?.preventDefault()
    if (typed.trim()) setChecked(true)
  }

  return (
    <form className="panel" onSubmit={check}>
      <Listen phrase={phrase} lang={lang} />
      <label>
        {t('Escreva o que ouviu')}
        <textarea
          ref={field}
          rows={3}
          lang={lang}
          value={typed}
          readOnly={checked}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          autoComplete="off"
          placeholder={count === 1 ? t('1 palavra') : t('{n} palavras', { n: count })}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            // Durante a escrita em japonês ou chinês, Enter confirma a letra.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (!checked) check()
            }
          }}
        />
      </label>
      {checked && (
        <div role="status">
          <p className={right ? 'right' : undefined}>
            <strong>{right ? `${t('Isso mesmo!')} ✓` : t('Quase. A frase é:')}</strong>
          </p>
          <p className="diff" lang={lang}>
            {pieces.map((p, i) =>
              p.kind === 'none' ? (
                p.text
              ) : p.kind === 'extra' ? (
                <span key={i}>
                  {' '}
                  <del>{p.text}</del>{' '}
                </span>
              ) : (
                <span key={i} data-kind={p.kind}>
                  {p.text}
                </span>
              ),
            )}
          </p>
          {!right && <p className="soft">{t('Sublinhado: faltou ou saiu diferente. Riscado: não está na frase.')}</p>}
        </div>
      )}
      <div className="actions start-align">
        {checked ? (
          <>
            <button type="button" ref={nextButton} className="primary" onClick={() => onNext(right && !seen)}>
              {t('Próxima')}
            </button>
            {!right && (
              <button
                type="button"
                onClick={() => {
                  setSeen(true)
                  setTyped('')
                  setChecked(false)
                  speak(phrase, lang)
                }}
              >
                {t('Tentar de novo')}
              </button>
            )}
          </>
        ) : (
          <>
            <button className="primary" disabled={!typed.trim()}>
              {t('Conferir')}
            </button>
            <button type="button" className="quiet" onClick={() => onNext()}>
              {t('Pular')}
            </button>
          </>
        )}
      </div>
    </form>
  )
}

function Speaking({ phrase, lang, onNext }: StepProps) {
  const { state, url, error, start, stop, fail } = useRecorder()
  const audio = useRef<HTMLAudioElement>(null)
  const canSpeak = useCanSpeak(lang)
  const mine = useCallback(() => {
    if (!audio.current) return
    audio.current.currentTime = 0
    // Se o navegador recusar, o botão de tocar continua na tela.
    audio.current.play().catch(() => {})
  }, [])

  return (
    <div className="panel">
      <p className="phrase" lang={lang}>
        {phrase}
      </p>
      <Listen phrase={phrase} lang={lang} />
      {canRecord() ? (
        <div className="actions start-align">
          {state === 'recording' ? (
            <button className="danger" onClick={stop}>
              ■ {t('Parar gravação')}
            </button>
          ) : (
            <button
              className={url ? '' : 'primary'}
              disabled={state === 'asking'}
              onClick={() => {
                // A voz do app não pode entrar na gravação.
                stopSpeaking()
                void start()
              }}
            >
              ● {url ? t('Gravar de novo') : t('Gravar minha voz')}
            </button>
          )}
          {url && canSpeak && (
            <button
              className="primary"
              onClick={() => {
                audio.current?.pause()
                speak(phrase, lang, { onEnd: mine })
              }}
            >
              {t('Comparar')}
            </button>
          )}
        </div>
      ) : (
        <p>{t('Este navegador não grava áudio.')}</p>
      )}
      <p role="status" className="soft">
        {state === 'recording' && t('Gravando... Leia a frase em voz alta.')}
        {error === 'denied' && t('O microfone não foi permitido. Libere nas configurações do navegador e tente de novo.')}
        {error === 'failed' && t('Não foi possível gravar. Confira o microfone e tente de novo.')}
        {url && t('“Comparar” toca a voz do app e depois a sua.')}
      </p>
      {url && <audio ref={audio} src={url} controls onError={fail} aria-label={t('Sua gravação')} />}
      <p className="soft">{t('Sua voz fica só neste aparelho e é apagada ao passar para a próxima.')}</p>
      <div className="actions start-align">
        <button className="quiet" onClick={() => onNext()}>
          {t('Próxima')}
        </button>
      </div>
    </div>
  )
}
