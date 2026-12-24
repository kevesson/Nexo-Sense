import 'fake-indexeddb/auto'
import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs'
import { beforeEach, expect, test } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { NexoDB } from './db'

let db: NexoDB
const now = '2026-12-24T12:00:00.000Z'

beforeEach(async () => {
  db = new NexoDB(`test-${crypto.randomUUID()}`)
  const state = fsrs().next(createEmptyCard(new Date(now)), new Date(now), Rating.Good).card
  await db.decks.add({ id: 'd1', name: 'Inglês', createdAt: now, updatedAt: now })
  await db.cards.add({
    id: 'c1',
    deckId: 'd1',
    front: 'learn',
    back: 'aprender',
    due: state.due.toISOString(),
    fsrs: state,
    createdAt: now,
    updatedAt: now,
  })
  await db.reviews.add({ id: 'r1', cardId: 'c1', grade: Rating.Good, state: State.New, reviewedAt: now })
})

const snapshot = async () => [
  await db.decks.toArray(),
  await db.cards.toArray(),
  await db.reviews.toArray(),
]

test('restaura exatamente o que foi exportado, inclusive as datas', async () => {
  const before = await snapshot()
  const file = await exportBackup(db)
  await Promise.all([db.decks.clear(), db.cards.clear(), db.reviews.clear()])
  await restoreBackup(db, file)
  expect(await snapshot()).toEqual(before)
  expect((await db.cards.get('c1'))!.fsrs.due).toBeInstanceOf(Date)
})

test.each([
  ['texto qualquer', 'oi'],
  ['null', 'null'],
  ['outro JSON', '{"decks":[]}'],
  ['versão mais nova', '{"app":"nexo-sense","version":99,"decks":[],"cards":[],"reviews":[]}'],
  [
    'card sem agendamento',
    '{"app":"nexo-sense","version":1,"decks":[{"id":"d","name":"x"}],"cards":[{"id":"c","deckId":"d","front":"a","back":"b","due":"2026-01-01"}],"reviews":[]}',
  ],
  [
    'card de deck inexistente',
    '{"app":"nexo-sense","version":1,"decks":[],"cards":[{"id":"c","deckId":"d"}],"reviews":[]}',
  ],
])('recusa %s sem apagar nada', async (_nome, file) => {
  const before = await snapshot()
  await expect(restoreBackup(db, file)).rejects.toThrow()
  expect(await snapshot()).toEqual(before)
})

test('falha no meio da restauração desfaz tudo', async () => {
  const before = await snapshot()
  const file = JSON.parse(await exportBackup(db))
  file.reviews.push(file.reviews[0])
  await expect(restoreBackup(db, JSON.stringify(file))).rejects.toThrow()
  expect(await snapshot()).toEqual(before)
})
