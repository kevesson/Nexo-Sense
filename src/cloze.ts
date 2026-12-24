/**
 * Lacunas: {{resposta}} ou {{resposta::dica}}.
 * Também aceita o formato do Anki, {{c1::resposta::dica}}.
 */
const GAP = /\{\{(?:c(\d+)::)?([\s\S]+?)(?:::([\s\S]*?))?\}\}/g

export interface Part {
  text: string
  gap: boolean
  hint?: string
}

export function parseCloze(text: string): Part[] {
  const parts: Part[] = []
  let end = 0
  for (const m of text.matchAll(GAP)) {
    if (m.index > end) parts.push({ text: text.slice(end, m.index), gap: false })
    parts.push({ text: m[2], gap: true, hint: m[3] || undefined })
    end = m.index + m[0].length
  }
  if (end < text.length) parts.push({ text: text.slice(end), gap: false })
  return parts
}

export const hasCloze = (text: string) => parseCloze(text).some((p) => p.gap)

/** c1, c2... viram um card cada. Lacunas sem número ficam no mesmo card. */
export function splitCloze(text: string): string[] {
  const numbers = new Set([...text.matchAll(GAP)].map((m) => m[1]).filter(Boolean))
  if (!numbers.size) return [text]
  return [...numbers].map((n) =>
    text.replace(GAP, (_all, number, answer, hint) =>
      number && number !== n ? answer : `{{${answer}${hint ? `::${hint}` : ''}}}`,
    ),
  )
}

/** Texto para leitura em voz alta. Antes da resposta, a lacuna vira uma pausa. */
export function spokenText(text: string, revealed: boolean): string {
  return parseCloze(text)
    .map((p) => (p.gap && !revealed ? ' ... ' : p.text))
    .join('')
}
