import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState, type FormEvent } from 'react'
import { hasCloze, splitCloze } from '../cloze'
import { ClozeText } from '../ClozeText'
import { db, type Card, type Deck } from '../db'
import { addCards, deleteCard, deleteDeck, editCard, editDeck, type CardText } from '../decks'
import { Dialog } from '../Dialog'
import { go } from '../router'
import { loadSettings } from '../settings'
import { languages } from '../speech'
import { getBatch } from '../study'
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
        <h1>Deck não encontrado</h1>
        <a href="#/">Voltar ao início</a>
      </main>
    )
  }

  return (
    <main className="narrow">
      <a href="#/">← Início</a>
      <h1>{deck.name}</h1>
      <div className="actions start-align">
        {ready && (
          <a className="button primary" href={`#/estudar/${id}`}>
            Estudar este deck
          </a>
        )}
        <button onClick={() => setImporting(!importing)} aria-expanded={importing}>
          Importar CSV
        </button>
        <button className="quiet" onClick={() => setEditingDeck(!editingDeck)} aria-expanded={editingDeck}>
          Nome e áudio
        </button>
        <button className="quiet" onClick={() => setConfirm('deck')}>
          Excluir deck
        </button>
      </div>

      {editingDeck && <DeckForm deck={deck} onDone={() => setEditingDeck(false)} />}
      {importing && <ImportCards deckId={id} existing={cards} onDone={() => setImporting(false)} />}

      <section>
        <h2>Novo card</h2>
        <CardForm submit="Adicionar card" onSave={(text) =>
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
                      <strong>
                        <ClozeText text={card.front} revealed />
                      </strong>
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
      <option value="">Sem áudio</option>
      {languages.map((l) => (
        <option key={l.id} value={l.id}>
          {l.label}
        </option>
      ))}
    </>
  )

  return (
    <form className="panel" onSubmit={save}>
      <label>
        Nome do deck
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </label>
      <div className="row">
        <label>
          Áudio da frente
          <select value={frontLang} onChange={(e) => setFrontLang(e.target.value)}>
            {options}
          </select>
        </label>
        <label>
          Áudio do verso
          <select value={backLang} onChange={(e) => setBackLang(e.target.value)}>
            {options}
          </select>
        </label>
      </div>
      <div className="actions start-align">
        <button className="primary" disabled={!name.trim()}>
          Salvar
        </button>
        <button type="button" onClick={onDone}>
          Cancelar
        </button>
      </div>
    </form>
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
  const [tip, setTip] = useState('')
  const first = useRef<HTMLTextAreaElement>(null)
  const saving = useRef(false)
  const cloze = hasCloze(front)
  const valid = Boolean(front.trim() && (cloze || back.trim()))

  function makeGap() {
    const field = first.current!
    const { selectionStart: from, selectionEnd: to } = field
    const selected = front.slice(from, to)
    const word = selected.trim()
    if (!word) {
      setTip('Selecione na frente a palavra que será a lacuna.')
      field.focus()
      return
    }
    setTip('')
    const start = from + selected.indexOf(word)
    setFront(`${front.slice(0, start)}{{${word}}}${front.slice(start + word.length)}`)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (saving.current || !valid) return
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
        {cloze ? 'Verso (opcional)' : 'Verso'}
        <textarea rows={2} value={back} onChange={(e) => setBack(e.target.value)} />
      </label>
      <div className="actions start-align">
        <button className="primary" disabled={!valid}>
          {submit}
        </button>
        <button type="button" onClick={makeGap}>
          Criar lacuna
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
      <p className="soft tip" role="status">
        {tip}
      </p>
    </form>
  )
}
