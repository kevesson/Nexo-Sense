import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Brain } from '../Brain'
import { db } from '../db'
import { createDeck } from '../decks'
import { createDemoDeck } from '../demo'
import { locale, t } from '../i18n'
import { go } from '../router'
import { durationLabel, durations, loadSettings, saveSettings } from '../settings'
import { getBatch, getWaiting } from '../study'
import { Heatmap, Today, useStats, useTick } from './Progress'

export const countCards = (n: number) => (n === 1 ? t('1 card') : t('{n} cards', { n }))

export function waitingText({ cards, minutes }: { cards: number; minutes: number }) {
  return cards === 1
    ? t('1 card difícil volta em cerca de {m} min.', { m: minutes })
    : t('{n} cards difíceis voltam a partir de {m} min.', { n: cards, m: minutes })
}

export function Home() {
  const tick = useTick()
  const [name, setName] = useState('')
  const [minutes, setMinutes] = useState(() => loadSettings().minutes)
  const data = useLiveQuery(async () => {
    const decks = await db.decks.toArray()
    const counts = await Promise.all(decks.map((d) => db.cards.where('deckId').equals(d.id).count()))
    const batch = await getBatch(db, new Date(), loadSettings().newPerDay)
    return {
      decks: decks
        .map((d, i) => ({ ...d, count: counts[i] }))
        .sort((a, b) => a.name.localeCompare(b.name, locale())),
      ready: batch.length > 0,
      waiting: await getWaiting(db, new Date()),
    }
  }, [tick])
  const stats = useStats()
  if (!data || !stats) return null

  const { decks, ready, waiting } = data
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
        <h1 className="sr-only">Nexo Sense</h1>
        <Brain cards={decks.reduce((sum, d) => sum + d.count, 0)} />
        {ready ? (
          <>
            <a className="button primary big" href="#/estudar">
              {t('Começar a estudar')}
            </a>
            <label className="inline soft">
              {t('Duração')}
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
          <p>{waiting ? waitingText(waiting) : `${t('Tudo pronto por hoje. Volte quando quiser.')} 🎉`}</p>
        ) : decks.length ? (
          <p>{t('Abra um deck e adicione os primeiros cards.')}</p>
        ) : (
          <p>{t('Crie um deck para o assunto que você quer aprender.')}</p>
        )}
        {(hasCards || stats.studied > 0) && <Today stats={stats} />}
      </section>

      <section>
        {decks.length > 0 && <h2>{t('Seus decks')}</h2>}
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
            {t('Novo deck')}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('Ex.: Inglês')}
              maxLength={80}
            />
          </label>
          <button className={decks.length ? '' : 'primary'} disabled={!name.trim()}>
            {t('Criar deck')}
          </button>
        </form>
        {!decks.length && (
          <p>
            <button type="button" onClick={() => open(() => createDemoDeck(db))}>
              {t('Experimentar com um deck de exemplo')}
            </button>
          </p>
        )}
      </section>

      {(hasCards || stats.studied > 0) && <Heatmap />}
    </main>
  )
}
