import { useEffect, useState } from 'react'
import { applyTheme, loadTheme, themes, type Theme } from './theme'

export function App() {
  const [theme, setTheme] = useState<Theme>(loadTheme)

  useEffect(() => applyTheme(theme), [theme])

  return (
    <div className="page">
      <header className="header">
        <img src={`${import.meta.env.BASE_URL}symbol.svg`} alt="" width="44" height="44" />
        <span className="wordmark">NEXO SENSE</span>
        <label className="theme">
          Tema
          <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
            {themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      </header>

      <main className="hero">
        <img src={`${import.meta.env.BASE_URL}symbol.svg`} alt="" width="168" height="168" />
        <h1>Aprenda no seu ritmo.</h1>
        <p>Flashcards com revisão inteligente, em sessões curtas e sem pressão.</p>
        <p className="status">Em construção. O estudo chega na próxima etapa.</p>
      </main>
    </div>
  )
}
