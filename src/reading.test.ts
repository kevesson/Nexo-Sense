import { expect, test } from 'vitest'
import { cleanText, isSubtitle, paginate, sentenceAt, tokenize, uniqueWords } from './reading'

const words = (text: string, lang: string) => [...uniqueWords(text, lang)]

test('separa palavras sem perder nada do texto', () => {
  const text = "Don’t panic: it's 42, “OK”?"
  expect(tokenize(text, 'en-US').map((x) => x.text).join('')).toBe(text)
  expect(words(text, 'en-US')).toEqual(["don't", 'panic', "it's", 'ok'])
  expect(words('Ação, ação! AÇÃO', 'pt-BR')).toEqual(['ação'])
  expect(words("L’homme d'aujourd’hui", 'fr-FR')).toEqual(["l'", 'homme', "d'", "aujourd'hui"])
  expect(words('私は学生です', 'ja-JP').length).toBeGreaterThan(2)
  expect(words('我喜欢学习中文', 'zh-CN').length).toBeGreaterThan(2)
})

test('encontra a frase da palavra', () => {
  const text = 'I live here. She runs every day. We eat.'
  expect(sentenceAt(text, text.indexOf('runs'), 'en-US')).toBe('She runs every day.')
  const long = `${'palavra '.repeat(80)}alvo ${'outra '.repeat(80)}`
  const cut = sentenceAt(long, long.indexOf('alvo'), 'pt-BR')
  expect(cut).toMatch(/^…palavra .* alvo outra .*outra…$/)
  expect(cut.length).toBeLessThan(260)
})

test('divide em páginas curtas sem perder conteúdo', () => {
  const body = `${'Uma frase curta aqui. '.repeat(300)}\n\nFim.\n${'x'.repeat(4000)}`
  const pages = paginate(body, 'pt-BR')
  expect(pages.length).toBeGreaterThan(5)
  for (const page of pages) expect(page.join('').length).toBeLessThanOrEqual(1500)
  expect(pages.flat().join('').replace(/\s/g, '')).toBe(body.replace(/\s/g, ''))
  expect(paginate('Oi.', 'pt-BR')).toEqual([['Oi.']])
})

test('de uma legenda fica só a fala', () => {
  const srt = '1\r\n00:00:01,000 --> 00:00:02,000\r\n<i>I have been</i>\r\n\r\n2\r\n00:00:02,000 --> 00:00:04,000\r\n{\\an8}waiting for you.\r\n\r\n3\r\n00:00:05,000 --> 00:00:06,000\r\n- Really?\r\n- 1984 &amp; more\r\n'
  expect(isSubtitle(srt)).toBe(true)
  expect(cleanText(srt)).toBe('I have been waiting for you.\n- Really?\n- 1984 & more')
  const vtt = 'WEBVTT\n\nSTYLE\n::cue { color: red }\n\nNOTE oi\n\n00:01.000 --> 00:02.000 align:start\nhello <00:01.500><c>there</c>\n\n00:02.000 --> 00:03.000\nhello there\nmy friend\n'
  expect(cleanText(vtt)).toBe('hello there my friend')
  expect(cleanText('Um texto --> comum\r\ncom duas linhas ')).toBe('Um texto --> comum\ncom duas linhas')
})
