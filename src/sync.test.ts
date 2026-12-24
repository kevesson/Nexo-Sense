import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { exportBackup, restoreBackup } from './backup'
import { NexoDB } from './db'
import { addCards, createDeck, deleteCard, deleteDeck, editCard } from './decks'
import { cleanMedia, saveMedia } from './media'
import { answer } from './study'
import { syncOnce } from './sync'
import { deleteText, markWords, saveText } from './texts'
import { cleanCode, decrypt, encrypt, newCode, openVault } from './vault'

let mac: NexoDB
let phone: NexoDB
let code: string
let rows: Map<string, { version: number; data: string }>
let beforePatch: (() => Promise<unknown>) | undefined
let writes: number
let files: Map<string, { id: string; part: number; parts: number; data: string; created_at: string }>
let mediaStatus: number

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  mac = new NexoDB(`mac-${crypto.randomUUID()}`)
  phone = new NexoDB(`phone-${crypto.randomUUID()}`)
  code = newCode()
  rows = new Map()
  writes = 0
  files = new Map()
  mediaStatus = 200
  beforePatch = undefined
  // Nuvem de mentira com as mesmas regras de versão do banco.
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const id = (init.headers as Record<string, string>)['x-vault']
    const body = init.body ? JSON.parse(init.body as string) : undefined
    if (url.includes('/vault_media')) {
      if (mediaStatus !== 200) return reply({}, mediaStatus)
      if (init.method === 'POST') {
        if (files.has(`${body.id}/${body.part}`)) return reply({}, 409)
        files.set(`${body.id}/${body.part}`, { ...body, created_at: new Date().toISOString() })
        return reply([{ id: body.id }], 201)
      }
      if (init.method === 'DELETE') {
        const ids = url.match(/in\.\((.*)\)/)![1].split(',')
        for (const [key, f] of files) if (ids.includes(f.id)) files.delete(key)
        return reply([])
      }
      const one = url.match(/&id=eq\.(.*)&part=eq\.(\d+)/)
      return reply(one ? [files.get(`${one[1]}/${one[2]}`)] : [...files.values()])
    }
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
  await answer(phone, id, 'medium')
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

test('imagens chegam ao outro aparelho, vão no backup e são apagadas sem uso', async () => {
  const bytes = new Uint8Array(1_600_000).map((_, i) => i % 251)
  const frontMedia = await saveMedia(mac, new Blob([bytes], { type: 'image/webp' }))
  await addCards(mac, await createDeck(mac, 'D'), [{ front: '', back: 'gato', frontMedia }])
  await both()
  const got = (await phone.media.get(frontMedia))!
  expect(got.type).toBe('image/webp')
  expect(new Uint8Array(got.bytes)).toEqual(bytes)
  expect(files.size).toBe(3)

  // Envio interrompido há um tempo: refaz inteiro.
  files.delete(`${frontMedia}/2`)
  for (const f of files.values()) f.created_at = new Date(Date.now() - 3_600_000).toISOString()
  await syncOnce(mac, code)
  expect(files.size).toBe(3)

  const file = await exportBackup(phone)
  const fresh = new NexoDB(`fresh-${crypto.randomUUID()}`)
  await restoreBackup(fresh, file)
  expect(new Uint8Array((await fresh.media.get(frontMedia))!.bytes)).toEqual(bytes)

  await later()
  await deleteCard(mac, (await mac.cards.toArray())[0].id)
  await syncOnce(mac, code)
  expect(files.size).toBe(3) // recente: espera um dia
  for (const f of files.values()) f.created_at = '2026-01-01T00:00:00Z'
  await syncOnce(mac, code)
  expect(files.size).toBe(0)
  await cleanMedia(mac)
  expect(await mac.media.count()).toBe(1)
  await cleanMedia(mac, Date.now() + 2 * 3_600_000)
  expect(await mac.media.count()).toBe(0)
}, 20_000) // arquivo grande: demora com o computador ocupado

test('dias estudados sobrevivem quando o card é excluído em outro aparelho', async () => {
  await addCards(mac, await createDeck(mac, 'D'), [{ front: 'a', back: '1' }])
  await both()
  const [{ id }] = await mac.cards.toArray()
  await answer(phone, id, 'medium')
  await later()
  await deleteCard(mac, id)
  await both()
  for (const db of [mac, phone]) {
    expect([await db.cards.count(), await db.reviews.count(), await db.archive.count()]).toEqual([0, 0, 1])
  }
})

test('falha nas imagens vira aviso e não impede os cards', async () => {
  const frontMedia = await saveMedia(mac, new Blob(['x'], { type: 'image/webp' }))
  await addCards(mac, await createDeck(mac, 'D'), [{ front: 'a', back: '1', frontMedia }])
  mediaStatus = 500
  expect(await syncOnce(mac, code)).toContain('nuvem')
  expect(await syncOnce(phone, code, true)).toContain('nuvem')
  expect(await fronts(phone)).toEqual(['a'])
  mediaStatus = 200
  expect(await syncOnce(mac, code)).toBeUndefined()
  expect(await syncOnce(phone, code)).toBeUndefined()
  expect(await phone.media.count()).toBe(1)
})

test('textos e palavras chegam ao outro aparelho, e um app antigo não os apaga', async () => {
  const id = await saveText(mac, { title: 'T', lang: 'en-US', body: 'Hello world' })
  await saveText(phone, { title: 'P', lang: 'en-US', body: 'Bye' })
  await markWords(mac, 'en-US', ['hello'], true)
  await both()
  expect((await phone.texts.toArray()).map((x) => x.title).sort()).toEqual(['P', 'T'])
  await later()
  await markWords(phone, 'en-US', ['hello'], false)
  await syncOnce(phone, code)
  await syncOnce(mac, code)
  expect((await mac.words.get('en:hello'))!.known).toBe(false)

  // O app antigo regrava a nuvem sem conhecer textos e palavras.
  const vault = await openVault(code)
  const row = [...rows.values()][0]
  const data = JSON.parse(await decrypt(vault.key, row.data))
  delete data.texts
  delete data.words
  rows.set(vault.id, { version: row.version + 1, data: await encrypt(vault.key, JSON.stringify(data)) })
  await both()
  expect([await mac.texts.count(), await phone.texts.count(), await phone.words.count()]).toEqual([2, 2, 1])

  await later()
  await deleteText(mac, id)
  await both()
  expect((await phone.texts.toArray()).map((x) => x.title)).toEqual(['P'])
})
