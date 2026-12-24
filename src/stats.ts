import { Rating } from 'ts-fsrs'
import type { NexoDB } from './db'
import { dayStart } from './study'

export const WEEKS = 20

export interface Day {
  key: string
  date: Date
  answers: number
}

export interface Stats {
  days: Day[]
  studied: number
  today: { cards: number; percent: number }
}

const pad = (n: number) => String(n).padStart(2, '0')
export function dayKey(at: Date): string {
  const d = dayStart(at)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Dias de estudo das últimas semanas e o resumo de hoje. O dia vira às 4h, como no estudo. */
export async function loadStats(db: NexoDB, now: Date): Promise<Stats> {
  const first = dayStart(now)
  first.setDate(first.getDate() - first.getDay() - (WEEKS - 1) * 7)
  const from = first.toISOString()
  const found = await Promise.all(
    [db.archive, db.reviews].map((table) => table.where('reviewedAt').aboveOrEqual(from).toArray()),
  )
  // Pelo id: um backup restaurado pode trazer de volta uma resposta já arquivada.
  const answers = [...new Map(found.flat().map((r) => [r.id, r])).values()]

  const today = dayKey(now)
  const perDay = new Map<string, number>()
  const cards = new Set<string>()
  let total = 0
  let correct = 0
  for (const r of answers) {
    const key = dayKey(new Date(r.reviewedAt))
    perDay.set(key, (perDay.get(key) ?? 0) + 1)
    if (key !== today) continue
    cards.add(r.cardId)
    total++
    if (r.grade !== Rating.Again) correct++
  }

  const days: Day[] = []
  for (const d = first; d <= now; d.setDate(d.getDate() + 1)) {
    const key = dayKey(d)
    days.push({ key, date: new Date(d), answers: perDay.get(key) ?? 0 })
  }
  return {
    days,
    studied: days.filter((d) => d.answers > 0).length,
    today: { cards: cards.size, percent: total ? Math.round((correct / total) * 100) : 0 },
  }
}

export const level = (answers: number) => [1, 10, 20, 40].filter((n) => answers >= n).length
