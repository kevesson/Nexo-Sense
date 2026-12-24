import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db, type StudyText } from '../db'
import { Dialog } from '../Dialog'
import { t } from '../i18n'
import { baseLang, paginate, sentenceAt, tokenize } from '../reading'
import { go } from '../router'
import { countWords, deleteText, loadWords, markWords, textWords } from '../texts'
import { TextForm } from './TextForm'
import { WordPanel, type Picked } from './WordPanel'

export function TextReader({ id }: { id: string }) {
  const data = useLiveQuery(async () => ({ text: await db.texts.get(id) }), [id])
  if (!data) return null
  if (!data.text) {
    return (
      <main className="narrow">
        <h1>{t('Texto não encontrado')}</h1>
        <a href="#/textos">{t('← Textos')}</a>
      </main>
    )
  }
  return <Reader text={data.text} />
}

const positionKey = (id: string) => `nexo-sense:page:${id}`

function Reader({ text }: { text: StudyText }) {
  const { id, lang, body } = text
  const words = useLiveQuery(() => loadWords(db))
  const pages = useMemo(() => paginate(body, lang), [body, lang])
  const [saved, setSaved] = useState(() => Number(localStorage.getItem(positionKey(id))) || 0)
  const [mode, setMode] = useState<'edit' | 'delete' | 'known'>()
  const [picked, setPicked] = useState<Picked>()
  const page = Math.min(saved, pages.length - 1)
  const paragraphs = useMemo(() => pages[page].map((p) => ({ source: p, tokens: tokenize(p, lang) })), [pages, page, lang])
  if (!words) return null

  const base = baseLang(lang)
  const statusOf = (key: string) => words.get(`${base}:${key}`)?.status ?? 'new'
  const counts = countWords(words, textWords(text), lang)
  const fresh = [...new Set(paragraphs.flatMap((p) => p.tokens.flatMap(({ key }) => (key && statusOf(key) === 'new' ? [key] : []))))]
  const names = { new: t('nova'), studying: t('em estudo'), known: t('conhecida') }

  function turn(to: number) {
    setSaved(to)
    localStorage.setItem(positionKey(id), String(to))
    window.scrollTo(0, 0)
  }

  if (mode === 'edit') {
    return (
      <main className="narrow">
        <h1>{t('Editar texto')}</h1>
        <TextForm text={text} onDone={() => setMode(undefined)} onCancel={() => setMode(undefined)} />
      </main>
    )
  }

  return (
    <main className="narrow">
      <a href="#/textos">{t('← Textos')}</a>
      <h1 lang={lang}>{text.title}</h1>
      <p className="word-legend">
        <span className="word" data-status="new">
          {t('Novas: {n}', { n: counts.new })}
        </span>
        <span className="word" data-status="studying">
          {t('Em estudo: {n}', { n: counts.studying })}
        </span>
        <span>{t('Conhecidas: {n}', { n: counts.known })}</span>
      </p>

      <div className="reading" lang={lang}>
        {paragraphs.map(({ source, tokens }, i) => {
          let at = 0
          return (
            <p key={i}>
              {tokens.map(({ text: part, key }, k) => {
                const index = at
                at += part.length
                if (!key) return part
                const status = statusOf(key)
                return (
                  <button
                    key={k}
                    className="word"
                    data-status={status}
                    aria-label={`${part}, ${names[status]}`}
                    onClick={() => setPicked({ word: part, wordKey: key, sentence: sentenceAt(source, index, lang) })}
                  >
                    {part}
                  </button>
                )
              })}
            </p>
          )
        })}
      </div>

      {pages.length > 1 && (
        <nav className="pager">
          <button aria-label={t('Página anterior')} disabled={page === 0} onClick={() => turn(page - 1)}>
            ‹
          </button>
          {t('Página {n} de {total}', { n: page + 1, total: pages.length })}
          <button aria-label={t('Próxima página')} disabled={page === pages.length - 1} onClick={() => turn(page + 1)}>
            ›
          </button>
        </nav>
      )}
      <div className="actions start-align">
        <a className="button" href={`#/treino/texto/${id}/${page}`}>
          {t('Ditado e fala')}
        </a>
        {fresh.length > 0 && <button onClick={() => setMode('known')}>{t('Já conheço o resto da página')}</button>}
        <button className="quiet" onClick={() => setMode('edit')}>
          {t('Editar texto')}
        </button>
        <button className="quiet" onClick={() => setMode('delete')}>
          {t('Excluir texto')}
        </button>
      </div>

      {picked && (
        <WordPanel {...picked} lang={lang} info={words.get(`${base}:${picked.wordKey}`)} onClose={() => setPicked(undefined)} />
      )}
      {mode === 'known' && (
        <Dialog
          title={t('Marcar {n} palavras como conhecidas?', { n: fresh.length })}
          confirm={t('Marcar como conhecidas')}
          onClose={() => setMode(undefined)}
          onConfirm={async () => {
            await markWords(db, lang, fresh, true)
            setMode(undefined)
          }}
        >
          <p>{t('São as palavras ainda novas desta página. Você pode mudar cada uma depois.')}</p>
        </Dialog>
      )}
      {mode === 'delete' && (
        <Dialog
          title={t('Excluir “{name}”?', { name: text.title })}
          confirm={t('Excluir texto')}
          danger
          onClose={() => setMode(undefined)}
          onConfirm={async () => {
            await deleteText(db, id)
            localStorage.removeItem(positionKey(id))
            go('textos')
          }}
        >
          <p>{t('O texto será apagado. Seus cards e palavras continuam.')}</p>
        </Dialog>
      )}
    </main>
  )
}
