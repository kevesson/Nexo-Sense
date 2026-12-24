import { useEffect, useState, type FormEvent } from 'react'
import { exportBackup, parseBackup, restoreBackup } from '../backup'
import { db } from '../db'
import { Dialog } from '../Dialog'
import { locale, t } from '../i18n'
import { loadSettings, saveSettings } from '../settings'
import { activate, connect, disconnect, syncNow, useSync } from '../sync'
import { SyncIcon } from '../SyncIcon'
import { countCards } from './Home'

function SyncSection() {
  const sync = useSync()
  const [typed, setTyped] = useState('')
  const [showCode, setShowCode] = useState(false)
  const [copied, setCopied] = useState(false)
  const [leaving, setLeaving] = useState(false)

  function submit(e: FormEvent) {
    e.preventDefault()
    void connect(typed)
  }

  const status = (
    <p role="status">
      {sync.busy
        ? t('Sincronizando...')
        : sync.error
          ? `${sync.error} ${t('Seus dados continuam neste aparelho.')}`
          : sync.lastSyncAt
            ? `${t('Tudo sincronizado.')} ${new Date(sync.lastSyncAt).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' })}`
            : ''}
    </p>
  )

  if (!sync.code) {
    return (
      <section>
        <h2>{t('Sincronizar aparelhos')}</h2>
        <p>{t('Junte os decks do celular e do computador. Seus dados são criptografados antes de sair deste aparelho.')}</p>
        <h3>{t('No primeiro aparelho')}</h3>
        <button className="primary" onClick={() => void activate()} disabled={sync.busy}>
          {t('Ativar sincronização')}
        </button>
        <h3>{t('No outro aparelho')}</h3>
        <form className="row" onSubmit={submit}>
          <label className="grow">
            {t('Código do primeiro aparelho')}
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          <button disabled={!typed.trim() || sync.busy}>{t('Conectar')}</button>
        </form>
        {status}
      </section>
    )
  }

  return (
    <section>
      <h2>{t('Sincronizar aparelhos')}</h2>
      {status}
      <div className="actions start-align">
        <button className="primary" onClick={() => void syncNow()} disabled={sync.busy}>
          <SyncIcon spinning={sync.busy} />
          {t('Sincronizar agora')}
        </button>
        <button onClick={() => setShowCode(!showCode)} aria-expanded={showCode}>
          {t('Conectar outro aparelho')}
        </button>
      </div>
      {showCode && (
        <div className="panel">
          <p>{t('No outro aparelho, abra o Nexo Sense, toque em Backup e digite este código:')}</p>
          <p className="code">{sync.code}</p>
          <button
            onClick={() =>
              void navigator.clipboard.writeText(sync.code!).then(
                () => setCopied(true),
                () => setCopied(false),
              )
            }
          >
            {copied ? t('Copiado') : t('Copiar código')}
          </button>
          <p className="soft">
            {t('Guarde o código e não mostre a ninguém: ele abre todos os seus cards. Sem ele e sem os aparelhos, não há como recuperar os dados da nuvem.')}
          </p>
          <button className="quiet" onClick={() => setLeaving(true)} disabled={sync.busy}>
            {t('Desconectar este aparelho')}
          </button>
        </div>
      )}
      <p className="soft">{t('O app também sincroniza sozinho ao abrir e depois de cada mudança.')}</p>
      {leaving && (
        <Dialog
          title={t('Desconectar este aparelho?')}
          confirm={t('Desconectar')}
          onClose={() => setLeaving(false)}
          onConfirm={() => {
            setLeaving(false)
            setShowCode(false)
            disconnect()
          }}
        >
          <p>{t('Seus cards continuam aqui, mas as mudanças deixam de ir para os outros aparelhos.')}</p>
          <p>{t('Para conectar de novo, você vai precisar do código. Anote antes:')} {sync.code}</p>
        </Dialog>
      )}
    </section>
  )
}

export function BackupView() {
  const connected = Boolean(useSync().code)
  const [lastBackupAt, setLastBackupAt] = useState(() => loadSettings().lastBackupAt)
  const [persisted, setPersisted] = useState<boolean>()
  const [message, setMessage] = useState('')
  const [restore, setRestore] = useState<{ text: string; decks: number; cards: number; date: string }>()

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
  }, [])

  async function download() {
    try {
      const name = `nexo-sense-backup-${new Date().toLocaleDateString('sv-SE')}.json`
      const file = new File([await exportBackup(db)], name, { type: 'application/json' })
      // No celular, a tela de compartilhar permite salvar em Arquivos ou enviar.
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] })
      } else {
        const url = URL.createObjectURL(file)
        const link = document.createElement('a')
        link.href = url
        link.download = name
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      }
      setLastBackupAt(saveSettings({ lastBackupAt: new Date().toISOString() }).lastBackupAt)
      setMessage(t('Backup criado. Guarde o arquivo em um lugar seguro.'))
    } catch (e) {
      // Fechar a tela de compartilhar não é um erro, mas também não é um backup.
      if ((e as Error).name === 'AbortError') return setMessage(t('Backup cancelado.'))
      setMessage(t('Não foi possível criar o backup.'))
    }
  }

  async function choose(file: File) {
    try {
      const text = await file.text()
      const b = parseBackup(text)
      setMessage('')
      setRestore({
        text,
        decks: b.decks.length,
        cards: b.cards.length,
        date: new Date(b.exportedAt).toLocaleDateString(locale()),
      })
    } catch (e) {
      setMessage(`${(e as Error).message} ${t('Seus dados não foram alterados.')}`)
    }
  }

  return (
    <main className="narrow">
      <a href="#/">{t('← Início')}</a>
      <h1>{t('Backup')}</h1>
      <SyncSection />

      <section>
        <h2>{t('Cópia em arquivo')}</h2>
        <p>{t('Uma garantia extra, que fica com você. Guarde uma cópia de vez em quando.')}</p>
        {lastBackupAt && (
          <p className="soft">{t('Último backup: {date}.', { date: new Date(lastBackupAt).toLocaleDateString(locale()) })}</p>
        )}
        <div className="actions start-align">
          <button onClick={download}>
            {t('Exportar backup')}
          </button>
          <label className="button file">
            {t('Restaurar backup')}
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void choose(file)
              }}
            />
          </label>
        </div>
        <p role="status">{message}</p>
        {persisted !== undefined && (
          <p className="soft">
            {persisted
              ? t('O navegador protege estes dados contra limpeza automática.')
              : t('O navegador ainda pode limpar estes dados se faltar espaço. Instalar o app ajuda a protegê-los.')}
          </p>
        )}
      </section>

      {restore && (
        <Dialog
          title={t('Substituir seus dados?')}
          confirm={t('Substituir tudo')}
          danger
          onClose={() => setRestore(undefined)}
          onConfirm={async () => {
            setRestore(undefined)
            try {
              await restoreBackup(db, restore.text, connected)
              setMessage(t('Backup restaurado.'))
            } catch {
              setMessage(t('Não foi possível restaurar. Seus dados não foram alterados.'))
            }
          }}
        >
          <p>
            {t('Este backup é de {date} ({decks}, {cards}). Ele substitui tudo o que está neste navegador agora.', {
              date: restore.date,
              decks: restore.decks === 1 ? t('1 deck') : t('{n} decks', { n: restore.decks }),
              cards: countCards(restore.cards),
            })}
          </p>
          {connected && <p>{t('O que estiver só na nuvem volta na próxima sincronização.')}</p>}
          <p>{t('Se quiser guardar os dados atuais, cancele e exporte um backup antes.')}</p>
        </Dialog>
      )}
    </main>
  )
}
