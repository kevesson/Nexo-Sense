import Dexie, { type EntityTable } from 'dexie'
import type { Card as FsrsState, Grade, State } from 'ts-fsrs'

// Datas em ISO 8601 (UTC). IDs em UUID, para sincronizar sem conflito.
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
  /** Imagem ou vídeo de cada lado: id na tabela `media`. */
  frontMedia?: string
  backMedia?: string
  /** Palavra de um texto, como `en:house`. */
  word?: string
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

/** Marca do que foi excluído, para a exclusão chegar aos outros aparelhos. */
export interface Deleted {
  id: string
  deletedAt: string
}

/** Respostas de cards excluídos. Mantêm os dias de estudo no mapa. */
export type Archived = Pick<Review, 'id' | 'cardId' | 'grade' | 'reviewedAt'>

/** Nunca muda depois de gravada: trocar a imagem de um card cria outra. */
export interface Media {
  id: string
  type: string
  bytes: ArrayBuffer
  createdAt: string
}

export interface StudyText {
  id: string
  title: string
  /** Idioma do texto, como `en-US`. */
  lang: string
  body: string
  createdAt: string
  updatedAt: string
}

/** Palavra marcada por você. O id é `idioma:palavra`, igual em todos os aparelhos. */
export interface Word {
  id: string
  known: boolean
  updatedAt: string
}

export class NexoDB extends Dexie {
  decks!: EntityTable<Deck, 'id'>
  cards!: EntityTable<Card, 'id'>
  reviews!: EntityTable<Review, 'id'>
  deleted!: EntityTable<Deleted, 'id'>
  archive!: EntityTable<Archived, 'id'>
  media!: EntityTable<Media, 'id'>
  texts!: EntityTable<StudyText, 'id'>
  words!: EntityTable<Word, 'id'>
  /** Só deste aparelho, como o papel de parede. */
  local!: EntityTable<Omit<Media, 'createdAt'>, 'id'>

  constructor(name = 'nexo-sense') {
    super(name)
    // Nunca editar uma versão já publicada: criar a próxima.
    this.version(1).stores({
      decks: 'id',
      cards: 'id, deckId, due, [deckId+due]',
      reviews: 'id, cardId, reviewedAt',
    })
    // Só acrescenta uma tabela; as demais continuam iguais.
    this.version(2).stores({ deleted: 'id' })
    this.version(3).stores({ archive: 'id, reviewedAt', media: 'id', local: 'id' })
    this.version(4).stores({ texts: 'id', words: 'id' })
  }
}

export const db = new NexoDB()
