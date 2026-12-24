import { Rating, State, type Card as Schedule } from 'ts-fsrs'
import type { Card, NexoDB } from './db'

/** Lote pequeno: quem volta depois de dias não encontra uma pilha. */
export const BATCH_SIZE = 20
/** O dia de estudo vira às 4h da manhã, no horário do aparelho. */
const DAY_START_HOUR = 4

export type Answer = 'hard' | 'medium' | 'easy'
export const HARD_MINUTES = 10

/** Fácil: 3 dias, depois 7, 14, 21... sempre 7 a mais. Médio e Difícil recomeçam essa contagem. */
export function easyDays(card: Schedule): number {
  const last = card.scheduled_days
  if (last < 3) return 3
  return last < 7 ? 7 : (Math.floor(last / 7) + 1) * 7
}

/** `Again` marca o Difícil: é a resposta que não conta como acerto. */
const grades = { hard: Rating.Again, medium: Rating.Good, easy: Rating.Easy } as const

function schedule(card: Schedule, reply: Answer, now: Date): Schedule {
  const days = reply === 'hard' ? 0 : reply === 'medium' ? 1 : easyDays(card)
  // Os dias contam a partir das 4h, para o card já estar pronto de manhã.
  const due = days ? dayStart(now) : new Date(now.getTime() + HARD_MINUTES * 60_000)
  if (days) due.setDate(due.getDate() + days)
  return {
    ...card,
    due,
    scheduled_days: days,
    state: days ? State.Review : card.state === State.Review || card.state === State.Relearning ? State.Relearning : State.Learning,
    // O agendamento não usa estes dois, mas aparelhos com a versão anterior do app sim.
    stability: Math.max(days, 0.1),
    difficulty: card.difficulty || 5,
    reps: card.reps + 1,
    lapses: card.lapses + (reply === 'hard' ? 1 : 0),
    last_review: now,
  }
}

export function dayStart(now: Date): Date {
  const start = new Date(now)
  start.setHours(DAY_START_HOUR, 0, 0, 0)
  if (start > now) start.setDate(start.getDate() - 1)
  return start
}

function dayEnd(now: Date): Date {
  const end = dayStart(now)
  end.setDate(end.getDate() + 1)
  return end
}

const isLearning = (c: Card) => c.fsrs.state === State.Learning || c.fsrs.state === State.Relearning
const byDue = (a: Card, b: Card) => a.due.localeCompare(b.due)

/** Cards da próxima sessão: revisões mais antigas primeiro, depois os novos do dia. */
export async function getBatch(
  db: NexoDB,
  now: Date,
  newPerDay: number,
  deckId?: string,
): Promise<string[]> {
  const until = dayEnd(now).toISOString()
  const due = deckId
    ? await db.cards.where('[deckId+due]').between([deckId, ''], [deckId, until]).toArray()
    : await db.cards.where('due').below(until).toArray()
  due.sort(byDue)

  const newToday = await db.reviews
    .where('reviewedAt')
    .aboveOrEqual(dayStart(now).toISOString())
    .filter((r) => r.state === State.New)
    .count()

  const reviews = due.filter((c) => c.fsrs.state !== State.New && isReady(c, now))
  const fresh = due.filter((c) => c.fsrs.state === State.New).slice(0, Math.max(0, newPerDay - newToday))
  return [...reviews, ...fresh].slice(0, BATCH_SIZE).map((c) => c.id)
}

/** Um card difícil só volta depois dos 10 minutos; os demais valem para o dia todo. */
const isReady = (c: Card, now: Date) => c.due < (isLearning(c) ? now : dayEnd(now)).toISOString()

/** Cards do lote que ainda precisam de resposta agora. */
export const pending = (batch: Card[], now: Date) => batch.filter((c) => isReady(c, now))

export function pickNext(batch: Card[], now: Date, lastId?: string): Card | undefined {
  const left = pending(batch, now)
  const ordered = [...left.filter(isLearning).sort(byDue), ...left.filter((c) => !isLearning(c))]
  return ordered.find((c) => c.id !== lastId) ?? ordered[0]
}

/** Cards difíceis que ainda voltam hoje, e quando volta o primeiro. */
export async function getWaiting(db: NexoDB, now: Date, deckId?: string) {
  const later = await db.cards.where('due').between(now.toISOString(), dayEnd(now).toISOString()).toArray()
  const cards = later.filter((c) => isLearning(c) && (!deckId || c.deckId === deckId)).sort(byDue)
  if (!cards.length) return
  return { cards: cards.length, minutes: Math.max(1, Math.ceil((Date.parse(cards[0].due) - now.getTime()) / 60_000)) }
}

/** Grava a resposta e o novo agendamento juntos: ou os dois, ou nenhum. */
export async function answer(db: NexoDB, cardId: string, reply: Answer, now = new Date()) {
  await db.transaction('rw', db.cards, db.reviews, async () => {
    const card = await db.cards.get(cardId)
    if (!card) return
    const next = schedule(card.fsrs, reply, now)
    await db.cards.update(cardId, { fsrs: next, due: next.due.toISOString() })
    await db.reviews.add({
      id: crypto.randomUUID(),
      cardId,
      grade: grades[reply],
      state: card.fsrs.state,
      reviewedAt: now.toISOString(),
    })
  })
}
