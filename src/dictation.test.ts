import { expect, test } from 'vitest'
import { cardPhrase, compare, deckSide, isPerfect, pagePhrases } from './dictation'

const show = (expected: string, typed: string, lang = 'en-US') =>
  compare(expected, typed, lang)
    .filter((p) => p.kind !== 'none')
    .map((p) => ({ same: '=', accent: '~', missing: '-', extra: '+' })[p.kind as 'same'] + p.text)
    .join(' ')

test('ignora maiúsculas, pontuação e tipo de apóstrofo', () => {
  expect(isPerfect(compare('Don’t panic, it’s 42!', "don't panic it's 42", 'en-US'))).toBe(true)
  expect(isPerfect(compare('Hello.', '', 'en-US'))).toBe(false)
})

test('mostra o que faltou, o que sobrou e o que saiu trocado', () => {
  expect(show('She runs every day', 'she every day')).toBe('=She -runs =every =day')
  expect(show('She runs', 'she never runs fast')).toBe('=She +never =runs +fast')
  expect(show('I live here', 'I leave here')).toMatch(/^=I (-live \+leave|\+leave -live) =here$/)
  expect(show('go', '')).toBe('-go')
  expect(show('Você está aqui', 'voce esta aqui', 'pt-BR')).toBe('~Você ~está =aqui')
  expect(show('我喜欢你', '我喜你', 'zh-CN')).toBe('=我 =喜 -欢 =你')
})

test('nenhuma palavra da frase se perde na comparação', () => {
  const expected = 'the cat and the dog and the bird'
  for (const typed of ['the the the', 'and dog the cat', 'bird', 'x y z', `${expected} ${expected}`]) {
    const pieces = compare(expected, typed, 'en-US')
    expect(pieces.filter((p) => p.kind !== 'extra').map((p) => p.text).join('')).toBe(expected)
    const used = pieces.filter((p) => p.kind === 'same' || p.kind === 'extra').length
    expect(used).toBe(typed.split(' ').length)
  }
})

test('escolhe o lado e a frase do card', () => {
  expect(deckSide({ frontLang: 'pt-BR', backLang: 'en-US' }, 'pt')).toEqual({ side: 'back', lang: 'en-US' })
  expect(deckSide({ frontLang: 'en-US', backLang: 'pt-BR' }, 'pt')?.side).toBe('front')
  expect(deckSide({ frontLang: 'pt-BR' }, 'pt')?.side).toBe('front')
  expect(deckSide({}, 'pt')).toBeUndefined()
  expect(cardPhrase({ front: 'run\n\nI run.', back: 'correr', word: 'en:run' }, 'front')).toBe('I run.')
  expect(cardPhrase({ front: 'I {{am::verbo}} here', back: '' }, 'front')).toBe('I am here')
  expect(cardPhrase({ front: '', back: 'x' }, 'front')).toBeUndefined()
  expect(cardPhrase({ front: 'a '.repeat(150), back: '' }, 'front')).toBeUndefined()
  expect(pagePhrases('One day. Two days. One day.\n\n42', 'en-US', 0)).toEqual(['One day.', 'Two days.'])
  expect(pagePhrases('One.', 'en-US', 9)).toEqual([])
})
