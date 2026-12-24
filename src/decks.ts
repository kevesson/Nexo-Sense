import { createEmptyCard } from 'ts-fsrs'
import type { Archived, Card, Deck, NexoDB, Review } from './db'

export interface CardText {
  front: string
  back: string
  frontMedia?: string
  backMedia?: string
  word?: string
}

export async function createDeck(db: NexoDB, name: string, now = new Date()): Promise<string> {
  const id = crypto.randomUUID()
  const at = now.toISOString()
  await db.decks.add({ id, name: name.trim(), createdAt: at, updatedAt: at })
  return id
}

export async function editDeck(db: NexoDB, id: string, deck: Pick<Deck, 'name' | 'frontLang' | 'backLang'>) {
  await db.decks.update(id, {
    name: deck.name.trim(),
    frontLang: deck.frontLang || undefined,
    backLang: deck.backLang || undefined,
    updatedAt: new Date().toISOString(),
  })
}

function markDeleted(db: NexoDB, ids: string[]) {
  const deletedAt = new Date().toISOString()
  return db.deleted.bulkPut(ids.map((id) => ({ id, deletedAt })))
}

export const toArchived = ({ id, cardId, grade, reviewedAt }: Review): Archived => ({ id, cardId, grade, reviewedAt })

async function archiveReviews(db: NexoDB, cardIds: string[]) {
  const reviews = await db.reviews.where('cardId').anyOf(cardIds).toArray()
  await db.archive.bulkPut(reviews.map(toArchived))
  await db.reviews.bulkDelete(reviews.map((r) => r.id))
}

export async function deleteDeck(db: NexoDB, id: string) {
  await db.transaction('rw', [db.decks, db.cards, db.reviews, db.deleted, db.archive], async () => {
    const cardIds = await db.cards.where('deckId').equals(id).primaryKeys()
    await archiveReviews(db, cardIds)
    await db.cards.bulkDelete(cardIds)
    await db.decks.delete(id)
    await markDeleted(db, [id, ...cardIds])
  })
}

export async function addCards(db: NexoDB, deckId: string, texts: CardText[], now = new Date()) {
  const cards = texts.map((text, i): Card => {
    // Um milissegundo de diferença mantém a ordem do arquivo no estudo.
    const at = new Date(now.getTime() + i)
    const iso = at.toISOString()
    return {
      id: crypto.randomUUID(),
      deckId,
      front: text.front.trim(),
      back: text.back.trim(),
      frontMedia: text.frontMedia,
      backMedia: text.backMedia,
      word: text.word,
      due: iso,
      fsrs: createEmptyCard(at),
      createdAt: iso,
      updatedAt: iso,
    }
  })
  await db.cards.bulkAdd(cards)
}

/** Corrige o texto sem mexer no agendamento. */
export async function editCard(db: NexoDB, id: string, text: CardText) {
  await db.cards.update(id, {
    front: text.front.trim(),
    back: text.back.trim(),
    frontMedia: text.frontMedia,
    backMedia: text.backMedia,
    updatedAt: new Date().toISOString(),
  })
}

export async function deleteCard(db: NexoDB, id: string) {
  await db.transaction('rw', [db.cards, db.reviews, db.deleted, db.archive], async () => {
    await archiveReviews(db, [id])
    await db.cards.delete(id)
    await markDeleted(db, [id])
  })
}
