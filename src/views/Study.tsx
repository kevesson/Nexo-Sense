import { useCallback, useEffect, useRef, useState } from 'react'
import { hasCloze, spokenText } from '../cloze'
import { ClozeText } from '../ClozeText'
import { db, type Card, type Deck } from '../db'
import { loadSettings } from '../settings'
import { playTone } from '../sound'
import { languages, speak, stopSpeaking, useCanSpeak } from '../speech'
import { answer, getBatch, pending, pickNext } from '../study'

interface Session {
  ids: string[]
  startedAt: number
  card?: Card
  done: number
  more: boolean
}

export function Study({ deckId }: { deckId?: string }) {
  const [settings] = useState(loadSettings)
  const [decks, setDecks] = useState<Map<string, Deck>>(new Map())
  const [session, setSession] = useState<Session>()
  const [revealed, setRevealed] = useState(false)
  const [error, setError] = useState(false)
  const busy = useRef(false)
  const answerRef = useRef<HTMLDivElement>(null)
  const revealRef = useRef<HTMLButtonElement>(null)

  const start = useCallback(async () => {
    const now = new Date()
    const ids = await getBatch(db, now, settings.newPerDay, deckId)
    setDecks(new Map((await db.decks.toArray()).map((d) => [d.id, d])))
    const cards = (await db.cards.bulkGet(ids)).filter((c) => c !== undefined)
    setRevealed(false)
    setSession({ ids, startedAt: now.getTime(), card: pickNext(cards, now), done: 0, more: false })
  }, [deckId, settings])

  useEffect(() => {
    start().catch(() => setError(true))
  }, [start])

  const rate = useCallback(
    async (remembered: boolean) => {
      if (busy.current || !session?.card) return
      busy.current = true
      try {
        const now = new Date()
        await answer(db, session.card.id, remembered, now)
        const batch = (await db.cards.bulkGet(session.ids)).filter((c) => c !== undefined)
        // O tempo só encerra a sessão entre um card e outro.
        const timeUp = settings.minutes > 0 && now.getTime() - session.startedAt >= settings.minutes * 60_000
        const card = timeUp ? undefined : pickNext(batch, now, session.card.id)
        const more = !card && (await getBatch(db, now, settings.newPerDay, deckId)).length > 0
        if (settings.sounds) playTone(!card ? 'end' : remembered ? 'remembered' : 'again')
        setRevealed(false)
        setError(false)
        setSession({ ...session, card, more, done: session.ids.length - pending(batch, now).length })
      } catch {
        setError(true)
      } finally {
        busy.current = false
      }
    },
    [session, deckId, settings],
  )

  const card = session?.card
  const deck = card && decks.get(card.deckId)
  const cloze = Boolean(card && hasCloze(card.front))
  // Na lacuna, a resposta é a própria frase completa.
  const side = card && (revealed && !cloze ? card.back : spokenText(card.front, revealed))
  const lang = revealed && !cloze ? deck?.backLang : deck?.frontLang
  const canSpeak = useCanSpeak(lang)
  const listen = useCallback(() => {
    if (side && lang && canSpeak) speak(side, lang)
  }, [side, lang, canSpeak])

  useEffect(() => {
    if (settings.autoSpeak) listen()
    return () => {
      stopSpeaking()
    }
    // session muda a cada resposta, inclusive quando o mesmo card volta.
  }, [listen, session, settings])

  useEffect(() => {
    if (revealed) answerRef.current?.focus()
    else revealRef.current?.focus()
  }, [revealed, session?.card])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key.toLowerCase() === 'o') listen()
      if (!revealed) return
      if (e.key === '1') void rate(false)
      if (e.key === '2') void rate(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [revealed, rate, listen])

  if (!session) {
    return error ? (
      <main className="narrow">
        <h1>Não foi possível abrir a sessão</h1>
        <a href="#/">Voltar ao início</a>
      </main>
    ) : null
  }

  if (!card) {
    return (
      <main className="study finish">
        <h1>{session.ids.length ? 'Sessão concluída. Bom trabalho.' : 'Tudo pronto por hoje.'}</h1>
        <p className="soft">
          {session.more ? 'Quer continuar mais um pouco ou parar por aqui?' : 'Volte quando quiser.'}
        </p>
        <div className="actions">
          {session.more && (
            <button onClick={() => start().catch(() => setError(true))}>
              {settings.minutes ? `Mais ${settings.minutes} minutos` : 'Continuar'}
            </button>
          )}
          <a className="button primary" href="#/">
            Voltar ao início
          </a>
        </div>
      </main>
    )
  }

  return (
    <main className={`study text-${settings.textSize}${settings.animations ? ' animate' : ''}`}>
      <div className="study-top">
        <progress value={session.done} max={session.ids.length} aria-label="Progresso da sessão" />
        <a className="button quiet" href="#/">
          Parar
        </a>
      </div>

      <div className="flashcard">
        <div className="front" ref={cloze ? answerRef : undefined} tabIndex={-1}>
          <ClozeText text={card.front} revealed={revealed} />
        </div>
        {revealed && card.back && (
          <div className="back" ref={cloze ? undefined : answerRef} tabIndex={-1}>
            {card.back}
          </div>
        )}
        {lang &&
          (canSpeak ? (
            <button
              className="quiet listen"
              onClick={() => {
                listen()
                // Devolve o foco, para Espaço mostrar a resposta em vez de repetir o áudio.
                if (revealed) answerRef.current?.focus()
                else revealRef.current?.focus()
              }}
            >
              Ouvir <kbd>O</kbd>
            </button>
          ) : (
            <p className="soft no-voice">
              Este aparelho não tem voz em {languages.find((l) => l.id === lang)?.label.toLowerCase() ?? lang}.
            </p>
          ))}
      </div>

      <div className="study-actions">
        {error && <p role="alert">Não foi possível salvar a resposta. Tente de novo.</p>}
        {revealed ? (
          <div className="answers">
            <button onClick={() => rate(false)}>
              Não lembrei <kbd>1</kbd>
            </button>
            <button className="primary" onClick={() => rate(true)}>
              Lembrei <kbd>2</kbd>
            </button>
          </div>
        ) : (
          <button ref={revealRef} className="primary big" onClick={() => setRevealed(true)}>
            Mostrar resposta
          </button>
        )}
      </div>
    </main>
  )
}
