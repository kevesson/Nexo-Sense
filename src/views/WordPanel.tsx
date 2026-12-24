import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { splitCloze } from '../cloze'
import { db } from '../db'
import { addCards, createDeck, editDeck } from '../decks'
import { language, locale, t } from '../i18n'
import { baseLang } from '../reading'
import { languages, speak, stopSpeaking, useCanSpeak } from '../speech'
import { markWords, type WordInfo } from '../texts'
import { CardForm } from './CardForm'

export interface Picked {
  word: string
  /** Forma reconhecida da palavra, em minúsculas. */
  wordKey: string
  sentence: string
}

interface Props extends Picked {
  lang: string
  info?: WordInfo
  onClose: () => void
}

const NEW = 'new'

export function WordPanel({ word, wordKey, sentence, lang, info, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const canSpeak = useCanSpeak(lang)
  const base = baseLang(lang)
  const memory = `nexo-sense:text-deck:${base}`
  const [chosen, setChosen] = useState(() => localStorage.getItem(memory) ?? '')
  const decks = useLiveQuery(async () =>
    (await db.decks.toArray()).sort((a, b) => a.name.localeCompare(b.name, locale())),
  )
  const cardDeck = info?.card && decks?.find((d) => d.id === info.card!.deckId)

  useEffect(() => {
    ref.current?.showModal()
    return stopSpeaking
  }, [])

  const sameLanguage = (id?: string) => Boolean(id && baseLang(id) === base)
  const deck =
    chosen === NEW ? undefined : (decks?.find((d) => d.id === chosen) ?? decks?.find((d) => sameLanguage(d.frontLang)))
  const label = languages.find((l) => l.id === lang)?.label
  const deckName = label ? t(label) : lang
  const status = info?.status ?? 'new'
  const names = { new: t('nova'), studying: t('em estudo'), known: t('conhecida') }
  const target = language() === base ? '' : `&tl=${language()}`

  async function mark(known: boolean) {
    await markWords(db, lang, [wordKey], known)
    onClose()
  }

  return (
    <dialog ref={ref} className="word-panel" onClose={onClose} aria-labelledby="word-title">
      <div className="word-top">
        <h2 id="word-title" lang={lang}>
          {word}
        </h2>
        <span className="soft">{names[status]}</span>
        <button type="button" className="quiet" onClick={onClose}>
          {t('Fechar')}
        </button>
      </div>
      {sentence !== word && (
        <p className="soft" lang={lang}>
          {sentence}
        </p>
      )}
      <div className="actions start-align">
        {canSpeak && (
          <button type="button" onClick={() => speak(word, lang)}>
            {t('Ouvir')}
          </button>
        )}
        {canSpeak && sentence !== word && (
          <button type="button" onClick={() => speak(sentence, lang)}>
            {t('Ouvir frase')}
          </button>
        )}
        <a
          className="button"
          href={`https://translate.google.com/?sl=${lang === 'zh-CN' ? lang : base}${target}&op=translate&text=${encodeURIComponent(word)}`}
          target="_blank"
          rel="noreferrer"
        >
          {t('Traduzir no Google')}
        </a>
        {status === 'known' ? (
          <button type="button" onClick={() => mark(false)}>
            {t('Ainda não conheço')}
          </button>
        ) : (
          <button type="button" onClick={() => mark(true)}>
            {t('Já conheço')}
          </button>
        )}
      </div>

      {info?.card ? (
        <div className="panel">
          <p>{t('Você já tem um card desta palavra.')}</p>
          <p className="texts">
            <strong>{info.card.back}</strong>
          </p>
          {cardDeck && (
            <a href={`#/deck/${cardDeck.id}`}>
              {t('Abrir deck')}: {cardDeck.name}
            </a>
          )}
        </div>
      ) : (
        decks &&
        status !== 'known' && (
          <>
            <h3>{t('Novo card')}</h3>
            <label className="word-deck">
              {t('Salvar no deck')}
              <select value={deck?.id ?? NEW} onChange={(e) => setChosen(e.target.value)}>
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
                <option value={NEW}>{t('Novo deck: {name}', { name: deckName })}</option>
              </select>
            </label>
            {deck && !sameLanguage(deck.frontLang) && (
              <p className="soft">
                {t('Este deck lê a frente em outro idioma ou sem áudio. Mude em “Nome e áudio”, no deck.')}
              </p>
            )}
            <CardForm
              initial={{ front: sentence === word ? word : `${word}\n\n${sentence}`, back: '' }}
              startAtBack
              submit={t('Adicionar card')}
              onSave={async (text) => {
                let id = deck?.id
                if (!id) {
                  id = await createDeck(db, deckName)
                  await editDeck(db, id, { name: deckName, frontLang: lang, backLang: locale() })
                }
                await addCards(
                  db,
                  id,
                  splitCloze(text.front).map((front) => ({ ...text, front, word: `${base}:${wordKey}` })),
                )
                // Uma marca antiga de "conhecida" não pode esconder o card novo.
                if (await db.words.get(`${base}:${wordKey}`)) await markWords(db, lang, [wordKey], false)
                localStorage.setItem(memory, id)
                onClose()
              }}
            />
          </>
        )
      )}
    </dialog>
  )
}
