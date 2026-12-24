import { useMemo, useState } from 'react'
import { ClozeText } from '../ClozeText'
import { decodeText, ONE_COLUMN, parseCards } from '../csv'
import { db } from '../db'
import { addCards, type CardText } from '../decks'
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
      <h2>Importar cards</h2>
      <p className="soft">
        Duas colunas: frente e verso. Escolha um arquivo CSV ou TSV, ou cole o texto. Para criar uma lacuna, escreva a
        resposta entre chaves duplas: {'I {{am}} learning.'}
      </p>
      <label>
        Arquivo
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
        Ou cole aqui
        <textarea
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'learn;aprender\nhouse;casa'}
        />
      </label>
      <label>
        Separador
        <select value={delimiter} onChange={(e) => setDelimiter(e.target.value)}>
          <option value="">Detectar</option>
          <option value=",">Vírgula</option>
          <option value=";">Ponto e vírgula</option>
          <option value={'\t'}>Tabulação</option>
          <option value={ONE_COLUMN}>Nenhum, só uma coluna</option>
        </select>
      </label>

      {preview && (
        <div role="status">
          <h3>Prévia</h3>
          {preview.cards.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th scope="col">Frente</th>
                  <th scope="col">Verso</th>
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
          {preview.cards.length > 5 && <p className="soft">E mais {preview.cards.length - 5}.</p>}
          {preview.cards.length === 0 && <p>Nenhum card novo para importar.</p>}
          {preview.duplicates > 0 && <p>Repetidos que serão ignorados: {preview.duplicates}.</p>}
          {preview.errors.length > 0 && (
            <>
              <p>Linhas que ficarão de fora: {preview.errors.length}.</p>
              <ul>
                {preview.errors.slice(0, 10).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              {preview.errors.length > 10 && <p className="soft">E mais {preview.errors.length - 10}.</p>}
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
          {preview?.cards.length ? `Importar ${countCards(preview.cards.length)}` : 'Importar'}
        </button>
        <button onClick={onDone}>Cancelar</button>
      </div>
    </section>
  )
}
