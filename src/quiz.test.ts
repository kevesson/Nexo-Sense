import { createEmptyCard } from 'ts-fsrs'
import { expect, test } from 'vitest'
import type { Card } from './db'
import { buildRound, checkAnswer, toQuestion } from './quiz'

let n = 0
const card = (front: string, back: string, more: Partial<Card> = {}): Card => ({
  id: String(++n),
  deckId: 'd',
  front,
  back,
  due: '',
  fsrs: createEmptyCard(),
  createdAt: '',
  updatedAt: '',
  ...more,
})
const right = (answer: string, typed: string) => checkAnswer(answer, typed, 'pt-BR').right

test('transforma o card em pergunta', () => {
  expect(toQuestion(card('house', ' casa\n grande '))).toMatchObject({ answer: 'casa grande', cloze: false })
  expect(toQuestion(card('A {{Terra}} gira em torno do {{Sol::estrela}}', 'nota'))).toMatchObject({ answer: 'Terra, Sol', cloze: true })
  expect(toQuestion(card('', 'casa', { frontMedia: 'm' }))?.answer).toBe('casa')
  expect(toQuestion(card('', 'casa'))).toBeUndefined()
  expect(toQuestion(card('house', '', { backMedia: 'm' }))).toBeUndefined()
  expect(toQuestion(card('x', 'a'.repeat(201)))).toBeUndefined()
})

test('múltipla escolha tem uma única resposta certa', () => {
  const cards = [
    card('house', 'casa; lar'),
    card('home', 'lar'),
    card('dog', 'cachorro'),
    card('Dog', 'cão'),
    card('cat', 'gato'),
    card('bird', 'Gato'),
    card('sun', 'sol'),
  ]
  for (let i = 0; i < 40; i++) {
    const round = buildRound(cards, 'choice')
    expect(round).toHaveLength(7)
    for (const q of round) {
      expect(q.choices!.length).toBeLessThanOrEqual(4)
      expect(q.choices!.filter((c) => c === q.answer)).toHaveLength(1)
      const keys = q.choices!.map((c) => c.toLowerCase())
      expect(new Set(keys).size).toBe(keys.length)
      if (q.card.front.toLowerCase() === 'dog') expect(q.choices!.filter((c) => c === 'cachorro' || c === 'cão')).toHaveLength(1)
      if (q.answer === 'casa; lar') expect(q.choices).not.toContain('lar')
    }
  }
})

test('sem outra resposta no deck, não há múltipla escolha, mas há escrita', () => {
  const cards = [card('a', 'sim'), card('b', 'Sim.')]
  expect(buildRound(cards, 'choice')).toEqual([])
  expect(buildRound(cards, 'write')).toHaveLength(2)
  expect(buildRound([card('x', 'a'.repeat(100)), card('y', '?')], 'write')).toEqual([])
})

test('o treino tem até 10 cards, com os já estudados primeiro', () => {
  const studied = Array.from({ length: 10 }, (_, i) => card(`e${i}`, `resposta ${i}`, { fsrs: { ...createEmptyCard(), last_review: new Date() } }))
  const fresh = Array.from({ length: 30 }, (_, i) => card(`n${i}`, `outra ${i}`))
  for (const mode of ['choice', 'write'] as const) {
    const ids = buildRound([...fresh, ...studied], mode).map((q) => q.card.id)
    expect(ids.sort()).toEqual(studied.map((c) => c.id).sort())
  }
})

test('monta o treino de um deck grande sem demora', () => {
  const cards = Array.from({ length: 5000 }, (_, i) => card(`f${i}`, `verso ${i}`))
  const start = performance.now()
  expect(buildRound(cards, 'choice')).toHaveLength(10)
  expect(performance.now() - start).toBeLessThan(2000)
})

test('confere a resposta escrita', () => {
  expect(right('A Casa.', 'a casa')).toBe(true)
  expect(right('casa; lar', 'lar')).toBe(true)
  expect(right('casa / lar', 'casa')).toBe(true)
  expect(right('casa; lar', 'casa, lar')).toBe(true)
  expect(right('você', 'voce')).toBe(false)
  expect(right('casa', 'casa grande')).toBe(false)
  expect(right('vermelho, azul', 'vermelho')).toBe(false)
  for (const [answer, typed] of [['-5', '5'], ['3,14', '314'], ['C++', 'C'], ['1/2', '1'], ['50%', '50']]) {
    expect(right(answer, typed), answer).toBe(false)
    expect(right(answer, answer), answer).toBe(true)
  }
  expect(checkAnswer('casa grande; lar', 'casa', 'pt-BR').closest).toBe('casa grande; lar'.split(';')[0])
})
