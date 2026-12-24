import type { Card, Deck, NexoDB, Review } from './db'

export const BACKUP_VERSION = 1

export interface Backup {
  app: 'nexo-sense'
  version: number
  exportedAt: string
  decks: Deck[]
  cards: Card[]
  reviews: Review[]
}

export async function exportBackup(db: NexoDB): Promise<string> {
  return db.transaction('r', db.decks, db.cards, db.reviews, async () => {
    const backup: Backup = {
      app: 'nexo-sense',
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      decks: await db.decks.toArray(),
      cards: await db.cards.toArray(),
      reviews: await db.reviews.toArray(),
    }
    return JSON.stringify(backup)
  })
}

export function parseBackup(text: string): Backup {
  let data: Partial<Backup> | null
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Este arquivo não é um backup válido.')
  }
  if (
    data?.app !== 'nexo-sense' ||
    typeof data.version !== 'number' ||
    ![data.decks, data.cards, data.reviews].every(Array.isArray)
  ) {
    throw new Error('Este arquivo não é um backup do Nexo Sense.')
  }
  if (data.version > BACKUP_VERSION) {
    throw new Error('Este backup foi feito em uma versão mais nova do app.')
  }
  const backup = data as Backup
  for (const card of backup.cards) {
    // O JSON transforma datas em texto; o FSRS precisa delas como Date.
    card.fsrs.due = new Date(card.fsrs.due)
    if (card.fsrs.last_review) card.fsrs.last_review = new Date(card.fsrs.last_review)
  }
  return backup
}

/** Substitui todos os dados. Se algo falhar, nada é alterado. */
export async function restoreBackup(db: NexoDB, text: string): Promise<void> {
  const backup = parseBackup(text)
  await db.transaction('rw', db.decks, db.cards, db.reviews, async () => {
    await Promise.all([db.decks.clear(), db.cards.clear(), db.reviews.clear()])
    await db.decks.bulkAdd(backup.decks)
    await db.cards.bulkAdd(backup.cards)
    await db.reviews.bulkAdd(backup.reviews)
  })
}
