import Dexie from 'dexie'
import { useSyncExternalStore } from 'react'
import { BACKUP_VERSION, parseBackup, takeSnapshot } from './backup'
import { db as appDb, type NexoDB } from './db'
import { t } from './i18n'
import { cleanMedia, usedMedia } from './media'
import { canonical, merge, type Snapshot } from './merge'
import {
  cleanCode,
  downloadMedia,
  listMedia,
  newCode,
  openVault,
  pull,
  push,
  removeMedia,
  uploadMedia,
  type Vault,
} from './vault'

const KEY = 'nexo-sense:sync'

function parseRemote(text: string): Snapshot {
  if (JSON.parse(text).version > BACKUP_VERSION) throw new Error(t('Atualize o app neste aparelho para sincronizar.'))
  const data = parseBackup(text)
  return { ...data, deleted: data.deleted ?? [], archive: data.archive ?? [] }
}

/** Lê, junta e grava de uma vez, para não perder uma resposta dada no meio. */
async function mergeInto(db: NexoDB, remote?: Snapshot): Promise<Snapshot> {
  return db.transaction('rw', [db.decks, db.cards, db.reviews, db.deleted, db.archive], async () => {
    const local = await takeSnapshot(db)
    if (!remote) return local
    const merged = merge(local, remote)
    for (const name of ['decks', 'cards', 'reviews', 'deleted', 'archive'] as const) {
      const before = new Set<unknown>(local[name])
      const kept = new Set(merged[name].map((x) => x.id))
      const changed = merged[name].filter((x) => !before.has(x))
      const gone = local[name].filter((x) => !kept.has(x.id)).map((x) => x.id)
      if (changed.length) await db.table(name).bulkPut(changed)
      if (gone.length) await db.table(name).bulkDelete(gone)
    }
    return { ...local, ...merged }
  })
}

const DAY = 86_400_000

/** Envia e baixa só o que falta de cada lado. Vem depois dos cards, que não dependem disto. */
async function syncMedia(db: NexoDB, vault: Vault) {
  const used = usedMedia(await db.cards.toArray())
  const here = new Set(await db.media.toCollection().primaryKeys())
  const cloud = await listMedia(vault)
  const there = new Set(cloud.filter((m) => m.complete).map((m) => m.id))
  // Envio que parou no meio: recomeça, se passou tempo suficiente para não ser um em andamento.
  const broken = cloud.filter(
    (m) => !m.complete && here.has(m.id) && Date.now() - Date.parse(m.createdAt) > 5 * 60_000,
  )
  if (broken.length) await removeMedia(vault, broken.slice(0, 100).map((m) => m.id))
  for (const id of used) {
    if (here.has(id) && !there.has(id)) {
      const media = await db.media.get(id)
      if (media) await uploadMedia(vault, id, media.type, media.bytes)
    } else if (!here.has(id) && there.has(id)) {
      const media = await downloadMedia(vault, id)
      if (media) await db.media.put({ id, ...media, createdAt: new Date().toISOString() })
    }
  }
  // Um dia de folga: outro aparelho pode ter acabado de enviar algo que ainda não vi.
  const old = cloud.filter((m) => !used.has(m.id) && Date.now() - Date.parse(m.createdAt) > DAY).map((m) => m.id)
  if (old.length) await removeMedia(vault, old.slice(0, 100))
  await cleanMedia(db)
}

/** Uma falha aqui não desfaz a sincronização dos cards: vira só um aviso. */
async function tryMedia(db: NexoDB, vault: Vault): Promise<string | undefined> {
  try {
    await syncMedia(db, vault)
  } catch (e) {
    return e instanceof Error ? e.message : t('Não foi possível sincronizar.')
  }
}

/** Uma sincronização completa. Devolve um aviso se os cards foram, mas alguma imagem não. `mustExist` evita criar um cofre vazio com um código digitado errado. */
export async function syncOnce(db: NexoDB, code: string, mustExist = false): Promise<string | undefined> {
  const vault = await openVault(code)
  for (let attempt = 0; attempt < 5; attempt++) {
    const found = await pull(vault)
    if (!found && mustExist) throw new Error(t('Código não encontrado. Confira se digitou igual ao outro aparelho.'))
    const remote = found && parseRemote(found.text)
    const merged = await mergeInto(db, remote)
    if (remote && canonical(remote) === canonical(merged)) return tryMedia(db, vault)
    if (await push(vault, JSON.stringify(merged), found?.version)) return tryMedia(db, vault)
  }
  throw new Error(t('Outro aparelho está sincronizando. Tente de novo em instantes.'))
}

export interface SyncState {
  code?: string
  lastSyncAt?: string
  busy: boolean
  error?: string
}

function load(): SyncState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const code = typeof saved.code === 'string' ? cleanCode(saved.code) : undefined
    return { code, lastSyncAt: code && saved.lastSyncAt, busy: false }
  } catch {
    return { busy: false }
  }
}

let state: SyncState = typeof localStorage === 'undefined' ? { busy: false } : load()
let again = false
const listeners = new Set<() => void>()

function setState(change: Partial<SyncState>) {
  state = { ...state, ...change }
  if (state.code) localStorage.setItem(KEY, JSON.stringify({ code: state.code, lastSyncAt: state.lastSyncAt }))
  else localStorage.removeItem(KEY)
  listeners.forEach((notify) => notify())
}

export const useSync = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => state,
  )

async function run(code: string, mustExist?: boolean) {
  setState({ busy: true, error: undefined })
  try {
    const warning = await syncOnce(appDb, code, mustExist)
    const problem = warning && `${t('Os cards foram sincronizados, mas faltam imagens ou vídeos.')} ${warning}`
    setState({ code, busy: false, lastSyncAt: new Date().toISOString(), error: problem })
  } catch (e) {
    setState({ busy: false, error: e instanceof Error ? e.message : t('Não foi possível sincronizar.') })
  }
}

export async function syncNow() {
  if (!state.code) return
  if (state.busy) {
    again = true
    return
  }
  do {
    again = false
    await run(state.code)
  } while (again && state.code && !state.error)
}

export async function activate() {
  if (!state.busy) await run(newCode())
}

export async function connect(text: string) {
  if (state.busy) return
  const code = cleanCode(text)
  if (code) await run(code, true)
  else setState({ error: t('O código tem 20 letras e números. Confira e tente de novo.') })
}

/** Os dados continuam no aparelho e na nuvem; só a ligação é desfeita. */
export function disconnect() {
  if (!state.busy) setState({ code: undefined, lastSyncAt: undefined, error: undefined })
}

/** Sincroniza ao abrir, ao voltar para o app, ao recuperar a internet e após mudanças. */
export function startAutoSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const now = () => void syncNow()
  const onVisible = () => document.visibilityState === 'visible' && now()
  const onChange = () => {
    clearTimeout(timer)
    timer = setTimeout(now, 4000)
  }
  now()
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', now)
  Dexie.on('storagemutated', onChange)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', now)
    Dexie.on.storagemutated.unsubscribe(onChange)
  }
}
