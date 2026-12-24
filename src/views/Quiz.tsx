import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { spokenText } from '../cloze'
import { ClozeText } from '../ClozeText'
import { db, type Deck } from '../db'
import { Diff } from '../Diff'
import { locale, t } from '../i18n'
import { MediaView } from '../MediaView'
import { buildRound, checkAnswer, type Question } from '../quiz'
import { speak, stopSpeaking, useCanSpeak } from '../speech'

type Mode = 'choice' | 'write'
interface Round {
  deck: Deck
  questions: Question[]
}

/** Treino extra: não muda a data dos cards nem conta como revisão. */
export function Quiz({ deckId }: { deckId: string }) {
  const [mode, setMode] = useState<Mode>('choice')
  const [round, setRound] = useState<Round | null>()
  const [turn, setTurn] = useState(0)
  const [index, setIndex] = useState(0)
  const [missed, setMissed] = useState<Question[]>([])
  const back = `#/deck/${deckId}`

  useEffect(() => {
    let active = true
    async function load() {
      const deck = await db.decks.get(deckId)
      const cards = await db.cards.where('deckId').equals(deckId).toArray()
      if (active) setRound(deck ? { deck, questions: buildRound(cards, mode) } : null)
    }
    load().catch(() => active && setRound(null))
    return () => {
      active = false
    }
    // Só as repetições completas sorteiam de novo.
  }, [deckId, mode, turn])
  useEffect(() => stopSpeaking, [])

  function restart(next: Mode, questions?: Question[]) {
    stopSpeaking()
    setIndex(0)
    setMissed([])
    if (questions && round) return setRound({ ...round, questions })
    setRound(undefined)
    setMode(next)
    setTurn((n) => n + 1)
  }

  const next = (right: boolean) => {
    stopSpeaking()
    if (!right && question) setMissed([...missed, question])
    setIndex(index + 1)
  }

  if (round === null) {
    return (
      <main className="narrow">
        <h1>{t('Deck não encontrado')}</h1>
        <a href="#/">{t('Voltar ao início')}</a>
      </main>
    )
  }

  const questions = round?.questions ?? []
  const question = questions[index] as Question | undefined
  return (
    <main className="narrow practice">
      <a href={back}>← {t('Voltar')}</a>
      <h1>{t('Exercícios')}</h1>
      <div className="modes" role="group" aria-label={t('Tipo de treino')}>
        <button aria-pressed={mode === 'choice'} onClick={() => mode !== 'choice' && restart('choice')}>
          {t('Múltipla escolha')}
        </button>
        <button aria-pressed={mode === 'write'} onClick={() => mode !== 'write' && restart('write')}>
          {t('Escrita')}
        </button>
      </div>

      {!round ? null : question ? (
        <>
          <p className="soft">{t('{n} de {total}', { n: index + 1, total: questions.length })}</p>
          <Exercise key={`${turn}/${question.card.id}/${questions.length}`} question={question} deck={round.deck} mode={mode} onNext={next} />
          <p className="soft">{t('O treino não muda a data de revisão dos cards.')}</p>
        </>
      ) : questions.length ? (
        <section className="center">
          <h2>{t('Treino concluído.')} 🎉</h2>
          <p>{t('{n} de {total} certas', { n: questions.length - missed.length, total: questions.length })}</p>
          <div className="actions">
            {missed.length > 0 && <button onClick={() => restart(mode, missed)}>{t('Repetir só as que faltaram')}</button>}
            <button onClick={() => restart(mode)}>{t('Treinar de novo')}</button>
            <a className="button primary" href={back}>
              {t('Voltar')}
            </a>
          </div>
        </section>
      ) : (
        <p>
          {mode === 'choice'
            ? t('Para a múltipla escolha, o deck precisa de pelo menos 2 respostas diferentes.')
            : t('Este deck não tem respostas curtas em texto para escrever.')}
        </p>
      )}
    </main>
  )
}

interface ExerciseProps {
  question: Question
  deck: Deck
  mode: Mode
  onNext: (right: boolean) => void
}

function Exercise({ question, deck, mode, onNext }: ExerciseProps) {
  const { card, answer, cloze, choices = [] } = question
  const lang = (cloze ? deck.frontLang : deck.backLang) ?? undefined
  const [typed, setTyped] = useState('')
  const [picked, setPicked] = useState<string>()
  const [done, setDone] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)

  const result = mode === 'write' && done && typed.trim() ? checkAnswer(answer, typed, lang ?? locale()) : undefined
  const right = mode === 'choice' ? picked === answer : Boolean(result?.right)

  const pick = useCallback(
    (choice: string) => {
      if (done) return
      setPicked(choice)
      setDone(true)
    },
    [done],
  )

  useEffect(() => {
    if (done) nextButton.current?.focus()
    else field.current?.focus()
  }, [done])

  useEffect(() => {
    if (mode !== 'choice' || done) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const choice = choices[Number(e.key) - 1]
      if (choice !== undefined) pick(choice)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, done, choices, pick])

  function check(e: FormEvent) {
    e.preventDefault()
    if (typed.trim() && !done) setDone(true)
  }

  return (
    <form className="panel" onSubmit={check}>
      <div className="phrase question" lang={deck.frontLang}>
        {card.frontMedia && <MediaView media={card.frontMedia} />}
        <ClozeText text={card.front} revealed={done} />
      </div>
      {/* Antes de responder, a lacuna vira uma pausa no áudio. */}
      <Listen text={spokenText(card.front, done)} lang={deck.frontLang} label={t('Ouvir a pergunta')} />

      {mode === 'choice' ? (
        <div className="choices" role="group" aria-label={t('Respostas')}>
          {choices.map((choice, i) => {
            const state = !done ? undefined : choice === answer ? 'right' : choice === picked ? 'wrong' : 'other'
            return (
              <button key={choice} type="button" lang={lang} data-state={state} disabled={done} onClick={() => pick(choice)}>
                <kbd>{i + 1}</kbd>
                <span>{choice}</span>
                {state === 'right' && <span aria-hidden="true">✓</span>}
                {state === 'wrong' && <span aria-hidden="true">✗</span>}
              </button>
            )
          })}
        </div>
      ) : (
        <label>
          {t('Sua resposta')}
          <input
            ref={field}
            value={typed}
            lang={lang}
            readOnly={done}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete="off"
            onChange={(e) => setTyped(e.target.value)}
          />
        </label>
      )}

      {done && (
        <div role="status">
          <p className={right ? 'right' : undefined}>
            <strong>{right ? `${t('Isso mesmo!')} ✓` : t('A resposta é:')}</strong>
          </p>
          {!right && (result ? <Diff pieces={result.pieces} lang={lang} /> : <p className="diff" lang={lang}>{answer}</p>)}
          {result && result.closest !== answer && (
            <p className="soft">{t('No card: {text}', { text: answer })}</p>
          )}
          {cloze && card.back.trim() && <p className="note">{card.back}</p>}
          {card.backMedia && <MediaView media={card.backMedia} />}
        </div>
      )}
      {done && !cloze && <Listen text={answer} lang={lang} label={t('Ouvir a resposta')} />}

      <div className="actions start-align">
        {done ? (
          <>
            <button type="button" ref={nextButton} className="primary" onClick={() => onNext(right)}>
              {t('Próxima')}
            </button>
            {/* Sinônimos: só você sabe se a sua resposta também vale. */}
            {result && !right && (
              <button type="button" onClick={() => onNext(true)}>
                {t('Contar como certa')}
              </button>
            )}
          </>
        ) : (
          mode === 'write' && (
            <>
              <button className="primary" disabled={!typed.trim()}>
                {t('Conferir')}
              </button>
              <button
                type="button"
                className="quiet"
                onClick={() => {
                  setTyped('')
                  setDone(true)
                }}
              >
                {t('Mostrar resposta')}
              </button>
            </>
          )
        )}
      </div>
    </form>
  )
}

function Listen({ text, lang, label }: { text: string; lang?: string; label: string }) {
  const canSpeak = useCanSpeak(lang)
  if (!lang || !canSpeak || !text.trim()) return null
  return (
    <div className="actions start-align">
      <button type="button" className="quiet" onClick={() => speak(text, lang)}>
        {label}
      </button>
    </div>
  )
}
