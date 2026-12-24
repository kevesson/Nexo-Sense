import { useEffect, useState } from 'react'
import { exportBackup, parseBackup, restoreBackup } from '../backup'
import { db } from '../db'
import { Dialog } from '../Dialog'
import { durationLabel, durations, loadSettings, saveSettings, textSizes, type Settings } from '../settings'
import { themes, type Theme } from '../theme'
import { countCards } from './Home'

interface Props {
  theme: Theme
  onTheme: (theme: Theme) => void
}

function Toggle(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      {props.label}
    </label>
  )
}

export function SettingsView({ theme, onTheme }: Props) {
  const [settings, setSettings] = useState(loadSettings)
  const [newPerDay, setNewPerDay] = useState(String(settings.newPerDay))
  const [persisted, setPersisted] = useState<boolean>()
  const [message, setMessage] = useState('')
  const [restore, setRestore] = useState<{ text: string; decks: number; cards: number; date: string }>()

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
  }, [])

  function update(change: Parameters<typeof saveSettings>[0]) {
    setSettings(saveSettings(change))
  }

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
      update({ lastBackupAt: new Date().toISOString() })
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
      <h1>Ajustes e backup</h1>

      <section>
        <h2>Backup</h2>
        <p>
          Seus estudos ficam só neste navegador. Limpar os dados do site apaga tudo, então guarde uma cópia de vez em
          quando.
        </p>
        {settings.lastBackupAt && (
          <p className="soft">Último backup: {new Date(settings.lastBackupAt).toLocaleDateString('pt-BR')}.</p>
        )}
        <div className="actions start-align">
          <button className="primary" onClick={download}>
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

      <section className="fields">
        <h2>Estudo</h2>
        <label>
          Cards novos por dia
          <input
            type="number"
            min={0}
            max={999}
            value={newPerDay}
            onChange={(e) => {
              setNewPerDay(e.target.value)
              const n = e.target.valueAsNumber
              if (Number.isInteger(n) && n >= 0 && n <= 999) update({ newPerDay: n })
            }}
            onBlur={() => setNewPerDay(String(settings.newPerDay))}
          />
        </label>
        <label>
          Duração da sessão
          <select value={settings.minutes} onChange={(e) => update({ minutes: Number(e.target.value) })}>
            {durations.map((d) => (
              <option key={d} value={d}>
                {durationLabel(d)}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="fields">
        <h2>Modo Foco</h2>
        <label>
          Tamanho do texto dos cards
          <select
            value={settings.textSize}
            onChange={(e) => update({ textSize: e.target.value as Settings['textSize'] })}
          >
            {textSizes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <Toggle label="Ler os cards em voz alta ao abrir" checked={settings.autoSpeak} onChange={(autoSpeak) => update({ autoSpeak })} />
        <Toggle label="Sons ao responder" checked={settings.sounds} onChange={(sounds) => update({ sounds })} />
        <Toggle label="Animações" checked={settings.animations} onChange={(animations) => update({ animations })} />
        <p className="soft">Para ter áudio, abra um deck e escolha os idiomas em “Nome e áudio”.</p>
      </section>

      <section>
        <h2>Aparência</h2>
        <label>
          Tema
          <select value={theme} onChange={(e) => onTheme(e.target.value as Theme)}>
            {themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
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
              await restoreBackup(db, restore.text)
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
          <p>Se quiser guardar os dados atuais, cancele e exporte um backup antes.</p>
        </Dialog>
      )}
    </main>
  )
}
