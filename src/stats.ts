import { Rating } from 'ts-fsrs'
import type { NexoDB } from './db'
import { dayStart } from './study'

export interface Day {
  key: string
  date: Date
  /** Cards diferentes revisados no dia. */
  cards: number
}

export interface Stats {
  year: number
  /** Do primeiro ano com estudo até o atual. */
  firstYear: number
  thisYear: number
  today: string
  days: Day[]
  studied: number
  todayCards: number
  percent: number
}

const pad = (n: number) => String(n).padStart(2, '0')
const calendarKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const dayKey = (at: Date) => calendarKey(dayStart(at))

/** O ano inteiro de estudo e o resumo de hoje. O dia vira às 4h, como no estudo. */
export async function loadStats(db: NexoDB, now: Date, wanted?: number): Promise<Stats> {
  const start = dayStart(now)
  const thisYear = start.getFullYear()
  const year = wanted ?? thisYear
  const tables = [db.archive, db.reviews]
  const between = async (from: Date, to: Date) => {
    const found = await Promise.all(
      tables.map((table) =>
        table.where('reviewedAt').between(from.toISOString(), to.toISOString(), true, false).toArray(),
      ),
    )
    // Pelo id: um backup restaurado pode trazer de volta uma resposta já arquivada.
    return [...new Map(found.flat().map((r) => [r.id, r])).values()]
  }

  const perDay = new Map<string, Set<string>>()
  for (const r of await between(new Date(year, 0, 1, 4), new Date(year + 1, 0, 1, 4))) {
    const key = dayKey(new Date(r.reviewedAt))
    const cards = perDay.get(key) ?? new Set()
    perDay.set(key, cards.add(r.cardId))
  }
  const days: Day[] = []
  for (const d = new Date(year, 0, 1, 12); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
    const key = calendarKey(d)
    days.push({ key, date: new Date(d), cards: perDay.get(key)?.size ?? 0 })
  }

  const answers = await between(start, new Date(now.getTime() + 1))
  const correct = answers.filter((r) => r.grade !== Rating.Again).length
  const oldest = await Promise.all(tables.map((table) => table.orderBy('reviewedAt').first()))
  return {
    year,
    firstYear: Math.min(thisYear, ...oldest.flatMap((r) => (r ? [dayStart(new Date(r.reviewedAt)).getFullYear()] : []))),
    thisYear,
    today: dayKey(now),
    days,
    studied: perDay.size,
    todayCards: new Set(answers.map((r) => r.cardId)).size,
    percent: answers.length ? Math.round((correct / answers.length) * 100) : 0,
  }
}

/** Força da cor, de 0 a 4, pelos cards revisados no dia. */
export const level = (cards: number) => [1, 5, 10, 20].filter((n) => cards >= n).length
