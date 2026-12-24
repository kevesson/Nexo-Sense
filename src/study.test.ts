import 'fake-indexeddb/auto'
import { createEmptyCard, State } from 'ts-fsrs'
import { beforeEach, expect, test } from 'vitest'
import { NexoDB } from './db'
import { addCards, createDeck, deleteCard, deleteDeck, editCard } from './decks'
import { answer, BATCH_SIZE, dayStart, easyDays, getBatch, getWaiting, pickNext, type Answer } from './study'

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
  for (const id of first) await answer(db, id, 'medium', now)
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
    await answer(db, c.id, 'medium', at)
  }
  const later = plus(morning, 60 * DAY)
  const batch = await load(await getBatch(db, later, 10))
  expect(batch).toHaveLength(BATCH_SIZE)
  expect(batch.every((c) => c.fsrs.state === State.Review)).toBe(true)
  expect(batch.map((c) => c.due)).toEqual(batch.map((c) => c.due).sort())
})

test('Difícil só volta depois de 10 minutos', async () => {
  await addCards(db, deck, texts(2), morning)
  const now = plus(morning, MIN)
  const ids = await getBatch(db, now, 10)
  await answer(db, ids[0], 'hard', now)
  expect(pickNext(await load(ids), now, ids[0])!.id).toBe(ids[1])
  await answer(db, ids[1], 'medium', now)

  const before = plus(now, 9 * MIN)
  expect(pickNext(await load(ids), before)).toBeUndefined()
  expect(await getBatch(db, before, 10)).toEqual([])
  expect(await getWaiting(db, before)).toEqual({ cards: 1, minutes: 1 })
  expect(await getWaiting(db, before, 'outro')).toBeUndefined()

  const after = plus(now, 10 * MIN + 1)
  expect(await getBatch(db, after, 10)).toEqual([ids[0]])
  expect(await getWaiting(db, after)).toBeUndefined()
})

test('Médio volta no dia seguinte; Fácil em 3, 7, 14, 21, 28 dias', async () => {
  await addCards(db, deck, texts(1), morning)
  const [{ id }] = await db.cards.toArray()
  let day = 24
  const at = (d: number, hour = 22) => new Date(2026, 11, d, hour)
  const nextIn = async (reply: Answer) => {
    await answer(db, id, reply, at(day))
    const card = (await db.cards.get(id))!
    expect(card.due).toBe(card.fsrs.due.toISOString())
    for (let days = 0; days < 60; days++) {
      // Já aparece de manhã, mesmo que a resposta tenha sido à noite.
      if ((await getBatch(db, at(day + days, days ? 5 : 23), 10)).length) {
        day += days
        return days
      }
    }
  }
  expect(await nextIn('easy')).toBe(3)
  expect(await nextIn('easy')).toBe(7)
  expect(await nextIn('easy')).toBe(14)
  expect(await nextIn('easy')).toBe(21)
  expect(await nextIn('easy')).toBe(28)
  expect(await nextIn('medium')).toBe(1)
  expect(await nextIn('easy')).toBe(3)
  expect(await nextIn('hard')).toBe(0)
  expect(await nextIn('easy')).toBe(3)
})

test('cards com intervalos da regra antiga entram na nova sem pular etapas', () => {
  const days = (scheduled_days: number) => easyDays({ ...createEmptyCard(), scheduled_days })
  expect([0, 1, 2, 3, 5, 7, 9, 16, 30].map(days)).toEqual([3, 3, 3, 7, 7, 14, 14, 21, 35])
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
  await answer(db, a.id, 'medium', morning)
  await answer(db, b.id, 'medium', morning)
  const before = (await db.cards.get(a.id))!.fsrs
  await editCard(db, a.id, { front: 'novo', back: 'texto' })
  expect(await db.cards.get(a.id)).toMatchObject({ front: 'novo', fsrs: before })
  await deleteCard(db, a.id)
  expect(await db.reviews.count()).toBe(1)
  await deleteDeck(db, deck)
  expect([await db.decks.count(), await db.cards.count(), await db.reviews.count()]).toEqual([0, 0, 0])
})
