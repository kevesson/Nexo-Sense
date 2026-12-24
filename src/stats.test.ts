import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { NexoDB } from './db'
import { addCards, createDeck, deleteDeck } from './decks'
import { dayKey, level, loadStats } from './stats'
import { answer } from './study'

let db: NexoDB
const at = (day: number, hour: number) => new Date(2026, 11, day, hour)

beforeEach(async () => {
  db = new NexoDB(`stats-${crypto.randomUUID()}`)
})

test('conta cards de hoje, acertos e dias, e o dia vira às 4h', async () => {
  const deck = await createDeck(db, 'D')
  await addCards(db, deck, [{ front: 'a', back: '1' }, { front: 'b', back: '2' }], at(20, 10))
  const [a, b] = (await db.cards.toArray()).map((c) => c.id)
  await answer(db, a, 'medium', at(21, 2)) // ainda é dia 20
  await answer(db, a, 'hard', at(24, 9))
  await answer(db, a, 'medium', at(24, 10))
  await answer(db, b, 'easy', at(24, 11))

  const stats = await loadStats(db, at(24, 20))
  expect(stats).toMatchObject({ year: 2026, firstYear: 2026, today: '2026-12-24', todayCards: 2, percent: 67, studied: 2 })
  expect(stats.days).toHaveLength(365)
  expect([stats.days[0].key, stats.days.at(-1)!.key]).toEqual(['2026-01-01', '2026-12-31'])
  expect(stats.days.filter((d) => d.cards).map((d) => [d.key, d.cards])).toEqual([['2026-12-20', 1], ['2026-12-24', 2]])

  // Excluir o deck não apaga os dias estudados.
  await deleteDeck(db, deck)
  expect(await db.reviews.count()).toBe(0)
  expect(await loadStats(db, at(24, 20))).toMatchObject({ todayCards: 2, studied: 2 })

  // No ano seguinte o mapa recomeça, e dá para voltar ao anterior. 2028 tem 366 dias.
  expect(await loadStats(db, at(32, 5))).toMatchObject({ year: 2027, firstYear: 2026, studied: 0, todayCards: 0 })
  expect(await loadStats(db, at(32, 5), 2026)).toMatchObject({ year: 2026, thisYear: 2027, studied: 2 })
  expect((await loadStats(db, at(24, 20), 2028)).days).toHaveLength(366)
})

test('a cor fica mais forte com mais cards', () => {
  expect([0, 1, 4, 5, 10, 20, 500].map(level)).toEqual([0, 1, 1, 2, 3, 4, 4])
  expect(dayKey(at(24, 3))).toBe('2026-12-23')
})
