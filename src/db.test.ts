import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { expect, test } from 'vitest'
import { NexoDB } from './db'

test('quem já usava a versão 1 do banco não perde nada ao atualizar', async () => {
  const old = new Dexie('atualizacao')
  old.version(1).stores({
    decks: 'id',
    cards: 'id, deckId, due, [deckId+due]',
    reviews: 'id, cardId, reviewedAt',
  })
  await old.table('decks').add({ id: 'd', name: 'Meu deck' })
  await old.table('cards').add({ id: 'c', deckId: 'd', due: '2026-12-24' })
  await old.table('reviews').add({ id: 'r', cardId: 'c' })
  old.close()

  const db = new NexoDB('atualizacao')
  expect((await db.decks.get('d'))!.name).toBe('Meu deck')
  expect(await db.cards.where('deckId').equals('d').count()).toBe(1)
  expect(await db.reviews.count()).toBe(1)
  expect([await db.deleted.count(), await db.texts.count(), await db.words.count()]).toEqual([0, 0, 0])
})
