import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db'
import { t } from '../i18n'
import { baseLang } from '../reading'
import { go } from '../router'
import { languages } from '../speech'
import { countWords, loadWords, textWords } from '../texts'
import { TextForm } from './TextForm'

export function Texts() {
  const [adding, setAdding] = useState(false)
  const data = useLiveQuery(async () => {
    const [texts, words] = await Promise.all([db.texts.toArray(), loadWords(db)])
    const perLanguage = new Map<string, { known: number; studying: number }>()
    for (const [id, { status }] of words) {
      if (status === 'new') continue
      const base = baseLang(id)
      const counts = perLanguage.get(base) ?? { known: 0, studying: 0 }
      counts[status]++
      perLanguage.set(base, counts)
    }
    return {
      texts: texts
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((text) => {
          const keys = textWords(text)
          const { known } = countWords(words, keys, text.lang)
          return { ...text, percent: keys.size ? Math.floor((known / keys.size) * 100) : 0 }
        }),
      perLanguage: [...perLanguage],
    }
  })
  if (!data) return null

  const nameOf = (base: string) => {
    const found = languages.find((l) => baseLang(l.id) === base)
    return found ? t(found.label) : base
  }
  const { texts, perLanguage } = data
  return (
    <main className="narrow">
      <a href="#/">{t('← Início')}</a>
      <h1>{t('Textos')}</h1>
      <p className="soft">{t('Cole um texto ou legenda e toque nas palavras para criar cards.')}</p>

      {adding || !texts.length ? (
        <TextForm onDone={(id) => go(`texto/${id}`)} onCancel={texts.length ? () => setAdding(false) : undefined} />
      ) : (
        <button className="primary" onClick={() => setAdding(true)}>
          {t('Novo texto')}
        </button>
      )}

      {texts.length > 0 && (
        <section>
          <h2>{t('Seus textos')}</h2>
          <ul className="list">
            {texts.map((text) => (
              <li key={text.id}>
                <a className="deck text-link" href={`#/texto/${text.id}`}>
                  <strong>{text.title}</strong>
                  <span className="soft">
                    {nameOf(baseLang(text.lang))} · {t('{n}% das palavras são conhecidas', { n: text.percent })}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {perLanguage.length > 0 && (
        <section>
          <h2>{t('Suas palavras')}</h2>
          <ul className="list">
            {perLanguage.map(([base, counts]) => (
              <li key={base} className="deck">
                <strong>{nameOf(base)}</strong>
                <span className="soft">{t('{known} conhecidas · {studying} em estudo', counts)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
