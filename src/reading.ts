/** Leitura: separa palavras e frases, limpa legendas e divide o texto em páginas. */

export interface Token {
  text: string
  /** Forma usada para reconhecer a palavra. Ausente em espaços, números e pontuação. */
  key?: string
}

export const MAX_TEXT = 100_000
const PAGE_SIZE = 1500
const LETTER = /\p{L}/u
const WORD = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu
// Francês e italiano juntam o artigo à palavra: l'homme, dell'arte.
const ELISION = /^(?:[ldjmtsnc]|qu|jusqu|lorsqu|puisqu|dell|nell|sull|all|dall|un|quest)['’](?=\p{L})/iu

export const baseLang = (lang: string) => lang.slice(0, 2).toLowerCase()

export const wordKey = (word: string, lang: string) =>
  word.trim().normalize('NFC').replaceAll('’', "'").toLocaleLowerCase(lang)

const segmenters = new Map<string, Intl.Segmenter>()

function segments(text: string, lang: string, granularity: 'word' | 'sentence'): string[] | undefined {
  if (!('Segmenter' in Intl)) return
  const id = `${lang}/${granularity}`
  const segmenter = segmenters.get(id) ?? new Intl.Segmenter(lang, { granularity })
  segmenters.set(id, segmenter)
  return Array.from(segmenter.segment(text), (s) => s.segment)
}

/** Navegadores antigos não têm Intl.Segmenter: separa por letras. */
function splitWords(text: string): string[] {
  const parts: string[] = []
  let end = 0
  for (const m of text.matchAll(WORD)) {
    if (m.index > end) parts.push(text.slice(end, m.index))
    parts.push(m[0])
    end = m.index + m[0].length
  }
  if (end < text.length) parts.push(text.slice(end))
  return parts
}

export function tokenize(text: string, lang: string): Token[] {
  const elides = ['fr', 'it'].includes(baseLang(lang))
  return (segments(text, lang, 'word') ?? splitWords(text)).flatMap((part): Token[] => {
    if (!LETTER.test(part)) return [{ text: part }]
    const article = elides && !/^aujourd/i.test(part) ? part.match(ELISION)?.[0] : undefined
    if (!article) return [{ text: part, key: wordKey(part, lang) }]
    const rest = part.slice(article.length)
    return [
      { text: article, key: wordKey(article, lang) },
      { text: rest, key: wordKey(rest, lang) },
    ]
  })
}

export const uniqueWords = (text: string, lang: string) =>
  new Set(tokenize(text, lang).flatMap((token) => token.key ?? []))

export const splitSentences = (text: string, lang: string) =>
  segments(text, lang, 'sentence') ?? text.match(/[^.!?…。！？]+[.!?…。！？]*\s*/gu) ?? [text]

const AROUND = 120

/** A frase onde está a palavra. Sem pontuação por perto, corta em volta dela. */
export function sentenceAt(paragraph: string, index: number, lang: string): string {
  let start = 0
  for (const sentence of splitSentences(paragraph, lang)) {
    const at = index - start
    if (at >= sentence.length) {
      start += sentence.length
      continue
    }
    if (sentence.length <= AROUND * 2.5) return sentence.trim()
    let from = Math.max(0, at - AROUND)
    let to = Math.min(sentence.length, at + AROUND)
    // Recua até um espaço, para não cortar outra palavra ao meio.
    const before = sentence.indexOf(' ', from)
    const after = sentence.lastIndexOf(' ', to)
    if (from && before >= 0 && before < at) from = before
    if (to < sentence.length && after > at) to = after
    return `${from ? '…' : ''}${sentence.slice(from, to).trim()}${to < sentence.length ? '…' : ''}`
  }
  return paragraph.trim()
}

/** Páginas curtas, sem cortar frases quando possível. */
export function paginate(body: string, lang: string): string[][] {
  const pages: string[][] = [[]]
  let size = 0
  const add = (paragraph: string) => {
    if (size && size + paragraph.length > PAGE_SIZE) {
      pages.push([])
      size = 0
    }
    pages[pages.length - 1].push(paragraph)
    size += paragraph.length
  }
  for (const paragraph of body.split(/\n+/).filter((p) => p.trim())) {
    if (paragraph.length <= PAGE_SIZE) {
      add(paragraph)
      continue
    }
    let part = ''
    for (const sentence of splitSentences(paragraph, lang)) {
      if (part && part.length + sentence.length > PAGE_SIZE) {
        add(part)
        part = ''
      }
      part += sentence
      while (part.length > PAGE_SIZE) {
        // Trecho enorme sem pontuação: corta no espaço mais próximo.
        const space = part.lastIndexOf(' ', PAGE_SIZE)
        const cut = space > PAGE_SIZE / 2 ? space + 1 : PAGE_SIZE
        add(part.slice(0, cut))
        part = part.slice(cut)
      }
    }
    if (part.trim()) add(part)
  }
  return pages
}

const TIME = /^\s*(?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3}\s*-->/
export const isSubtitle = (text: string) => text.split(/\r?\n/, 200).some((line) => TIME.test(line))

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'", lrm: '', rlm: '' }

/** Fica só a fala: tira números, tempos, estilos e linhas repetidas, e refaz as frases. */
export function readSubtitle(text: string): string {
  const said: string[] = []
  for (const block of text.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const lines = block.split('\n')
    const at = lines.findIndex((line) => TIME.test(line))
    if (at < 0) continue // Cabeçalho, nota ou estilo do WebVTT.
    for (const line of lines.slice(at + 1)) {
      const clean = line
        .replace(/<[^>]*>|\{\\[^}]*\}/g, '')
        .replace(/&(#?\w+);/g, (all, name) => entities[name] ?? all)
        .trim()
      // Legendas automáticas repetem a linha anterior enquanto a próxima entra.
      if (clean && !said.slice(-2).includes(clean)) said.push(clean)
    }
  }
  let out = ''
  let size = 0
  for (const line of said) {
    const breaks = !out || /^[-–—]/.test(line) || (/[.!?…。！？]["'”’»)\]]*$/u.test(out) && size > 200)
    out += out ? (breaks ? '\n' : ' ') + line : line
    size = breaks ? line.length : size + line.length
  }
  return out
}

export const cleanText = (text: string) =>
  (isSubtitle(text) ? readSubtitle(text) : text.replace(/\r\n?/g, '\n')).replace(/^\uFEFF/, '').trim()
