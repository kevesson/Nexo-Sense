import { useCallback, useEffect, useRef, useState } from 'react'
import { db, type Card } from '../db'
import { loadSettings } from '../settings'
import { answer, getBatch, pending, pickNext, SESSION_MINUTES } from '../study'

interface Session {
  ids: string[]
  startedAt: number
  card?: Card
  done: number
  more: boolean
}

export function Study({ deckId }: { deckId?: string }) {
  const [session, setSession] = useState<Session>()
  const [revealed, setRevealed] = useState(false)
  const [error, setError] = useState(false)
  const busy = useRef(false)
  const answerRef = useRef<HTMLDivElement>(null)
  const revealRef = useRef<HTMLButtonElement>(null)

  const start = useCallback(async () => {
    const now = new Date()
    const ids = await getBatch(db, now, loadSettings().newPerDay, deckId)
    const cards = (await db.cards.bulkGet(ids)).filter((c) => c !== undefined)
    setRevealed(false)
    setSession({ ids, startedAt: now.getTime(), card: pickNext(cards, now), done: 0, more: false })
  }, [deckId])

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
        const timeUp = now.getTime() - session.startedAt >= SESSION_MINUTES * 60_000
        const card = timeUp ? undefined : pickNext(batch, now, session.card.id)
        const more = !card && (await getBatch(db, now, loadSettings().newPerDay, deckId)).length > 0
        setRevealed(false)
        setError(false)
        setSession({ ...session, card, more, done: session.ids.length - pending(batch, now).length })
      } catch {
        setError(true)
      } finally {
        busy.current = false
      }
    },
    [session, deckId],
  )

  useEffect(() => {
    if (revealed) answerRef.current?.focus()
    else revealRef.current?.focus()
  }, [revealed, session?.card])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!revealed || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === '1') void rate(false)
      if (e.key === '2') void rate(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [revealed, rate])

  if (!session) {
    return error ? (
      <main className="narrow">
        <h1>Não foi possível abrir a sessão</h1>
        <a href="#/">Voltar ao início</a>
      </main>
    ) : null
  }

  if (!session.card) {
    return (
      <main className="study finish">
        <h1>{session.ids.length ? 'Sessão concluída. Bom trabalho.' : 'Tudo pronto por hoje.'}</h1>
        <p className="soft">
          {session.more ? 'Quer continuar mais um pouco ou parar por aqui?' : 'Volte quando quiser.'}
        </p>
        <div className="actions">
          {session.more && (
            <button onClick={() => start().catch(() => setError(true))}>Mais {SESSION_MINUTES} minutos</button>
          )}
          <a className="button primary" href="#/">
            Voltar ao início
          </a>
        </div>
      </main>
    )
  }

  return (
    <main className="study">
      <div className="study-top">
        <progress value={session.done} max={session.ids.length} aria-label="Progresso da sessão" />
        <a className="button quiet" href="#/">
          Parar
        </a>
      </div>

      <div className="flashcard">
        <p className="front">{session.card.front}</p>
        {revealed && (
          <div className="back" ref={answerRef} tabIndex={-1}>
            {session.card.back}
          </div>
        )}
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
