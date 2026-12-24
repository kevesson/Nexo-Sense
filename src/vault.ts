/** Código secreto, criptografia e acesso ao cofre na nuvem. A nuvem nunca recebe o código. */
const URL_BASE = 'https://awktdmjrfcxwlebgfolg.supabase.co/rest/v1/vaults'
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

export async function encrypt(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const packed = await pipe(text, new CompressionStream('gzip')).arrayBuffer()
  const secret = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, packed))
  let binary = ''
  for (const part of [iv, secret]) for (const byte of part) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export async function decrypt(key: CryptoKey, data: string): Promise<string> {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
  const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12))
  return pipe(packed, new DecompressionStream('gzip')).text()
}

async function request(vault: Vault, query: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(URL_BASE + query, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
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
        ? 'Sem internet agora.'
        : 'Não consegui falar com a nuvem.',
    )
  }
}

const unavailable = () => new Error('A nuvem não respondeu como esperado. Tente de novo mais tarde.')

export async function pull(vault: Vault): Promise<{ version: number; text: string } | undefined> {
  const response = await request(vault, `?select=version,data&id=eq.${vault.id}`)
  if (!response.ok) throw unavailable()
  const [row] = await response.json()
  if (!row) return
  try {
    return { version: row.version, text: await decrypt(vault.key, row.data) }
  } catch {
    throw new Error('Os dados da nuvem não puderam ser lidos.')
  }
}

/** Só grava se ninguém gravou desde a leitura. Devolve false se outro aparelho chegou antes. */
export async function push(vault: Vault, text: string, previous = 0): Promise<boolean> {
  const data = await encrypt(vault.key, text)
  if (data.length > MAX_SIZE) throw new Error('Seus dados passaram do limite da sincronização. Use o backup em arquivo.')
  const response = previous
    ? await request(vault, `?select=version&id=eq.${vault.id}&version=eq.${previous}`, {
        method: 'PATCH',
        body: JSON.stringify({ version: previous + 1, data, updated_at: new Date().toISOString() }),
      })
    : await request(vault, '?select=version', { method: 'POST', body: JSON.stringify({ id: vault.id, version: 1, data }) })
  if (response.status === 409) return false
  if (!response.ok) throw unavailable()
  return (await response.json()).length === 1
}
