import Dexie, { type EntityTable } from 'dexie'
import type { Card as FsrsState, Grade, State } from 'ts-fsrs'

// Datas em ISO 8601 (UTC). IDs em UUID, para permitir sincronizar no futuro.
export interface Deck {
  id: string
  name: string
  /** Idiomas da leitura em voz alta. Ausente: sem áudio. */
  frontLang?: string
  backLang?: string
  createdAt: string
  updatedAt: string
}

export interface Card {
  id: string
  deckId: string
  front: string
  back: string
  /** Próxima revisão, copiada de `fsrs.due` para busca rápida. */
  due: string
  fsrs: FsrsState
  createdAt: string
  updatedAt: string
}

export interface Review {
  id: string
  cardId: string
  grade: Grade
  /** Estado do card antes da resposta. Identifica os cards novos do dia. */
  state: State
  reviewedAt: string
}

export class NexoDB extends Dexie {
  decks!: EntityTable<Deck, 'id'>
  cards!: EntityTable<Card, 'id'>
  reviews!: EntityTable<Review, 'id'>

  constructor(name = 'nexo-sense') {
    super(name)
    // Nunca editar uma versão já publicada: criar version(2) com upgrade().
    this.version(1).stores({
      decks: 'id',
      cards: 'id, deckId, due, [deckId+due]',
      reviews: 'id, cardId, reviewedAt',
    })
  }
}

export const db = new NexoDB()
