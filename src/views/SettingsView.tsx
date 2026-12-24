import { useState } from 'react'
import { durationLabel, durations, loadSettings, saveSettings, textSizes, type Settings } from '../settings'
import { themes, type Theme } from '../theme'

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
  function update(change: Parameters<typeof saveSettings>[0]) {
    setSettings(saveSettings(change))
  }

  return (
    <main className="narrow">
      <a href="#/">← Início</a>
      <h1>Ajustes</h1>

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

    </main>
  )
}
