import { useMemo, useState } from 'react'
import { ClozeText } from '../ClozeText'
import { decodeText, ONE_COLUMN, parseCards } from '../csv'
import { db } from '../db'
import { addCards, type CardText } from '../decks'
import { t } from '../i18n'
import { countCards } from './Home'

interface Props {
  deckId: string
  existing: CardText[]
  onDone: () => void
}

export function ImportCards({ deckId, existing, onDone }: Props) {
  const [text, setText] = useState('')
  const [delimiter, setDelimiter] = useState('')
  const [busy, setBusy] = useState(false)
  const preview = useMemo(
    () => (text.trim() ? parseCards(text, existing, delimiter) : undefined),
    [text, delimiter, existing],
  )

  return (
    <section className="panel">
      <h2>{t('Importar cards')}</h2>
      <p className="soft">
        {t('Duas colunas: frente e verso. Escolha um arquivo CSV ou TSV, ou cole o texto. Para criar uma lacuna, escreva a resposta entre chaves duplas:')}{' '}
        {'I {{am}} learning.'}
      </p>
      <label>
        {t('Arquivo')}
        <input
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (file) setText(decodeText(await file.arrayBuffer()))
          }}
        />
      </label>
      <label>
        {t('Ou cole aqui')}
        <textarea
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'learn;aprender\nhouse;casa'}
        />
      </label>
      <label>
        {t('Separador')}
        <select value={delimiter} onChange={(e) => setDelimiter(e.target.value)}>
          <option value="">{t('Detectar')}</option>
          <option value=",">{t('Vírgula')}</option>
          <option value=";">{t('Ponto e vírgula')}</option>
          <option value={'\t'}>{t('Tabulação')}</option>
          <option value={ONE_COLUMN}>{t('Nenhum, só uma coluna')}</option>
        </select>
      </label>

      {preview && (
        <div role="status">
          <h3>{t('Prévia')}</h3>
          {preview.cards.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('Frente')}</th>
                  <th scope="col">{t('Verso')}</th>
                </tr>
              </thead>
              <tbody>
                {preview.cards.slice(0, 5).map((c, i) => (
                  <tr key={i}>
                    <td>
                      <ClozeText text={c.front} revealed />
                    </td>
                    <td>{c.back}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {preview.cards.length > 5 && <p className="soft">{t('E mais {n}.', { n: preview.cards.length - 5 })}</p>}
          {preview.cards.length === 0 && <p>{t('Nenhum card novo para importar.')}</p>}
          {preview.duplicates > 0 && <p>{t('Repetidos que serão ignorados: {n}.', { n: preview.duplicates })}</p>}
          {preview.errors.length > 0 && (
            <>
              <p>{t('Linhas que ficarão de fora: {n}.', { n: preview.errors.length })}</p>
              <ul>
                {preview.errors.slice(0, 10).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              {preview.errors.length > 10 && <p className="soft">{t('E mais {n}.', { n: preview.errors.length - 10 })}</p>}
            </>
          )}
        </div>
      )}

      <div className="actions start-align">
        <button
          className="primary"
          disabled={busy || !preview?.cards.length}
          onClick={async () => {
            setBusy(true)
            try {
              await addCards(db, deckId, preview!.cards)
              onDone()
            } finally {
              setBusy(false)
            }
          }}
        >
          {preview?.cards.length ? `${t('Importar')} ${countCards(preview.cards.length)}` : t('Importar')}
        </button>
        <button onClick={onDone}>{t('Cancelar')}</button>
      </div>
    </section>
  )
}
