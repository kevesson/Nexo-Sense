import type { Archived, Card, Deck, Deleted, NexoDB, Review } from './db'
import { t } from './i18n'
import { fromBase64, toBase64, usedMedia } from './media'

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
  /** Ausentes em backups de versões anteriores. */
  archive?: Archived[]
  media?: { id: string; type: string; data: string }[]
}

export async function takeSnapshot(db: NexoDB) {
  return db.transaction('r', [db.decks, db.cards, db.reviews, db.deleted, db.archive], async () => ({
    app: 'nexo-sense' as const,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    decks: await db.decks.toArray(),
    cards: await db.cards.toArray(),
    reviews: await db.reviews.toArray(),
    deleted: await db.deleted.toArray(),
    archive: await db.archive.toArray(),
  }))
}

export async function exportBackup(db: NexoDB): Promise<string> {
  const { deleted: _, ...backup } = await takeSnapshot(db)
  const media = (await db.media.bulkGet([...usedMedia(backup.cards)])).filter((m) => m !== undefined)
  return JSON.stringify({
    ...backup,
    media: media.map((m) => ({ id: m.id, type: m.type, data: toBase64(new Uint8Array(m.bytes)) })),
  } satisfies Backup)
}

const isText = (v: unknown) => typeof v === 'string'
const isDate = (v: unknown) => isText(v) && !Number.isNaN(Date.parse(v as string))

function isComplete({ decks, cards, reviews, deleted = [], archive = [], media = [] }: Backup): boolean {
  const deckIds = new Set(decks.map((d) => d?.id))
  const cardIds = new Set(cards.map((c) => c?.id))
  return (
    [deleted, archive, media].every(Array.isArray) &&
    archive.every((r) => isText(r?.id) && isText(r.cardId) && isDate(r.reviewedAt)) &&
    media.every((m) => isText(m?.id) && isText(m.type) && isText(m.data)) &&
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
    throw new Error(t('Este arquivo não é um backup válido.'))
  }
  if (
    data?.app !== 'nexo-sense' ||
    typeof data.version !== 'number' ||
    ![data.decks, data.cards, data.reviews].every(Array.isArray)
  ) {
    throw new Error(t('Este arquivo não é um backup do Nexo Sense.'))
  }
  if (data.version > BACKUP_VERSION) {
    throw new Error(t('Este backup foi feito em uma versão mais nova do app.'))
  }
  const backup = data as Backup
  if (!isComplete(backup)) {
    throw new Error(t('Este backup está incompleto ou danificado.'))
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
  const createdAt = new Date().toISOString()
  const media = (backup.media ?? []).map(({ id, type, data }) => ({
    id,
    type,
    bytes: fromBase64(data).buffer,
    createdAt,
  }))
  await db.transaction('rw', [db.decks, db.cards, db.reviews, db.deleted, db.archive, db.media], async () => {
    await Promise.all([db.decks, db.cards, db.reviews, db.deleted, db.archive].map((table) => table.clear()))
    await db.decks.bulkAdd(backup.decks)
    await db.cards.bulkAdd(backup.cards)
    await db.reviews.bulkAdd(backup.reviews)
    await db.archive.bulkAdd(backup.archive ?? [])
    // As imagens atuais sem uso somem depois, na limpeza.
    await db.media.bulkPut(media)
  })
}
