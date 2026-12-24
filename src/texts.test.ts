import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { NexoDB } from './db'
import { addCards, createDeck, editCard, editDeck } from './decks'
import { answer } from './study'
import { countWords, deleteText, loadWords, markWords, MAX_TOTAL, saveText, textWords } from './texts'

let db: NexoDB
beforeEach(() => {
  db = new NexoDB(`textos-${crypto.randomUUID()}`)
})
const status = async (id: string) => (await loadWords(db)).get(id)?.status ?? 'new'

test('a palavra vai de nova a em estudo e a conhecida', async () => {
  const deck = await createDeck(db, 'Inglês')
  await addCards(db, deck, [{ front: 'run\n\nI run.', back: 'correr', word: 'en:run' }])
  const [{ id }] = await db.cards.toArray()
  expect([await status('en:run'), await status('en:walk')]).toEqual(['studying', 'new'])

  const seen: string[] = []
  for (const day of [1, 4, 11]) {
    await answer(db, id, 'easy', new Date(2026, 11, day, 10))
    seen.push(await status('en:run'))
  }
  expect(seen).toEqual(['studying', 'studying', 'known']) // 3, 7 e 14 dias
  await answer(db, id, 'medium', new Date(2026, 11, 25, 10))
  expect(await status('en:run')).toBe('studying')
  await editCard(db, id, { front: 'run!', back: 'correr' })
  expect(await status('en:run')).toBe('studying')
})

test('a marcação manual vale mais e pode ser desfeita', async () => {
  await markWords(db, 'en-US', ['cat', 'dog'], true)
  await markWords(db, 'en-US', ['dog'], false)
  expect([await status('en:cat'), await status('en:dog'), await status('es:cat')]).toEqual(['known', 'new', 'new'])
})

test('reconhece cards antigos com uma palavra só, no idioma do deck', async () => {
  const deck = await createDeck(db, 'Inglês')
  await addCards(db, deck, [{ front: 'House', back: 'casa' }, { front: 'big house', back: 'casa grande' }])
  expect(await status('en:house')).toBe('new')
  await editDeck(db, deck, { name: 'Inglês', frontLang: 'en-GB' })
  expect(await status('en:house')).toBe('studying')
  expect((await loadWords(db)).size).toBe(1)
})

test('conta palavras diferentes de um texto', async () => {
  const id = await saveText(db, { title: ' ', lang: 'en-US', body: 'The cat. The dog and the bird.' })
  const text = (await db.texts.get(id))!
  expect(text.title).toBe('The cat. The dog and the bird.')
  await markWords(db, 'en-US', ['the', 'cat'], true)
  expect(countWords(await loadWords(db), textWords(text), text.lang)).toEqual({ new: 3, studying: 0, known: 2 })
})

test('limita o tamanho dos textos, para não travar a sincronização', async () => {
  await expect(saveText(db, { title: '', lang: 'en-US', body: '  ' })).rejects.toThrow()
  await expect(saveText(db, { title: '', lang: 'en-US', body: 'a'.repeat(100_001) })).rejects.toThrow()
  const body = 'a'.repeat(100_000)
  for (let i = 0; i < MAX_TOTAL / 100_000; i++) await saveText(db, { title: `${i}`, lang: 'en-US', body })
  await expect(saveText(db, { title: '', lang: 'en-US', body: 'mais um' })).rejects.toThrow()
  const [first] = await db.texts.toArray()
  await saveText(db, { ...first, title: 'novo título' }, first.id)
  expect((await db.texts.get(first.id))!.createdAt).toBe(first.createdAt)
  await deleteText(db, first.id)
  await saveText(db, { title: '', lang: 'en-US', body: 'agora cabe' })
})

test('textos e palavras vão no backup; um backup antigo não os apaga', async () => {
  const old = JSON.parse(await exportBackup(db))
  delete old.texts
  delete old.words
  await saveText(db, { title: 'T', lang: 'en-US', body: 'Hello' })
  await markWords(db, 'en-US', ['hello'], true)
  const file = await exportBackup(db)
  await restoreBackup(db, JSON.stringify(old))
  expect([await db.texts.count(), await db.words.count()]).toEqual([1, 1])
  await Promise.all([db.texts.clear(), db.words.clear()])
  await restoreBackup(db, file)
  expect((await db.texts.toArray())[0].body).toBe('Hello')
  expect(await status('en:hello')).toBe('known')
})
