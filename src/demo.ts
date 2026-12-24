import type { NexoDB } from './db'
import { addCards, createDeck } from './decks'

const cards = [
  ['Good morning', 'Bom dia'],
  ['How are you?', 'Como você está?'],
  ['Thank you very much', 'Muito obrigado ou muito obrigada'],
  ['I would like a coffee, please.', 'Eu gostaria de um café, por favor.'],
  ['Where is the bathroom?', 'Onde fica o banheiro?'],
  ['to learn', 'aprender'],
  ['to remember', 'lembrar'],
  ['I {{am}} learning English.', 'Eu estou aprendendo inglês.'],
  ['She {{works::trabalhar}} every day.', 'Ela trabalha todos os dias.'],
  ['See you {{tomorrow}}!', 'Até amanhã!'],
]

export async function createDemoDeck(db: NexoDB): Promise<string> {
  return db.transaction('rw', db.decks, db.cards, async () => {
    const id = await createDeck(db, 'Exemplo: inglês básico')
    await db.decks.update(id, { frontLang: 'en-US', backLang: 'pt-BR' })
    await addCards(
      db,
      id,
      cards.map(([front, back]) => ({ front, back })),
    )
    return id
  })
}
