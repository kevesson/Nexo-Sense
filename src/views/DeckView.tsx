import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { splitCloze } from '../cloze'
import { ClozeText } from '../ClozeText'
import { db, type Card, type Deck } from '../db'
import { addCards, deleteCard, deleteDeck, editCard, editDeck } from '../decks'
import { Dialog } from '../Dialog'
import { cardPhrase, deckSide } from '../dictation'
import { language, t } from '../i18n'
import { MediaView } from '../MediaView'
import { toQuestion } from '../quiz'
import { go } from '../router'
import { loadSettings } from '../settings'
import { languages } from '../speech'
import { getBatch } from '../study'
import { CardForm } from './CardForm'
import { countCards } from './Home'
import { ImportCards } from './ImportCards'

const PAGE = 100

export function DeckView({ id }: { id: string }) {
  const [editingDeck, setEditingDeck] = useState(false)
  const [editing, setEditing] = useState<string>()
  const [importing, setImporting] = useState(false)
  const [confirm, setConfirm] = useState<'deck' | Card>()
  const [shown, setShown] = useState(PAGE)

  const data = useLiveQuery(async () => {
    const deck = await db.decks.get(id)
    const cards = await db.cards.where('deckId').equals(id).toArray()
    const batch = await getBatch(db, new Date(), loadSettings().newPerDay, id)
    return { deck, cards: cards.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), ready: batch.length > 0 }
  }, [id])
  if (!data) return null

  const { deck, cards, ready } = data
  if (!deck) {
    return (
      <main className="narrow">
        <h1>{t('Deck não encontrado')}</h1>
        <a href="#/">{t('Voltar ao início')}</a>
      </main>
    )
  }

  const side = deckSide(deck, language())?.side
  const canPractice = side && cards.some((c) => cardPhrase(c, side))

  return (
    <main className="narrow">
      <a href="#/">{t('← Início')}</a>
      <h1>{deck.name}</h1>
      <div className="actions start-align">
        {ready && (
          <a className="button primary" href={`#/estudar/${id}`}>
            {t('Estudar este deck')}
          </a>
        )}
        {cards.some(toQuestion) && (
          <a className="button" href={`#/exercicios/${id}`}>
            {t('Exercícios')}
          </a>
        )}
        {canPractice && (
          <a className="button" href={`#/treino/deck/${id}`}>
            {t('Ditado e fala')}
          </a>
        )}
        <button onClick={() => setImporting(!importing)} aria-expanded={importing}>
          {t('Importar CSV')}
        </button>
        <button className="quiet" onClick={() => setEditingDeck(!editingDeck)} aria-expanded={editingDeck}>
          {t('Nome e áudio')}
        </button>
        <button className="quiet" onClick={() => setConfirm('deck')}>
          {t('Excluir deck')}
        </button>
      </div>

      {editingDeck && <DeckForm deck={deck} onDone={() => setEditingDeck(false)} />}
      {importing && <ImportCards deckId={id} existing={cards} onDone={() => setImporting(false)} />}

      <section>
        <h2>{t('Novo card')}</h2>
        <CardForm submit={t('Adicionar card')} onSave={(text) =>
            addCards(
              db,
              id,
              splitCloze(text.front).map((front) => ({ ...text, front })),
            )
          } />
      </section>

      {cards.length > 0 && (
        <section>
          <h2>{countCards(cards.length)}</h2>
          <ul className="list">
            {cards.slice(0, shown).map((card) => (
              <li key={card.id} className="card-row">
                {editing === card.id ? (
                  <CardForm
                    initial={card}
                    submit={t('Salvar')}
                    onSave={async (text) => {
                      await editCard(db, card.id, text)
                      setEditing(undefined)
                    }}
                    onCancel={() => setEditing(undefined)}
                  />
                ) : (
                  <>
                    <div className="grow texts">
                      <strong>
                        <ClozeText text={card.front} revealed />
                      </strong>
                      <span>{card.back}</span>
                      {(card.frontMedia || card.backMedia) && (
                        <div className="thumbs">
                          {card.frontMedia && <MediaView media={card.frontMedia} small />}
                          {card.backMedia && <MediaView media={card.backMedia} small />}
                        </div>
                      )}
                    </div>
                    {!card.frontMedia && !card.backMedia && (
                      <button
                        className="quiet"
                        onClick={() => setEditing(card.id)}
                        aria-label={`${t('Adicionar imagem')} ${card.front}`}
                      >
                        {t('+ Imagem')}
                      </button>
                    )}
                    <button className="quiet" onClick={() => setEditing(card.id)} aria-label={`${t('Editar')} ${card.front}`}>
                      {t('Editar')}
                    </button>
                    <button className="quiet" onClick={() => setConfirm(card)} aria-label={`${t('Excluir')} ${card.front}`}>
                      {t('Excluir')}
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {cards.length > shown && <button onClick={() => setShown(shown + PAGE)}>{t('Mostrar mais')}</button>}
        </section>
      )}

      {confirm === 'deck' ? (
        <Dialog
          title={t('Excluir “{name}”?', { name: deck.name })}
          confirm={t('Excluir deck')}
          danger
          onClose={() => setConfirm(undefined)}
          onConfirm={async () => {
            await deleteDeck(db, id)
            go('')
          }}
        >
          <p>
            {t('O deck e tudo o que há nele ({cards}) serão apagados. Não dá para desfazer.', {
              cards: countCards(cards.length),
            })}
          </p>
        </Dialog>
      ) : (
        confirm && (
          <Dialog
            title={t('Excluir este card?')}
            confirm={t('Excluir card')}
            danger
            onClose={() => setConfirm(undefined)}
            onConfirm={async () => {
              await deleteCard(db, confirm.id)
              setConfirm(undefined)
            }}
          >
            <p>{confirm.front}</p>
            <p>{t('O card será apagado. Não dá para desfazer.')}</p>
          </Dialog>
        )
      )}
    </main>
  )
}

function DeckForm({ deck, onDone }: { deck: Deck; onDone: () => void }) {
  const [name, setName] = useState(deck.name)
  const [frontLang, setFrontLang] = useState(deck.frontLang ?? '')
  const [backLang, setBackLang] = useState(deck.backLang ?? '')

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    await editDeck(db, deck.id, { name, frontLang, backLang })
    onDone()
  }

  const options = (
    <>
      <option value="">{t('Sem áudio')}</option>
      {languages.map((l) => (
        <option key={l.id} value={l.id}>
          {t(l.label)}
        </option>
      ))}
    </>
  )

  return (
    <form className="panel" onSubmit={save}>
      <label>
        {t('Nome do deck')}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </label>
      <div className="row">
        <label>
          {t('Áudio da frente')}
          <select value={frontLang} onChange={(e) => setFrontLang(e.target.value)}>
            {options}
          </select>
        </label>
        <label>
          {t('Áudio do verso')}
          <select value={backLang} onChange={(e) => setBackLang(e.target.value)}>
            {options}
          </select>
        </label>
      </div>
      <div className="actions start-align">
        <button className="primary" disabled={!name.trim()}>
          {t('Salvar')}
        </button>
        <button type="button" onClick={onDone}>
          {t('Cancelar')}
        </button>
      </div>
    </form>
  )
}
