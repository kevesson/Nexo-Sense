import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState, type FormEvent } from 'react'
import { db, type Card } from '../db'
import { addCards, deleteCard, deleteDeck, editCard, renameDeck, type CardText } from '../decks'
import { Dialog } from '../Dialog'
import { go } from '../router'
import { loadSettings } from '../settings'
import { getBatch } from '../study'
import { countCards } from './Home'
import { ImportCards } from './ImportCards'

const PAGE = 100

export function DeckView({ id }: { id: string }) {
  const [renaming, setRenaming] = useState<string>()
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
        <h1>Deck não encontrado</h1>
        <a href="#/">Voltar ao início</a>
      </main>
    )
  }

  async function rename(e: FormEvent) {
    e.preventDefault()
    if (!renaming?.trim()) return
    await renameDeck(db, id, renaming)
    setRenaming(undefined)
  }

  return (
    <main className="narrow">
      <a href="#/">← Início</a>
      {renaming === undefined ? (
        <h1>{deck.name}</h1>
      ) : (
        <form className="row" onSubmit={rename}>
          <label className="grow">
            Nome do deck
            <input value={renaming} onChange={(e) => setRenaming(e.target.value)} maxLength={80} autoFocus />
          </label>
          <button type="button" onClick={() => setRenaming(undefined)}>
            Cancelar
          </button>
          <button className="primary" disabled={!renaming.trim()}>
            Salvar
          </button>
        </form>
      )}
      <div className="actions start-align">
        {ready && (
          <a className="button primary" href={`#/estudar/${id}`}>
            Estudar este deck
          </a>
        )}
        <button onClick={() => setImporting(!importing)} aria-expanded={importing}>
          Importar CSV
        </button>
        <button className="quiet" onClick={() => setRenaming(deck.name)}>
          Renomear
        </button>
        <button className="quiet" onClick={() => setConfirm('deck')}>
          Excluir deck
        </button>
      </div>

      {importing && <ImportCards deckId={id} existing={cards} onDone={() => setImporting(false)} />}

      <section>
        <h2>Novo card</h2>
        <CardForm submit="Adicionar card" onSave={(text) => addCards(db, id, [text])} />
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
                    submit="Salvar"
                    onSave={async (text) => {
                      await editCard(db, card.id, text)
                      setEditing(undefined)
                    }}
                    onCancel={() => setEditing(undefined)}
                  />
                ) : (
                  <>
                    <div className="grow texts">
                      <strong>{card.front}</strong>
                      <span>{card.back}</span>
                    </div>
                    <button className="quiet" onClick={() => setEditing(card.id)} aria-label={`Editar ${card.front}`}>
                      Editar
                    </button>
                    <button className="quiet" onClick={() => setConfirm(card)} aria-label={`Excluir ${card.front}`}>
                      Excluir
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {cards.length > shown && <button onClick={() => setShown(shown + PAGE)}>Mostrar mais</button>}
        </section>
      )}

      {confirm === 'deck' ? (
        <Dialog
          title={`Excluir “${deck.name}”?`}
          confirm="Excluir deck"
          danger
          onClose={() => setConfirm(undefined)}
          onConfirm={async () => {
            await deleteDeck(db, id)
            go('')
          }}
        >
          <p>O deck, {countCards(cards.length)} e o histórico de revisões serão apagados. Não dá para desfazer.</p>
        </Dialog>
      ) : (
        confirm && (
          <Dialog
            title="Excluir este card?"
            confirm="Excluir card"
            danger
            onClose={() => setConfirm(undefined)}
            onConfirm={async () => {
              await deleteCard(db, confirm.id)
              setConfirm(undefined)
            }}
          >
            <p>“{confirm.front}” e o histórico dele serão apagados. Não dá para desfazer.</p>
          </Dialog>
        )
      )}
    </main>
  )
}

interface FormProps {
  initial?: CardText
  submit: string
  onSave: (text: CardText) => Promise<void>
  onCancel?: () => void
}

function CardForm({ initial, submit, onSave, onCancel }: FormProps) {
  const [front, setFront] = useState(initial?.front ?? '')
  const [back, setBack] = useState(initial?.back ?? '')
  const first = useRef<HTMLTextAreaElement>(null)
  const saving = useRef(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (saving.current || !front.trim() || !back.trim()) return
    saving.current = true
    try {
      await onSave({ front, back })
      if (!initial) {
        setFront('')
        setBack('')
        first.current?.focus()
      }
    } finally {
      saving.current = false
    }
  }

  return (
    <form className="card-form" onSubmit={save}>
      <label>
        Frente
        <textarea ref={first} rows={2} value={front} onChange={(e) => setFront(e.target.value)} autoFocus={!!initial} />
      </label>
      <label>
        Verso
        <textarea rows={2} value={back} onChange={(e) => setBack(e.target.value)} />
      </label>
      <div className="actions start-align">
        <button className="primary" disabled={!front.trim() || !back.trim()}>
          {submit}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  )
}
