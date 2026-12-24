import type { Backup } from './backup'
import type { Archived, Card, Deleted, StudyText, Word } from './db'
import { toArchived } from './decks'

export interface Snapshot extends Backup {
  deleted: Deleted[]
  archive: Archived[]
  texts: StudyText[]
  words: Word[]
}

export const TABLES = ['decks', 'cards', 'reviews', 'deleted', 'archive', 'texts', 'words'] as const

type Data = Pick<Snapshot, (typeof TABLES)[number]>

function union<T extends { id: string }>(local: T[], remote: T[], choose: (l: T, r: T) => T): T[] {
  const all = new Map(local.map((x) => [x.id, x]))
  for (const r of remote) {
    const l = all.get(r.id)
    all.set(r.id, l ? choose(l, r) : r)
  }
  return [...all.values()]
}

const newest = <T extends { updatedAt: string }>(l: T, r: T) => (r.updatedAt > l.updatedAt ? r : l)
const lastReview = (c: Card) => c.fsrs.last_review?.getTime() ?? 0

/** Texto e agendamento são escolhidos separados: corrigir um card não desfaz um estudo. */
function mergeCard(l: Card, r: Card): Card {
  const text = newest(l, r)
  const study = lastReview(r) > lastReview(l) ? r : l
  return text === study ? text : { ...text, due: study.due, fsrs: study.fsrs }
}

/** Junta dois aparelhos sem perder nada, exceto o que foi excluído depois da última edição. */
export function merge(local: Data, remote: Data): Data {
  const deleted = union(local.deleted, remote.deleted, (l, r) => (r.deletedAt > l.deletedAt ? r : l))
  const deletedAt = new Map(deleted.map((d) => [d.id, d.deletedAt]))
  const alive = (x: { id: string; updatedAt: string }) => !((deletedAt.get(x.id) ?? '') >= x.updatedAt)

  const decks = union(local.decks, remote.decks, newest).filter(alive)
  const deckIds = new Set(decks.map((d) => d.id))
  const cards = union(local.cards, remote.cards, mergeCard).filter((c) => alive(c) && deckIds.has(c.deckId))
  const cardIds = new Set(cards.map((c) => c.id))
  const all = union(local.reviews, remote.reviews, (l) => l)
  const reviews = all.filter((r) => cardIds.has(r.cardId))
  const orphans = all.filter((r) => !cardIds.has(r.cardId)).map(toArchived)
  const archive = union(union(local.archive, remote.archive, (l) => l), orphans, (l) => l)
  const texts = union(local.texts, remote.texts, newest).filter(alive)
  const words = union(local.words, remote.words, newest)
  return { decks, cards, reviews, deleted, archive, texts, words }
}

/** Texto igual para conteúdo igual, seja qual for a ordem dos itens e dos campos. */
export function canonical(data: Data): string {
  const sorted = (list: { id: string }[]) => [...list].sort((a, b) => (a.id < b.id ? -1 : 1))
  return JSON.stringify(TABLES.map((name) => sorted(data[name])), (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  )
}
