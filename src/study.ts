import { fsrs, Rating, State } from 'ts-fsrs'
import type { Card, NexoDB } from './db'

export const SESSION_MINUTES = 5
/** Lote pequeno: quem volta depois de dias não encontra uma pilha. */
export const BATCH_SIZE = 20
/** O dia de estudo vira às 4h da manhã, no horário do aparelho. */
const DAY_START_HOUR = 4

const scheduler = fsrs()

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

  const reviews = due.filter((c) => c.fsrs.state !== State.New)
  const fresh = due.filter((c) => c.fsrs.state === State.New).slice(0, Math.max(0, newPerDay - newToday))
  return [...reviews, ...fresh].slice(0, BATCH_SIZE).map((c) => c.id)
}

/** Cards do lote que ainda precisam de resposta nesta sessão. */
export function pending(batch: Card[], now: Date): Card[] {
  const until = dayEnd(now).toISOString()
  return batch.filter((c) => isLearning(c) || c.due < until)
}

export function pickNext(batch: Card[], now: Date, lastId?: string): Card | undefined {
  const left = pending(batch, now)
  const learning = left.filter(isLearning).sort(byDue)
  const ordered = [
    ...learning.filter((c) => c.due <= now.toISOString()),
    ...left.filter((c) => !isLearning(c)),
    // Sem mais nada a mostrar, adianta os que voltariam em alguns minutos.
    ...learning.filter((c) => c.due > now.toISOString()),
  ]
  return ordered.find((c) => c.id !== lastId) ?? ordered[0]
}

/** Grava a resposta e o novo agendamento juntos: ou os dois, ou nenhum. */
export async function answer(db: NexoDB, cardId: string, remembered: boolean, now = new Date()) {
  const grade = remembered ? Rating.Good : Rating.Again
  await db.transaction('rw', db.cards, db.reviews, async () => {
    const card = await db.cards.get(cardId)
    if (!card) return
    const next = scheduler.next(card.fsrs, now, grade).card
    await db.cards.update(cardId, { fsrs: next, due: next.due.toISOString() })
    await db.reviews.add({
      id: crypto.randomUUID(),
      cardId,
      grade,
      state: card.fsrs.state,
      reviewedAt: now.toISOString(),
    })
  })
}
