import { t } from './i18n'
import { fromBase64, toBase64 } from './media'

/** Código secreto, criptografia e acesso ao cofre na nuvem. A nuvem nunca recebe o código. */
const URL_BASE = 'https://awktdmjrfcxwlebgfolg.supabase.co/rest/v1/'
// Chave pública por natureza: quem protege os dados são as regras do banco e a criptografia.
const PUBLISHABLE_KEY = 'sb_publishable__AvDY902D7oYzrAs1A1zEw_t3mqG-Ty'
const MAX_SIZE = 2_000_000

// Sem I, L, O e U, que se confundem na leitura. 20 letras são 100 bits.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const CODE_LENGTH = 20

export function newCode(): string {
  const letters = [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map((b) => ALPHABET[b % 32]).join('')
  return letters.match(/.{4}/g)!.join('-')
}

/** Aceita minúsculas, espaços e letras trocadas. Devolve undefined se não for um código. */
export function cleanCode(text: string): string | undefined {
  const letters = text.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  if (letters.length !== CODE_LENGTH || [...letters].some((c) => !ALPHABET.includes(c))) return
  return letters.match(/.{4}/g)!.join('-')
}

export interface Vault {
  id: string
  key: CryptoKey
}

export async function openVault(code: string): Promise<Vault> {
  const encode = (s: string) => new TextEncoder().encode(s)
  const secret = await crypto.subtle.importKey('raw', encode(code), 'HKDF', false, ['deriveBits', 'deriveKey'])
  const derive = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: encode('nexo-sense'), info: encode(info) })
  const id = new Uint8Array(await crypto.subtle.deriveBits(derive('id'), secret, 256))
  return {
    id: [...id].map((b) => b.toString(16).padStart(2, '0')).join(''),
    key: await crypto.subtle.deriveKey(derive('key'), secret, { name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]),
  }
}

const pipe = (data: BlobPart, through: CompressionStream | DecompressionStream) =>
  new Response(new Blob([data]).stream().pipeThrough(through))

async function seal(key: CryptoKey, content: BufferSource): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const secret = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, content)
  const all = new Uint8Array(12 + secret.byteLength)
  all.set(iv)
  all.set(new Uint8Array(secret), 12)
  return toBase64(all)
}

function unseal(key: CryptoKey, data: string): Promise<ArrayBuffer> {
  const bytes = fromBase64(data)
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12))
}

export async function encrypt(key: CryptoKey, text: string): Promise<string> {
  return seal(key, await pipe(text, new CompressionStream('gzip')).arrayBuffer())
}

export async function decrypt(key: CryptoKey, data: string): Promise<string> {
  return pipe(await unseal(key, data), new DecompressionStream('gzip')).text()
}

async function request(vault: Vault, query: string, init: RequestInit = {}, seconds = 20): Promise<Response> {
  try {
    return await fetch(URL_BASE + query, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(seconds * 1000),
      headers: {
        apikey: PUBLISHABLE_KEY,
        'x-vault': vault.id,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
    })
  } catch {
    throw new Error(
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? t('Sem internet agora.')
        : t('Não consegui falar com a nuvem.'),
    )
  }
}

const unavailable = () => new Error(t('A nuvem não respondeu como esperado. Tente de novo mais tarde.'))

export async function pull(vault: Vault): Promise<{ version: number; text: string } | undefined> {
  const response = await request(vault, `vaults?select=version,data&id=eq.${vault.id}`)
  if (!response.ok) throw unavailable()
  const [row] = await response.json()
  if (!row) return
  try {
    return { version: row.version, text: await decrypt(vault.key, row.data) }
  } catch {
    throw new Error(t('Os dados da nuvem não puderam ser lidos.'))
  }
}

/** Só grava se ninguém gravou desde a leitura. Devolve false se outro aparelho chegou antes. */
export async function push(vault: Vault, text: string, previous = 0): Promise<boolean> {
  const data = await encrypt(vault.key, text)
  if (data.length > MAX_SIZE) throw new Error(t('Seus dados passaram do limite da sincronização. Use o backup em arquivo.'))
  const response = previous
    ? await request(vault, `vaults?select=version&id=eq.${vault.id}&version=eq.${previous}`, {
        method: 'PATCH',
        body: JSON.stringify({ version: previous + 1, data, updated_at: new Date().toISOString() }),
      })
    : await request(vault, 'vaults?select=version', { method: 'POST', body: JSON.stringify({ id: vault.id, version: 1, data }) })
  if (response.status === 409) return false
  if (!response.ok) throw unavailable()
  return (await response.json()).length === 1
}

const PAGE = 1000
const PART_SIZE = 1_000_000

export interface CloudMedia {
  id: string
  createdAt: string
  /** Falso quando o envio parou no meio. */
  complete: boolean
}

export async function listMedia(vault: Vault): Promise<CloudMedia[]> {
  const rows: { id: string; part: number; parts: number; created_at: string }[] = []
  for (;;) {
    const query = `vault_media?select=id,part,parts,created_at&vault=eq.${vault.id}&order=id,part&limit=${PAGE}&offset=${rows.length}`
    const response = await request(vault, query)
    if (!response.ok) throw unavailable()
    const page = await response.json()
    rows.push(...page)
    if (page.length < PAGE) break
  }
  const counts = new Map<string, number>()
  for (const { id } of rows) counts.set(id, (counts.get(id) ?? 0) + 1)
  return rows
    .filter((r) => r.part === 0)
    .map((r) => ({ id: r.id, createdAt: r.created_at, complete: counts.get(r.id) === r.parts }))
}

/** O tipo do arquivo vai junto, dentro do conteúdo criptografado. */
export async function uploadMedia(vault: Vault, id: string, type: string, bytes: ArrayBuffer) {
  const name = new TextEncoder().encode(type)
  const content = new Uint8Array(1 + name.length + bytes.byteLength)
  content[0] = name.length
  content.set(name, 1)
  content.set(new Uint8Array(bytes), 1 + name.length)
  const data = await seal(vault.key, content)
  const parts = Math.ceil(data.length / PART_SIZE)
  for (let part = 0; part < parts; part++) {
    const body = JSON.stringify({
      vault: vault.id,
      id,
      part,
      parts,
      data: data.slice(part * PART_SIZE, (part + 1) * PART_SIZE),
    })
    const response = await request(vault, 'vault_media?select=id', { method: 'POST', body }, 60)
    if (response.status === 401 || response.status === 403) {
      throw new Error(t('O espaço da nuvem para imagens e vídeos acabou.'))
    }
    // Outro aparelho está enviando o mesmo arquivo: deixa com ele, para não misturar as partes.
    if (response.status === 409) return
    if (!response.ok) throw unavailable()
  }
}

export async function downloadMedia(vault: Vault, id: string) {
  let data = ''
  for (let part = 0, parts = 1; part < parts; part++) {
    const query = `vault_media?select=data,parts&vault=eq.${vault.id}&id=eq.${id}&part=eq.${part}`
    const response = await request(vault, query, {}, 60)
    if (!response.ok) throw unavailable()
    const [row] = await response.json()
    if (!row) return
    data += row.data
    parts = row.parts
  }
  const content = await unseal(vault.key, data)
  const start = 1 + new Uint8Array(content)[0]
  return { type: new TextDecoder().decode(content.slice(1, start)), bytes: content.slice(start) }
}

export async function removeMedia(vault: Vault, ids: string[]) {
  const query = `vault_media?select=id&vault=eq.${vault.id}&id=in.(${ids.join(',')})`
  const response = await request(vault, query, { method: 'DELETE' })
  if (!response.ok) throw unavailable()
}
