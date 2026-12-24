import { expect, test } from 'vitest'
import { decodeText, parseCards } from './csv'

test.each([
  ['vírgula', 'learn,aprender\nhouse,casa'],
  ['ponto e vírgula', 'learn;aprender\r\nhouse;casa'],
  ['tabulação', 'learn\taprender\nhouse\tcasa\n'],
  ['ponto e vírgula e linha final em branco', 'learn;aprender\nhouse;casa\n\n'],
  ['cabeçalho e BOM', '\uFEFFFrente;Verso\nlearn;aprender\nhouse;casa'],
])('lê arquivo com %s', (_nome, text) => {
  expect(parseCards(text, [])).toEqual({
    cards: [
      { front: 'learn', back: 'aprender' },
      { front: 'house', back: 'casa' },
    ],
    duplicates: 0,
    errors: [],
  })
})

test('vírgulas dentro do texto não confundem o separador', () => {
  expect(parseCards('oi, tudo bem?;hi, how are you?\ncasa;house', []).cards).toHaveLength(2)
})

test('respeita aspas com separador e quebra de linha', () => {
  expect(parseCards('"casa, lar","home\nhouse"\nb,c', []).cards[0]).toEqual({
    front: 'casa, lar',
    back: 'home\nhouse',
  })
})

test('avisa sobre linhas com problema e importa o resto', () => {
  const r = parseCards('a,b\nsem verso,\n,sem frente\nx,y,z\n\nc,d', [])
  expect(r.cards).toHaveLength(2)
  expect(r.errors).toEqual([
    'Linha 2: falta o verso.',
    'Linha 3: falta a frente.',
    'Linha 4: tem mais de duas colunas.',
  ])
})

test('aspas sem fechar viram aviso', () => {
  expect(parseCards('a,b\n"c,d', []).errors).toEqual(['Linha 2: aspas sem fechar.'])
})

test('ignora repetidos no arquivo e no deck, mas aceita outro sentido', () => {
  const r = parseCards('Bank,banco\nbank,Banco\nbank,margem\nrun,correr', [{ front: 'run', back: 'correr' }])
  expect(r.duplicates).toBe(2)
  expect(r.cards.map((c) => c.back)).toEqual(['banco', 'margem'])
})

test('entende acentos salvos pelo Excel no Windows', () => {
  const ansi = Uint8Array.from([0x6d, 0x61, 0xe7, 0xe3]).buffer
  expect(decodeText(ansi)).toBe('maçã')
  expect(decodeText(new TextEncoder().encode('maçã').buffer as ArrayBuffer)).toBe('maçã')
  expect(decodeText(Uint8Array.from([0xff, 0xfe, 0xe7, 0x00]).buffer)).toBe('ç')
})
