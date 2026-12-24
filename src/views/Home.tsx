import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { db } from '../db'
import { createDeck } from '../decks'
import { createDemoDeck } from '../demo'
import { go } from '../router'
import { durationLabel, durations, loadSettings, saveSettings } from '../settings'
import { getBatch } from '../study'

export const countCards = (n: number) => (n === 1 ? '1 card' : `${n} cards`)

export function Home() {
  const [name, setName] = useState('')
  const [minutes, setMinutes] = useState(() => loadSettings().minutes)
  const data = useLiveQuery(async () => {
    const decks = await db.decks.toArray()
    const counts = await Promise.all(decks.map((d) => db.cards.where('deckId').equals(d.id).count()))
    const batch = await getBatch(db, new Date(), loadSettings().newPerDay)
    return {
      decks: decks
        .map((d, i) => ({ ...d, count: counts[i] }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      ready: batch.length > 0,
    }
  })
  if (!data) return null

  const { decks, ready } = data
  const hasCards = decks.some((d) => d.count > 0)

  async function open(create: () => Promise<string>) {
    // Pede ao navegador para não apagar os dados sozinho. Ele pode recusar.
    void navigator.storage?.persist?.()
    go(`deck/${await create()}`)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (name.trim()) void open(() => createDeck(db, name))
  }

  return (
    <main className="narrow">
      <section className="start">
        <h1>Aprenda no seu ritmo.</h1>
        {ready ? (
          <>
            <a className="button primary big" href="#/estudar">
              Começar a estudar
            </a>
            <label className="inline soft">
              Duração
              <select
                value={minutes}
                onChange={(e) => setMinutes(saveSettings({ minutes: Number(e.target.value) }).minutes)}
              >
                {durations.map((d) => (
                  <option key={d} value={d}>
                    {durationLabel(d)}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : hasCards ? (
          <p>Tudo pronto por hoje. Volte quando quiser.</p>
        ) : decks.length ? (
          <p>Abra um deck e adicione os primeiros cards.</p>
        ) : (
          <p>Crie um deck para o assunto que você quer aprender.</p>
        )}
      </section>

      <section>
        {decks.length > 0 && <h2>Seus decks</h2>}
        <ul className="list">
          {decks.map((d) => (
            <li key={d.id}>
              <a className="deck" href={`#/deck/${d.id}`}>
                <strong>{d.name}</strong>
                <span className="soft">{countCards(d.count)}</span>
              </a>
            </li>
          ))}
        </ul>
        <form className="row" onSubmit={submit}>
          <label className="grow">
            Novo deck
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Inglês"
              maxLength={80}
            />
          </label>
          <button className={decks.length ? '' : 'primary'} disabled={!name.trim()}>
            Criar deck
          </button>
        </form>
        {!decks.length && (
          <p>
            <button type="button" onClick={() => open(() => createDemoDeck(db))}>
              Experimentar com um deck de exemplo
            </button>
          </p>
        )}
      </section>
    </main>
  )
}
