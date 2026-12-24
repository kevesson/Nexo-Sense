import 'fake-indexeddb/auto'
import { State } from 'ts-fsrs'
import { beforeEach, expect, test } from 'vitest'
import { NexoDB } from './db'
import { addCards, createDeck, deleteCard, deleteDeck, editCard } from './decks'
import { answer, BATCH_SIZE, dayStart, getBatch, pickNext } from './study'

let db: NexoDB
let deck: string
const morning = new Date(2026, 11, 24, 10)
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms)
const MIN = 60_000
const DAY = 24 * 60 * MIN
const texts = (n: number) => Array.from({ length: n }, (_, i) => ({ front: `f${i}`, back: `b${i}` }))
const load = async (ids: string[]) => (await db.cards.bulkGet(ids)).filter((c) => c !== undefined)

beforeEach(async () => {
  db = new NexoDB(`test-${crypto.randomUUID()}`)
  deck = await createDeck(db, ' Inglês ', morning)
})

test('o dia vira às 4h', () => {
  expect(dayStart(new Date(2026, 11, 25, 3, 59))).toEqual(new Date(2026, 11, 24, 4))
  expect(dayStart(new Date(2026, 11, 25, 4))).toEqual(new Date(2026, 11, 25, 4))
})

test('limita os novos por dia, na ordem do arquivo, e libera mais no dia seguinte', async () => {
  await addCards(db, deck, texts(30), morning)
  const now = plus(morning, MIN)
  const first = await getBatch(db, now, 10)
  expect((await load(first)).map((c) => c.front)).toEqual(texts(10).map((t) => t.front))
  for (const id of first) await answer(db, id, true, now)
  const fresh = async (at: Date) =>
    (await load(await getBatch(db, at, 10))).filter((c) => c.fsrs.state === State.New).length
  expect(await fresh(plus(now, MIN))).toBe(0)
  expect(await fresh(new Date(2026, 11, 25, 3))).toBe(0)
  expect(await fresh(new Date(2026, 11, 25, 5))).toBe(10)
})

test('muitos atrasados viram um lote pequeno, os mais antigos primeiro e sem novos', async () => {
  await addCards(db, deck, texts(40), morning)
  const all = (await db.cards.toArray()).sort((a, b) => a.due.localeCompare(b.due))
  for (const [i, c] of all.slice(0, 35).entries()) {
    const at = plus(morning, i * 1000)
    await answer(db, c.id, true, at)
    await answer(db, c.id, true, plus(at, 10 * MIN))
  }
  const later = plus(morning, 60 * DAY)
  const batch = await load(await getBatch(db, later, 10))
  expect(batch).toHaveLength(BATCH_SIZE)
  expect(batch.every((c) => c.fsrs.state === State.Review)).toBe(true)
  expect(batch.map((c) => c.due)).toEqual(batch.map((c) => c.due).sort())
})

test('"Não lembrei" volta na mesma sessão; lembrar conclui o card por hoje', async () => {
  await addCards(db, deck, texts(2), morning)
  let now = plus(morning, MIN)
  const ids = await getBatch(db, now, 10)
  await answer(db, ids[0], false, now)
  expect(pickNext(await load(ids), now, ids[0])!.id).toBe(ids[1])

  let last = ids[0]
  let steps = 0
  for (;;) {
    now = plus(now, 5000)
    const next = pickNext(await load(ids), now, last)
    if (!next) break
    last = next.id
    await answer(db, last, true, now)
    if (++steps > 10) throw new Error('a sessão não termina')
  }
  for (const c of await load(ids)) {
    expect(c.fsrs.state).toBe(State.Review)
    expect(c.fsrs.due.getTime()).toBeGreaterThanOrEqual(now.getTime() + DAY - MIN)
    expect(c.due).toBe(c.fsrs.due.toISOString())
  }
  expect(await getBatch(db, now, 10)).toEqual([])
  expect(await db.reviews.count()).toBe(steps + 1)
})

test('estuda só o deck escolhido', async () => {
  const other = await createDeck(db, 'História', morning)
  await addCards(db, deck, texts(3), morning)
  await addCards(db, other, texts(2), morning)
  expect(await getBatch(db, plus(morning, MIN), 10, other)).toHaveLength(2)
  expect(await getBatch(db, plus(morning, MIN), 10)).toHaveLength(5)
})

test('editar mantém o agendamento; excluir leva o histórico junto', async () => {
  await addCards(db, deck, texts(2), morning)
  const [a, b] = await db.cards.toArray()
  await answer(db, a.id, true, morning)
  await answer(db, b.id, true, morning)
  const before = (await db.cards.get(a.id))!.fsrs
  await editCard(db, a.id, { front: 'novo', back: 'texto' })
  expect(await db.cards.get(a.id)).toMatchObject({ front: 'novo', fsrs: before })
  await deleteCard(db, a.id)
  expect(await db.reviews.count()).toBe(1)
  await deleteDeck(db, deck)
  expect([await db.decks.count(), await db.cards.count(), await db.reviews.count()]).toEqual([0, 0, 0])
})
