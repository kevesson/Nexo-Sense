import { useEffect, useState } from 'react'
import { db } from './db'
import { language, setLanguage, t } from './i18n'
import { cleanMedia } from './media'
import { useRoute } from './router'
import { startAutoSync, syncNow, useSync } from './sync'
import { SyncIcon } from './SyncIcon'
import { applyTheme, loadTheme, type Theme } from './theme'
import { useUpdateReady } from './useUpdate'
import { applyWallpaper, loadWallpaper } from './wallpaper'
import { BackupView } from './views/BackupView'
import { DeckView } from './views/DeckView'
import { Home } from './views/Home'
import { Practice } from './views/Practice'
import { Quiz } from './views/Quiz'
import { SettingsView } from './views/SettingsView'
import { Study } from './views/Study'
import { TextReader } from './views/TextReader'
import { Texts } from './views/Texts'

export function App() {
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [lang, setLang] = useState(language)
  const [page, id, ...rest] = useRoute()
  const updateReady = useUpdateReady()
  const sync = useSync()

  useEffect(() => startAutoSync(), [])
  useEffect(() => {
    applyWallpaper(db, loadWallpaper()).catch(() => {})
    cleanMedia(db).catch(() => {})
  }, [])
  useEffect(() => {
    applyTheme(theme)
  }, [theme])
  useEffect(() => {
    // Com chaves: o retorno de scrollTo não pode virar função de limpeza.
    window.scrollTo(0, 0)
  }, [page, id])

  if (page === 'estudar') return <Study key={id ?? 'todos'} deckId={id} />

  return (
    <div className="page" key={lang}>
      <header className="header">
        <a className="brand" href="#/" aria-label={t('Nexo Sense, início')}>
          <img src={`${import.meta.env.BASE_URL}symbol.svg`} alt="" width="44" height="44" />
          <span className="wordmark">NEXO SENSE</span>
        </a>
        <div className="header-links">
          {updateReady && <button onClick={() => location.reload()}>{t('Atualizar app')}</button>}
          {/* Um toque abre a tela e, se já estiver ativada, sincroniza. */}
          <a className="button quiet" href="#/backup" onClick={() => void syncNow()} aria-busy={sync.busy}>
            <SyncIcon spinning={sync.busy} />
            {t('Backup')}
          </a>
          <a className="button quiet" href="#/textos">
            {t('Textos')}
          </a>
          <a className="button quiet" href="#/ajustes">
            {t('Ajustes')}
          </a>
        </div>
      </header>
      {page === 'deck' && id ? (
        <DeckView key={id} id={id} />
      ) : page === 'textos' ? (
        <Texts />
      ) : page === 'texto' && id ? (
        <TextReader key={id} id={id} />
      ) : page === 'treino' && (id === 'deck' || id === 'texto') && rest[0] ? (
        <Practice key={rest.join('/')} source={id} id={rest[0]} page={Number(rest[1]) || 0} />
      ) : page === 'exercicios' && id ? (
        <Quiz key={id} deckId={id} />
      ) : page === 'backup' ? (
        <BackupView />
      ) : page === 'ajustes' ? (
        <SettingsView theme={theme} onTheme={setTheme} onLanguage={(next) => setLang(setLanguage(next))} />
      ) : (
        <Home />
      )}
    </div>
  )
}
