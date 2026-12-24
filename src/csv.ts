import Papa from 'papaparse'
import { hasCloze, splitCloze } from './cloze'
import type { CardText } from './decks'
import { t } from './i18n'

export interface ImportPreview {
  cards: CardText[]
  duplicates: number
  errors: string[]
}

const HEADERS = [
  ['frente', 'verso'],
  ['front', 'back'],
  ['pergunta', 'resposta'],
  ['question', 'answer'],
  ['palavra', 'tradução'],
  ['word', 'translation'],
  ['anverso', 'reverso'],
  ['palabra', 'traducción'],
  ['recto', 'verso'],
  ['mot', 'traduction'],
]

/** Excel no Windows costuma salvar em Windows-1252 ou UTF-16, não em UTF-8. */
export function decodeText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}

const key = (c: CardText) => JSON.stringify([c.front.trim().toLowerCase(), c.back.trim().toLowerCase()])

/** Escolhe o separador que gera mais linhas com exatamente duas colunas. */
function guessDelimiter(text: string): string {
  let best = ','
  let most = 0
  for (const delimiter of ['\t', ';', ',']) {
    const rows = Papa.parse<string[]>(text, { delimiter }).data
    const pairs = rows.filter((r) => r.length === 2 && r.every((c) => c.trim())).length
    if (pairs > most) [best, most] = [delimiter, pairs]
  }
  return best
}

/** Valor de `delimiter` para textos com uma coluna só, como listas de lacunas. */
export const ONE_COLUMN = '\u0001'

/** `delimiter` vazio detecta vírgula, ponto e vírgula ou tabulação. */
export function parseCards(text: string, existing: CardText[], delimiter = ''): ImportPreview {
  const clean = text.replace(/^\uFEFF/, '')
  const { data, errors: problems } = Papa.parse<string[]>(clean, {
    delimiter: delimiter || guessDelimiter(clean),
  })
  const preview: ImportPreview = { cards: [], duplicates: 0, errors: [] }
  const seen = new Set(existing.map(key))
  const badQuotes = new Set(problems.filter((p) => p.type === 'Quotes').map((p) => p.row))

  data.forEach((row, i) => {
    const cells = row.map((c) => c.trim())
    if (cells.every((c) => !c)) return
    const [front = '', back = ''] = cells
    if (i === 0 && HEADERS.some(([f, b]) => f === front.toLowerCase() && b === back.toLowerCase())) return

    if (badQuotes.has(i)) preview.errors.push(t('Linha {n}: aspas sem fechar.', { n: i + 1 }))
    else if (!front) preview.errors.push(t('Linha {n}: falta a frente.', { n: i + 1 }))
    else if (!back && !hasCloze(front)) preview.errors.push(t('Linha {n}: falta o verso.', { n: i + 1 }))
    else if (cells.slice(2).some(Boolean)) preview.errors.push(t('Linha {n}: tem mais de duas colunas.', { n: i + 1 }))
    else {
      for (const part of splitCloze(front)) {
        const card = { front: part, back }
        if (seen.has(key(card))) preview.duplicates++
        else {
          seen.add(key(card))
          preview.cards.push(card)
        }
      }
    }
  })
  return preview
}
