import type { Piece } from './dictation'

/** A resposta certa, com o que faltou sublinhado e o que sobrou riscado. */
export function Diff({ pieces, lang }: { pieces: Piece[]; lang?: string }) {
  return (
    <p className="diff" lang={lang}>
      {pieces.map((p, i) =>
        p.kind === 'none' ? (
          p.text
        ) : p.kind === 'extra' ? (
          <span key={i}>
            {' '}
            <del>{p.text}</del>{' '}
          </span>
        ) : (
          <span key={i} data-kind={p.kind}>
            {p.text}
          </span>
        ),
      )}
    </p>
  )
}
