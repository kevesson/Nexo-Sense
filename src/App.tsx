import { useEffect, useState } from 'react'
import { useRoute } from './router'
import { startAutoSync, syncNow, useSync } from './sync'
import { SyncIcon } from './SyncIcon'
import { applyTheme, loadTheme, type Theme } from './theme'
import { useUpdateReady } from './useUpdate'
import { BackupView } from './views/BackupView'
import { DeckView } from './views/DeckView'
import { Home } from './views/Home'
import { SettingsView } from './views/SettingsView'
import { Study } from './views/Study'

export function App() {
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [page, id] = useRoute()
  const updateReady = useUpdateReady()
  const sync = useSync()

  useEffect(() => startAutoSync(), [])
  useEffect(() => {
    applyTheme(theme)
  }, [theme])
  useEffect(() => {
    // Com chaves: o retorno de scrollTo não pode virar função de limpeza.
    window.scrollTo(0, 0)
  }, [page, id])

  if (page === 'estudar') return <Study key={id ?? 'todos'} deckId={id} />

  return (
    <div className="page">
      <header className="header">
        <a className="brand" href="#/" aria-label="Nexo Sense, início">
          <img src={`${import.meta.env.BASE_URL}symbol.svg`} alt="" width="44" height="44" />
          <span className="wordmark">NEXO SENSE</span>
        </a>
        <div className="header-links">
          {updateReady && <button onClick={() => location.reload()}>Atualizar app</button>}
          {/* Um toque abre a tela e, se já estiver ativada, sincroniza. */}
          <a className="button quiet" href="#/backup" onClick={() => void syncNow()} aria-busy={sync.busy}>
            <SyncIcon spinning={sync.busy} />
            Backup
          </a>
          <a className="button quiet" href="#/ajustes">
            Ajustes
          </a>
        </div>
      </header>
      {page === 'deck' && id ? (
        <DeckView key={id} id={id} />
      ) : page === 'backup' ? (
        <BackupView />
      ) : page === 'ajustes' ? (
        <SettingsView theme={theme} onTheme={setTheme} />
      ) : (
        <Home />
      )}
    </div>
  )
}
