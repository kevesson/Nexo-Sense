import { State } from 'ts-fsrs'
import type { Card, Deck, NexoDB, StudyText } from './db'
import { t } from './i18n'
import { baseLang, cleanText, MAX_TEXT, uniqueWords, wordKey } from './reading'

/** Card no Fácil com 14 dias ou mais: a palavra passa a contar como conhecida. */
export const KNOWN_DAYS = 14
/** Soma de todos os textos. Deixa folga para os cards nos 2 MB da nuvem. */
export const MAX_TOTAL = 1_200_000

export type Status = 'new' | 'studying' | 'known'
export type TextInput = Pick<StudyText, 'title' | 'lang' | 'body'>

export async function saveText(db: NexoDB, input: TextInput, id?: string): Promise<string> {
  const body = cleanText(input.body)
  if (!body) throw new Error(t('Não encontrei texto para ler.'))
  if (body.length > MAX_TEXT) throw new Error(t('Este texto é longo demais. Divida em partes de até 100 mil letras.'))
  const at = new Date().toISOString()
  return db.transaction('rw', db.texts, async () => {
    const all = await db.texts.toArray()
    const others = all.filter((x) => x.id !== id).reduce((sum, x) => sum + x.body.length, 0)
    if (others + body.length > MAX_TOTAL) throw new Error(t('Seus textos ocupam todo o espaço. Exclua algum que já leu.'))
    const before = all.find((x) => x.id === id)
    const title = input.title.trim() || body.split('\n')[0].slice(0, 60)
    const text = { id: id ?? crypto.randomUUID(), title, lang: input.lang, body, createdAt: before?.createdAt ?? at, updatedAt: at }
    await db.texts.put(text)
    return text.id
  })
}

export async function deleteText(db: NexoDB, id: string) {
  await db.transaction('rw', [db.texts, db.deleted], async () => {
    await db.texts.delete(id)
    await db.deleted.put({ id, deletedAt: new Date().toISOString() })
  })
}

/** Marcação feita por você. Vale mais que o andamento do card. */
export async function markWords(db: NexoDB, lang: string, words: string[], known: boolean) {
  const updatedAt = new Date().toISOString()
  const base = baseLang(lang)
  await db.words.bulkPut(words.map((word) => ({ id: `${base}:${word}`, known, updatedAt })))
}

export interface WordInfo {
  status: Status
  card?: Card
}

const isMature = (c: Card) => c.fsrs.state === State.Review && c.fsrs.scheduled_days >= KNOWN_DAYS

/** A palavra de um card: guardada ao criar pelo texto, ou a frente, se for uma palavra só. */
function cardWord(card: Card, deck?: Deck): string | undefined {
  if (card.word) return card.word
  const front = card.front.trim()
  if (!deck?.frontLang || !front || /[\s{]/.test(front)) return
  return `${baseLang(deck.frontLang)}:${wordKey(front, deck.frontLang)}`
}

/** Tudo o que se sabe de cada palavra, por `idioma:palavra`. Ausente: palavra nova. */
export async function loadWords(db: NexoDB): Promise<Map<string, WordInfo>> {
  const [decks, cards, marks] = await Promise.all([db.decks.toArray(), db.cards.toArray(), db.words.toArray()])
  const byId = new Map(decks.map((d) => [d.id, d]))
  const words = new Map<string, WordInfo>()
  for (const card of cards) {
    const id = cardWord(card, byId.get(card.deckId))
    if (!id) continue
    const known = isMature(card)
    if (!words.has(id) || known) words.set(id, { status: known ? 'known' : 'studying', card })
  }
  for (const { id, known } of marks) {
    const card = words.get(id)?.card
    if (known) words.set(id, { status: 'known', card })
    else if (card) words.set(id, { status: 'studying', card })
  }
  return words
}

export type Counts = Record<Status, number>

export function countWords(words: Map<string, WordInfo>, keys: Iterable<string>, lang: string): Counts {
  const counts = { new: 0, studying: 0, known: 0 }
  for (const key of keys) counts[words.get(`${baseLang(lang)}:${key}`)?.status ?? 'new']++
  return counts
}

const cache = new Map<string, Set<string>>()

/** Separar um texto longo é lento: guarda o resultado enquanto ele não mudar. */
export function textWords({ id, updatedAt, lang, body }: StudyText): Set<string> {
  const key = `${id}/${updatedAt}`
  const found = cache.get(key) ?? uniqueWords(body, lang)
  cache.set(key, found)
  return found
}
