import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { NexoDB } from './db'
import { addCards, createDeck, deleteCard, deleteDeck, editCard } from './decks'
import { answer } from './study'
import { syncOnce } from './sync'
import { cleanCode, decrypt, encrypt, newCode, openVault } from './vault'

let mac: NexoDB
let phone: NexoDB
let code: string
let rows: Map<string, { version: number; data: string }>
let beforePatch: (() => Promise<void>) | undefined
let writes: number

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  mac = new NexoDB(`mac-${crypto.randomUUID()}`)
  phone = new NexoDB(`phone-${crypto.randomUUID()}`)
  code = newCode()
  rows = new Map()
  writes = 0
  beforePatch = undefined
  // Nuvem de mentira com as mesmas regras de versão do banco.
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const id = (init.headers as Record<string, string>)['x-vault']
    const body = init.body ? JSON.parse(init.body as string) : undefined
    if (init.method === 'POST') {
      if (rows.has(id)) return reply({}, 409)
      writes++
      rows.set(id, { version: 1, data: body.data })
      return reply([{ version: 1 }], 201)
    }
    if (init.method === 'PATCH') {
      const hook = beforePatch
      beforePatch = undefined
      await hook?.()
      if (rows.get(id)?.version !== Number(url.match(/version=eq\.(\d+)/)![1])) return reply([])
      writes++
      rows.set(id, body)
      return reply([{ version: body.version }])
    }
    return reply(rows.has(id) ? [rows.get(id)] : [])
  })
})
afterEach(() => vi.unstubAllGlobals())

const fronts = async (db: NexoDB) => (await db.cards.toArray()).map((c) => c.front).sort()
const both = async () => {
  await syncOnce(mac, code)
  await syncOnce(phone, code)
  await syncOnce(mac, code)
}
const later = () => new Promise((r) => setTimeout(r, 3))

test('decks criados em cada aparelho aparecem nos dois', async () => {
  await addCards(mac, await createDeck(mac, 'Mac'), [{ front: 'a', back: '1' }])
  await addCards(phone, await createDeck(phone, 'iPhone'), [{ front: 'b', back: '2' }, { front: 'c', back: '3' }])
  await both()
  expect(await fronts(mac)).toEqual(['a', 'b', 'c'])
  expect(await fronts(phone)).toEqual(['a', 'b', 'c'])
  expect((await phone.cards.toArray())[0].fsrs.due).toBeInstanceOf(Date)
  const before = writes
  await both()
  expect(writes).toBe(before)
})

test('edição em um aparelho e estudo no outro são mantidos', async () => {
  await addCards(mac, await createDeck(mac, 'D'), [{ front: 'velho', back: '1' }])
  await both()
  const [{ id }] = await mac.cards.toArray()
  await later()
  await answer(phone, id, true)
  await later()
  await editCard(mac, id, { front: 'novo', back: '1' })
  await both()
  for (const db of [mac, phone]) {
    const card = (await db.cards.get(id))!
    expect([card.front, card.fsrs.reps, await db.reviews.count()]).toEqual(['novo', 1, 1])
    expect(card.due).toBe(card.fsrs.due.toISOString())
  }
})

test('exclusões chegam ao outro aparelho e não voltam', async () => {
  const deck = await createDeck(mac, 'D')
  await addCards(mac, deck, [{ front: 'a', back: '1' }, { front: 'b', back: '2' }])
  const other = await createDeck(mac, 'Outro')
  await both()
  await later()
  await deleteCard(phone, (await phone.cards.filter((c) => c.front === 'a').first())!.id)
  await deleteDeck(mac, other)
  await syncOnce(phone, code)
  await both()
  for (const db of [mac, phone]) {
    expect(await fronts(db)).toEqual(['b'])
    expect(await db.decks.count()).toBe(1)
  }
})

test('se outro aparelho grava no meio, tenta de novo sem perder nada', async () => {
  await createDeck(mac, 'Base')
  await both()
  await createDeck(mac, 'Mac')
  await createDeck(phone, 'iPhone')
  beforePatch = () => syncOnce(phone, code)
  await both()
  expect((await mac.decks.toArray()).map((d) => d.name).sort()).toEqual(['Base', 'Mac', 'iPhone'])
  expect(await phone.decks.count()).toBe(3)
})

test('restaurar um backup desfaz exclusões também na nuvem', async () => {
  await addCards(mac, await createDeck(mac, 'D'), [{ front: 'a', back: '1' }])
  const file = await exportBackup(mac)
  await both()
  await later()
  await deleteDeck(phone, (await phone.decks.toArray())[0].id)
  await syncOnce(phone, code)
  await later()
  await restoreBackup(mac, file, true)
  await both()
  expect(await fronts(phone)).toEqual(['a'])
})

test('código errado não cria cofre nem altera dados', async () => {
  await createDeck(mac, 'D')
  await expect(syncOnce(mac, code, true)).rejects.toThrow('Código não encontrado')
  expect(rows.size).toBe(0)
})

test('o código aceita erros comuns, e só ele abre os dados', async () => {
  expect(cleanCode(` ${code.toLowerCase().replaceAll('-', ' ')} `)).toBe(code)
  expect(cleanCode('ABCD')).toBeUndefined()
  const vault = await openVault(code)
  const data = await encrypt(vault.key, 'olá')
  expect(await decrypt(vault.key, data)).toBe('olá')
  await expect(decrypt((await openVault(newCode())).key, data)).rejects.toThrow()
})
