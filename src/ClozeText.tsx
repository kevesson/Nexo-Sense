import { parseCloze } from './cloze'

export function ClozeText({ text, revealed }: { text: string; revealed: boolean }) {
  return parseCloze(text).map((p, i) =>
    !p.gap ? (
      p.text
    ) : revealed ? (
      <mark key={i}>{p.text}</mark>
    ) : (
      <span key={i} className="gap">
        {p.hint ? `[${p.hint}]` : '[...]'}
      </span>
    ),
  )
}
