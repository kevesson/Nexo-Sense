import { useEffect, useState, type FormEvent } from 'react'
import { exportBackup, parseBackup, restoreBackup } from '../backup'
import { db } from '../db'
import { Dialog } from '../Dialog'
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
        ? 'Sincronizando...'
        : sync.error
          ? `${sync.error} Seus dados continuam neste aparelho.`
          : sync.lastSyncAt
            ? `Tudo sincronizado. ${new Date(sync.lastSyncAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`
            : ''}
    </p>
  )

  if (!sync.code) {
    return (
      <section>
        <h2>Sincronizar aparelhos</h2>
        <p>Junte os decks do celular e do computador. Seus dados são criptografados antes de sair deste aparelho.</p>
        <h3>No primeiro aparelho</h3>
        <button className="primary" onClick={() => void activate()} disabled={sync.busy}>
          Ativar sincronização
        </button>
        <h3>No outro aparelho</h3>
        <form className="row" onSubmit={submit}>
          <label className="grow">
            Código do primeiro aparelho
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          <button disabled={!typed.trim() || sync.busy}>Conectar</button>
        </form>
        {status}
      </section>
    )
  }

  return (
    <section>
      <h2>Sincronizar aparelhos</h2>
      {status}
      <div className="actions start-align">
        <button className="primary" onClick={() => void syncNow()} disabled={sync.busy}>
          <SyncIcon spinning={sync.busy} />
          Sincronizar agora
        </button>
        <button onClick={() => setShowCode(!showCode)} aria-expanded={showCode}>
          Conectar outro aparelho
        </button>
      </div>
      {showCode && (
        <div className="panel">
          <p>No outro aparelho, abra o Nexo Sense, toque em Backup e digite este código:</p>
          <p className="code">{sync.code}</p>
          <button
            onClick={() =>
              void navigator.clipboard.writeText(sync.code!).then(
                () => setCopied(true),
                () => setCopied(false),
              )
            }
          >
            {copied ? 'Copiado' : 'Copiar código'}
          </button>
          <p className="soft">
            Guarde o código e não mostre a ninguém: ele abre todos os seus cards. Sem ele e sem os aparelhos, não há como
            recuperar os dados da nuvem.
          </p>
          <button className="quiet" onClick={() => setLeaving(true)} disabled={sync.busy}>
            Desconectar este aparelho
          </button>
        </div>
      )}
      <p className="soft">O app também sincroniza sozinho ao abrir e depois de cada mudança.</p>
      {leaving && (
        <Dialog
          title="Desconectar este aparelho?"
          confirm="Desconectar"
          onClose={() => setLeaving(false)}
          onConfirm={() => {
            setLeaving(false)
            setShowCode(false)
            disconnect()
          }}
        >
          <p>Seus cards continuam aqui, mas as mudanças deixam de ir para os outros aparelhos.</p>
          <p>Para conectar de novo, você vai precisar do código. Anote antes: {sync.code}</p>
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
      setMessage('Backup criado. Guarde o arquivo em um lugar seguro.')
    } catch (e) {
      // Fechar a tela de compartilhar não é um erro, mas também não é um backup.
      if ((e as Error).name === 'AbortError') return setMessage('Backup cancelado.')
      setMessage('Não foi possível criar o backup.')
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
        date: new Date(b.exportedAt).toLocaleDateString('pt-BR'),
      })
    } catch (e) {
      setMessage(`${(e as Error).message} Seus dados não foram alterados.`)
    }
  }

  return (
    <main className="narrow">
      <a href="#/">← Início</a>
      <h1>Backup</h1>
      <SyncSection />

      <section>
        <h2>Cópia em arquivo</h2>
        <p>Uma garantia extra, que fica com você. Guarde uma cópia de vez em quando.</p>
        {lastBackupAt && (
          <p className="soft">Último backup: {new Date(lastBackupAt).toLocaleDateString('pt-BR')}.</p>
        )}
        <div className="actions start-align">
          <button onClick={download}>
            Exportar backup
          </button>
          <label className="button file">
            Restaurar backup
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
              ? 'O navegador protege estes dados contra limpeza automática.'
              : 'O navegador ainda pode limpar estes dados se faltar espaço. Instalar o app ajuda a protegê-los.'}
          </p>
        )}
      </section>

      {restore && (
        <Dialog
          title="Substituir seus dados?"
          confirm="Substituir tudo"
          danger
          onClose={() => setRestore(undefined)}
          onConfirm={async () => {
            setRestore(undefined)
            try {
              await restoreBackup(db, restore.text, connected)
              setMessage('Backup restaurado.')
            } catch {
              setMessage('Não foi possível restaurar. Seus dados não foram alterados.')
            }
          }}
        >
          <p>
            O backup de {restore.date} tem {restore.decks === 1 ? '1 deck' : `${restore.decks} decks`} e{' '}
            {countCards(restore.cards)}. Ele substitui tudo o que está neste navegador agora.
          </p>
          {connected && <p>O que estiver só na nuvem volta na próxima sincronização.</p>}
          <p>Se quiser guardar os dados atuais, cancele e exporte um backup antes.</p>
        </Dialog>
      )}
    </main>
  )
}
