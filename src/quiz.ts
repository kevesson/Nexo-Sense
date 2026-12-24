import { parseCloze } from './cloze'
import type { Card } from './db'
import { compare, isPerfect, ROUND, type Piece } from './dictation'

const MAX_CHOICE = 200
const MAX_WRITE = 80
const CHOICES = 4

export interface Question {
  card: Card
  answer: string
  /** Lacuna: a resposta está na própria frase da frente. */
  cloze: boolean
  /** Só na múltipla escolha. Já embaralhadas. */
  choices?: string[]
}

export function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

/** Para comparar textos sem contar maiúsculas, espaços e pontuação. */
function toKey(text: string) {
  const plain = text.normalize('NFC').toLowerCase()
  return plain.replace(/[^\p{L}\p{M}\p{N}\p{S}]+/gu, ' ').trim() || plain.trim()
}

/** "casa; lar" e "casa / lar" aceitam qualquer uma das partes. */
function accepted(answer: string): string[] {
  const parts = answer.split(/;|\s\/\s/).map((p) => p.trim())
  return [...new Set([answer, ...parts.filter((p) => /[\p{L}\p{N}]/u.test(p))])]
}

/** Card sem pergunta ou sem resposta em texto não vira exercício. */
export function toQuestion(card: Card): Question | undefined {
  const gaps = parseCloze(card.front).filter((p) => p.gap)
  const answer = (gaps.length ? gaps.map((p) => p.text).join(', ') : card.back).replace(/\s+/g, ' ').trim()
  if (!answer || answer.length > MAX_CHOICE) return
  if (!card.front.trim() && !card.frontMedia) return
  return { card, answer, cloze: gaps.length > 0 }
}

const canWrite = (q: Question) => q.answer.length <= MAX_WRITE && /[\p{L}\p{N}]/u.test(q.answer)

/** Respostas de outros cards que não servem também para esta pergunta. */
function wrongChoices(question: Question, all: Question[]): string[] {
  const keys = (q: Question) => accepted(q.answer).map(toKey)
  // Dois cards com a mesma pergunta: as duas respostas estão certas.
  const samePrompt = (q: Question) =>
    toKey(q.card.front) === toKey(question.card.front) && q.card.frontMedia === question.card.frontMedia
  const taken = new Set([question, ...all.filter(samePrompt)].flatMap(keys))
  const options = all.filter((q) => {
    const mine = keys(q)
    if (mine.some((k) => taken.has(k))) return false
    mine.forEach((k) => taken.add(k))
    return true
  })
  // Prefere o mesmo tipo e um tamanho parecido, para o formato não entregar a resposta.
  const distance = (q: Question) =>
    (q.cloze === question.cloze ? 0 : MAX_CHOICE) + Math.abs(q.answer.length - question.answer.length)
  const near = options.sort((a, b) => distance(a) - distance(b)).slice(0, (CHOICES - 1) * 3)
  return shuffle(near)
    .slice(0, CHOICES - 1)
    .map((q) => q.answer)
}

/** Sorteia os cards do treino. Os que você já estudou vêm primeiro. */
export function buildRound(cards: Card[], mode: 'choice' | 'write'): Question[] {
  const all = shuffle(cards.flatMap((card) => toQuestion(card) ?? []))
  const order = [...all].sort((a, b) => Number(!a.card.fsrs.last_review) - Number(!b.card.fsrs.last_review))
  if (mode === 'write') return shuffle(order.filter(canWrite).slice(0, ROUND))
  const round: Question[] = []
  for (const question of order) {
    if (round.length === ROUND) break
    const wrong = wrongChoices(question, [...all])
    if (wrong.length) round.push({ ...question, choices: shuffle([question.answer, ...wrong]) })
  }
  return shuffle(round)
}

/** Sinais que mudam o valor: em "-5", "3,14" e "C++" eles contam. */
const signs = (text: string) =>
  (text.normalize('NFC').match(/[\p{Sm}\p{Sc}°%]|[-−](?=\d)|[.,:/](?=\d)/gu) ?? []).join('').replace(/−/g, '-')

/** Confere o que foi escrito com a resposta aceita mais parecida. */
export function checkAnswer(answer: string, typed: string, lang: string): { right: boolean; pieces: Piece[]; closest: string } {
  const results = accepted(answer).map((closest) => {
    const pieces = compare(closest, typed, lang)
    const right = isPerfect(pieces) && signs(closest) === signs(typed)
    return { right, pieces, closest, off: pieces.filter((p) => p.kind === 'missing' || p.kind === 'extra').length }
  })
  const { right, pieces, closest } = results.find((r) => r.right) ?? results.reduce((a, b) => (b.off < a.off ? b : a))
  return { right, pieces, closest }
}
