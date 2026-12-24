import { useState, type FormEvent } from 'react'
import { decodeText } from '../csv'
import { db, type StudyText } from '../db'
import { language, t } from '../i18n'
import { languages } from '../speech'
import { saveText } from '../texts'

const KEY = 'nexo-sense:text-language'

/** O último idioma usado ou, na primeira vez, um diferente do idioma do app. */
function firstLanguage(): string {
  const saved = localStorage.getItem(KEY)
  return languages.find((l) => l.id === saved)?.id ?? (language() === 'en' ? 'es-ES' : 'en-US')
}

export function TextForm({ text, onDone, onCancel }: { text?: StudyText; onDone: (id: string) => void; onCancel?: () => void }) {
  const [title, setTitle] = useState(text?.title ?? '')
  const [lang, setLang] = useState(() => text?.lang ?? firstLanguage())
  const [body, setBody] = useState(text?.body ?? '')
  const [error, setError] = useState('')

  async function save(e: FormEvent) {
    e.preventDefault()
    try {
      const id = await saveText(db, { title, lang, body }, text?.id)
      localStorage.setItem(KEY, lang)
      onDone(id)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <form className="panel" onSubmit={save}>
      <label>
        {t('Idioma do texto')}
        <select value={lang} onChange={(e) => setLang(e.target.value)}>
          {languages.map((l) => (
            <option key={l.id} value={l.id}>
              {t(l.label)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('Texto ou legenda')}
        <textarea rows={6} lang={lang} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('Cole aqui')} />
      </label>
      <div className="row">
        <label className="button file">
          {t('Abrir arquivo')}
          <input
            type="file"
            accept=".txt,.srt,.vtt,text/plain,text/vtt"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              if (file.size > 2_000_000) {
                setError(t('Este texto é longo demais. Divida em partes de até 100 mil letras.'))
                return
              }
              setBody(decodeText(await file.arrayBuffer()))
              setTitle((now) => now || file.name.replace(/\.\w+$/, '').slice(0, 80))
              setError('')
            }}
          />
        </label>
        <span className="soft">{t('Aceita .txt e legendas .srt ou .vtt.')}</span>
      </div>
      <label>
        {t('Título (opcional)')}
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
      </label>
      <div className="actions start-align">
        <button className="primary" disabled={!body.trim()}>
          {text ? t('Salvar') : t('Salvar e ler')}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            {t('Cancelar')}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
