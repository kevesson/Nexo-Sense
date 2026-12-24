import type { Card, Deck, Deleted, NexoDB, Review } from './db'

export const BACKUP_VERSION = 1

export interface Backup {
  app: 'nexo-sense'
  version: number
  exportedAt: string
  decks: Deck[]
  cards: Card[]
  reviews: Review[]
  /** Só na sincronização; o arquivo exportado não leva. */
  deleted?: Deleted[]
}

export async function takeSnapshot(db: NexoDB) {
  return db.transaction('r', db.decks, db.cards, db.reviews, db.deleted, async () => ({
    app: 'nexo-sense' as const,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    decks: await db.decks.toArray(),
    cards: await db.cards.toArray(),
    reviews: await db.reviews.toArray(),
    deleted: await db.deleted.toArray(),
  }))
}

export async function exportBackup(db: NexoDB): Promise<string> {
  const { deleted: _, ...backup } = await takeSnapshot(db)
  return JSON.stringify(backup satisfies Backup)
}

const isText = (v: unknown) => typeof v === 'string'
const isDate = (v: unknown) => isText(v) && !Number.isNaN(Date.parse(v as string))

function isComplete({ decks, cards, reviews, deleted = [] }: Backup): boolean {
  const deckIds = new Set(decks.map((d) => d?.id))
  const cardIds = new Set(cards.map((c) => c?.id))
  return (
    Array.isArray(deleted) &&
    deleted.every((d) => isText(d?.id) && isDate(d.deletedAt)) &&
    decks.every((d) => isText(d?.id) && isText(d.name)) &&
    cards.every(
      (c) =>
        isText(c?.id) &&
        deckIds.has(c.deckId) &&
        isText(c.front) &&
        isText(c.back) &&
        isDate(c.due) &&
        isDate(c.fsrs?.due) &&
        [c.fsrs.state, c.fsrs.stability, c.fsrs.difficulty].every(Number.isFinite),
    ) &&
    reviews.every((r) => isText(r?.id) && cardIds.has(r.cardId) && isDate(r.reviewedAt))
  )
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
  if (!isComplete(backup)) {
    throw new Error('Este backup está incompleto ou danificado.')
  }
  for (const card of backup.cards) {
    // O JSON transforma datas em texto; o FSRS precisa delas como Date.
    card.fsrs.due = new Date(card.fsrs.due)
    if (card.fsrs.last_review) card.fsrs.last_review = new Date(card.fsrs.last_review)
  }
  return backup
}

/**
 * Substitui todos os dados. Se algo falhar, nada é alterado.
 * `asNewest` marca tudo como recente, para valer também sobre exclusões já sincronizadas.
 */
export async function restoreBackup(db: NexoDB, text: string, asNewest = false): Promise<void> {
  const backup = parseBackup(text)
  if (asNewest) {
    const updatedAt = new Date().toISOString()
    for (const item of [...backup.decks, ...backup.cards]) item.updatedAt = updatedAt
  }
  await db.transaction('rw', db.decks, db.cards, db.reviews, db.deleted, async () => {
    await Promise.all([db.decks.clear(), db.cards.clear(), db.reviews.clear(), db.deleted.clear()])
    await db.decks.bulkAdd(backup.decks)
    await db.cards.bulkAdd(backup.cards)
    await db.reviews.bulkAdd(backup.reviews)
  })
}
