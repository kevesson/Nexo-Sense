import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { NexoDB } from './db'
import { addCards, createDeck, deleteDeck } from './decks'
import { dayKey, level, loadStats, WEEKS } from './stats'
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
  await answer(db, a, true, at(21, 2)) // ainda é dia 20
  await answer(db, a, false, at(24, 9))
  await answer(db, a, true, at(24, 10))
  await answer(db, b, true, at(24, 11))

  const stats = await loadStats(db, at(24, 20))
  expect(stats.today).toEqual({ cards: 2, percent: 67 })
  expect(stats.studied).toBe(2)
  expect(stats.days.at(-1)).toMatchObject({ key: '2026-12-24', answers: 3 })
  expect(stats.days.find((d) => d.key === '2026-12-20')!.answers).toBe(1)
  expect(stats.days[0].date.getDay()).toBe(0)
  expect(Math.ceil(stats.days.length / 7)).toBe(WEEKS)

  // Excluir o deck não apaga os dias estudados.
  await deleteDeck(db, deck)
  expect(await db.reviews.count()).toBe(0)
  expect((await loadStats(db, at(24, 20))).today).toEqual({ cards: 2, percent: 67 })
  expect((await loadStats(db, at(25, 5))).today).toEqual({ cards: 0, percent: 0 })
})

test('intensidade cresce com as respostas', () => {
  expect([0, 1, 9, 10, 20, 40, 500].map(level)).toEqual([0, 1, 1, 2, 3, 4, 4])
  expect(dayKey(at(24, 3))).toBe('2026-12-23')
})
