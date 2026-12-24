import Dexie from 'dexie'
import { useSyncExternalStore } from 'react'
import { BACKUP_VERSION, parseBackup, takeSnapshot } from './backup'
import { db as appDb, type NexoDB } from './db'
import { canonical, merge, type Snapshot } from './merge'
import { cleanCode, newCode, openVault, pull, push } from './vault'

const KEY = 'nexo-sense:sync'

function parseRemote(text: string): Snapshot {
  if (JSON.parse(text).version > BACKUP_VERSION) throw new Error('Atualize o app neste aparelho para sincronizar.')
  const data = parseBackup(text)
  return { ...data, deleted: data.deleted ?? [] }
}

/** Lê, junta e grava de uma vez, para não perder uma resposta dada no meio. */
async function mergeInto(db: NexoDB, remote?: Snapshot): Promise<Snapshot> {
  return db.transaction('rw', db.decks, db.cards, db.reviews, db.deleted, async () => {
    const local = await takeSnapshot(db)
    if (!remote) return local
    const merged = merge(local, remote)
    for (const name of ['decks', 'cards', 'reviews', 'deleted'] as const) {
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

/** Uma sincronização completa. `mustExist` evita criar um cofre vazio com um código digitado errado. */
export async function syncOnce(db: NexoDB, code: string, mustExist = false): Promise<void> {
  const vault = await openVault(code)
  for (let attempt = 0; attempt < 5; attempt++) {
    const found = await pull(vault)
    if (!found && mustExist) throw new Error('Código não encontrado. Confira se digitou igual ao outro aparelho.')
    const remote = found && parseRemote(found.text)
    const merged = await mergeInto(db, remote)
    if (remote && canonical(remote) === canonical(merged)) return
    if (await push(vault, JSON.stringify(merged), found?.version)) return
  }
  throw new Error('Outro aparelho está sincronizando. Tente de novo em instantes.')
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
    await syncOnce(appDb, code, mustExist)
    setState({ code, busy: false, lastSyncAt: new Date().toISOString() })
  } catch (e) {
    setState({ busy: false, error: e instanceof Error ? e.message : 'Não foi possível sincronizar.' })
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
  else setState({ error: 'O código tem 20 letras e números. Confira e tente de novo.' })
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
