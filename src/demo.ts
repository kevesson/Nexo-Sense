import type { NexoDB } from './db'
import { addCards, createDeck } from './decks'
import { language, t } from './i18n'

const phrases = [
  { pt: 'Bom dia', en: 'Good morning', es: 'Buenos días', fr: 'Bonjour' },
  { pt: 'Como você está?', en: 'How are you?', es: '¿Cómo estás?', fr: 'Comment vas-tu ?' },
  { pt: 'Muito obrigado ou muito obrigada', en: 'Thank you very much', es: 'Muchas gracias', fr: 'Merci beaucoup' },
  {
    pt: 'Eu gostaria de um café, por favor.',
    en: 'I would like a coffee, please.',
    es: 'Quisiera un café, por favor.',
    fr: 'Je voudrais un café, s’il vous plaît.',
  },
  { pt: 'Onde fica o banheiro?', en: 'Where is the bathroom?', es: '¿Dónde está el baño?', fr: 'Où sont les toilettes ?' },
  { pt: 'aprender', en: 'to learn', es: 'aprender', fr: 'apprendre' },
  { pt: 'lembrar', en: 'to remember', es: 'recordar', fr: 'se souvenir' },
]

const gaps = [
  {
    front: { en: 'I {{am}} learning English.', es: 'Yo {{estoy}} aprendiendo español.' },
    pt: 'Eu estou aprendendo inglês.',
    en: 'I am learning Spanish.',
    es: 'Estoy aprendiendo inglés.',
    fr: 'J’apprends l’anglais.',
  },
  {
    front: { en: 'She {{works}} every day.', es: 'Ella {{trabaja}} todos los días.' },
    pt: 'Ela trabalha todos os dias.',
    en: 'She works every day.',
    es: 'Ella trabaja todos los días.',
    fr: 'Elle travaille tous les jours.',
  },
  {
    front: { en: 'See you {{tomorrow}}!', es: '¡Hasta {{mañana}}!' },
    pt: 'Até amanhã!',
    en: 'See you tomorrow!',
    es: '¡Hasta mañana!',
    fr: 'À demain !',
  },
]

const voices = { pt: 'pt-BR', en: 'en-US', es: 'es-ES', fr: 'fr-FR' }

/** Ensina inglês; para quem usa o app em inglês, ensina espanhol. */
export async function createDemoDeck(db: NexoDB): Promise<string> {
  const mine = language()
  const target = mine === 'en' ? 'es' : 'en'
  return db.transaction('rw', db.decks, db.cards, async () => {
    const id = await createDeck(db, mine === 'en' ? 'Example: basic Spanish' : t('Exemplo: inglês básico'))
    await db.decks.update(id, { frontLang: voices[target], backLang: voices[mine] })
    await addCards(db, id, [
      ...phrases.map((p) => ({ front: p[target], back: p[mine] })),
      ...gaps.map((g) => ({ front: g.front[target], back: g[mine] })),
    ])
    return id
  })
}
