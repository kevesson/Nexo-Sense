import { expect, test } from 'vitest'
import { hasCloze, parseCloze, splitCloze, spokenText } from './cloze'

test('separa lacuna, dica e texto', () => {
  expect(parseCloze('The {{cat::animal}} sat.')).toEqual([
    { text: 'The ', gap: false },
    { text: 'cat', gap: true, hint: 'animal' },
    { text: ' sat.', gap: false },
  ])
  expect(hasCloze('sem lacuna { a } {{}}')).toBe(false)
})

test('formato do Anki vira um card por número', () => {
  expect(splitCloze('{{c1::Brasília}} é a capital do {{c2::Brasil::país}}. {{c1::Sim}}')).toEqual([
    '{{Brasília}} é a capital do Brasil. {{Sim}}',
    'Brasília é a capital do {{Brasil::país}}. Sim',
  ])
  expect(splitCloze('{{a}} e {{b}}')).toEqual(['{{a}} e {{b}}'])
})

test('a leitura em voz alta não entrega a resposta', () => {
  expect(spokenText('The {{cat}} sat', false)).not.toContain('cat')
  expect(spokenText('The {{cat}} sat', true)).toBe('The cat sat')
})
