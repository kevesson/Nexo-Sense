import { parseCloze } from './cloze'
import type { Card, Deck } from './db'
import { baseLang, paginate, splitSentences, tokenize } from './reading'

export const ROUND = 10
const MAX_LETTERS = 200

export interface Piece {
  text: string
  /** `accent`: certa, mas com outro acento. `missing`: faltou ou saiu diferente. `extra`: não está na frase. */
  kind: 'same' | 'accent' | 'missing' | 'extra' | 'none'
}

const plain = (key: string) => key.normalize('NFD').replace(/\p{M}/gu, '')

function split(text: string, lang: string) {
  // Japonês e chinês não têm espaços: compara letra por letra.
  if (['ja', 'zh'].includes(baseLang(lang))) {
    return Array.from(text.normalize('NFC'), (c) => ({ text: c, key: /[\p{L}\p{N}]/u.test(c) ? c : undefined }))
  }
  return tokenize(text, lang).map((token) => ({
    text: token.text,
    key: token.key ?? (/\p{N}/u.test(token.text) ? token.text : undefined),
  }))
}

/** Compara palavra por palavra. Maiúsculas e pontuação não contam. */
export function compare(expected: string, typed: string, lang: string): Piece[] {
  const right = split(expected, lang)
  const a = right.flatMap((x) => (x.key ? [x.key] : []))
  const b = split(typed, lang).flatMap((x) => (x.key ? [{ key: x.key, text: x.text }] : []))
  const equal = (i: number, j: number) => plain(a[i]) === plain(b[j].key)
  // best[i][j]: quantas palavras batem de i e j até o fim.
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      best[i][j] = equal(i, j) ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1])
    }
  }
  const pieces: Piece[] = []
  let i = 0
  let j = 0
  const extras = (until: () => boolean) => {
    while (j < b.length && until()) pieces.push({ text: b[j++].text, kind: 'extra' })
  }
  for (const part of right) {
    if (!part.key) {
      pieces.push({ text: part.text, kind: 'none' })
      continue
    }
    extras(() => !equal(i, j) && best[i][j + 1] === best[i][j] && best[i + 1][j] < best[i][j])
    if (j < b.length && equal(i, j)) {
      pieces.push({ text: part.text, kind: a[i] === b[j].key ? 'same' : 'accent' })
      j++
    } else pieces.push({ text: part.text, kind: 'missing' })
    i++
  }
  extras(() => true)
  return pieces
}

export const isPerfect = (pieces: Piece[]) => pieces.every((p) => p.kind === 'same' || p.kind === 'none')

const fits = (text: string) => /\p{L}/u.test(text) && text.length <= MAX_LETTERS

/** O lado do deck no idioma que está sendo aprendido: de preferência, diferente do idioma do app. */
export function deckSide(deck: Pick<Deck, 'frontLang' | 'backLang'>, appLang: string) {
  const sides = [
    { side: 'front' as const, lang: deck.frontLang },
    { side: 'back' as const, lang: deck.backLang },
  ].flatMap(({ side, lang }) => (lang ? [{ side, lang }] : []))
  return sides.find((s) => baseLang(s.lang) !== appLang) ?? sides[0]
}

export function cardPhrase(card: Pick<Card, 'front' | 'back' | 'word'>, side: 'front' | 'back'): string | undefined {
  const text = parseCloze(card[side])
    .map((part) => part.text)
    .join('')
    .trim()
  // Card criado em um texto: a palavra vem antes, e a frase depois.
  const phrase = (card.word && side === 'front' ? text.split(/\n\s*\n/).pop()! : text).replace(/\s+/g, ' ').trim()
  return fits(phrase) ? phrase : undefined
}

export function pagePhrases(body: string, lang: string, page: number): string[] {
  const phrases = (paginate(body, lang)[page] ?? [])
    .flatMap((paragraph) => splitSentences(paragraph, lang))
    .map((s) => s.trim())
    .filter(fits)
  return [...new Set(phrases)]
}
