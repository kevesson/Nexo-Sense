import type { Backup } from './backup'
import type { Card, Deck, Deleted } from './db'

export interface Snapshot extends Backup {
  deleted: Deleted[]
}

type Data = Pick<Snapshot, 'decks' | 'cards' | 'reviews' | 'deleted'>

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
  const alive = (x: Deck | Card) => !((deletedAt.get(x.id) ?? '') >= x.updatedAt)

  const decks = union(local.decks, remote.decks, newest).filter(alive)
  const deckIds = new Set(decks.map((d) => d.id))
  const cards = union(local.cards, remote.cards, mergeCard).filter((c) => alive(c) && deckIds.has(c.deckId))
  const cardIds = new Set(cards.map((c) => c.id))
  const reviews = union(local.reviews, remote.reviews, (l) => l).filter((r) => cardIds.has(r.cardId))
  return { decks, cards, reviews, deleted }
}

/** Texto igual para conteúdo igual, seja qual for a ordem dos itens e dos campos. */
export function canonical(data: Data): string {
  const sorted = (list: { id: string }[]) => [...list].sort((a, b) => (a.id < b.id ? -1 : 1))
  return JSON.stringify([data.decks, data.cards, data.reviews, data.deleted].map(sorted), (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  )
}
