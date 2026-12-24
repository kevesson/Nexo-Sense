import { useState } from 'react'
import { db } from '../db'
import { language, languageNames, t, type Language } from '../i18n'
import { prepareFile } from '../media'
import { durationLabel, durations, heatColors, loadSettings, saveSettings, textSizes, type Settings } from '../settings'
import { themes, type Theme } from '../theme'
import { applyWallpaper, loadWallpaper, wallpapers, type Wallpaper } from '../wallpaper'
import { HeatScale, heatStyle } from './Progress'

interface Props {
  theme: Theme
  onTheme: (theme: Theme) => void
  onLanguage: (language: Language) => void
}

function Toggle(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      {props.label}
    </label>
  )
}

export function SettingsView({ theme, onTheme, onLanguage }: Props) {
  const [settings, setSettings] = useState(loadSettings)
  const [newPerDay, setNewPerDay] = useState(String(settings.newPerDay))
  const [wallpaper, setWallpaper] = useState(loadWallpaper)
  const [problem, setProblem] = useState('')

  async function choose(next: Wallpaper, file?: File) {
    setProblem('')
    try {
      if (file && !file.type.startsWith('image/')) throw new Error(t('Não consegui abrir este arquivo.'))
      await applyWallpaper(db, next, file && (await prepareFile(file, 1920)))
      setWallpaper(next)
    } catch (e) {
      setProblem((e as Error).message)
    }
  }

  function update(change: Parameters<typeof saveSettings>[0]) {
    setSettings(saveSettings(change))
  }

  return (
    <main className="narrow">
      <a href="#/">{t('← Início')}</a>
      <h1>{t('Ajustes')}</h1>

      <section className="fields">
        <h2>{t('Idioma')}</h2>
        <label>
          {t('Idioma do app')}
          <select value={language()} onChange={(e) => onLanguage(e.target.value as Language)}>
            {Object.entries(languageNames).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="fields">
        <h2>{t('Estudo')}</h2>
        <label>
          {t('Cards novos por dia')}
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
          {t('Duração da sessão')}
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
        <h2>{t('Modo Foco')}</h2>
        <label>
          {t('Tamanho do texto dos cards')}
          <select
            value={settings.textSize}
            onChange={(e) => update({ textSize: e.target.value as Settings['textSize'] })}
          >
            {textSizes.map((s) => (
              <option key={s.id} value={s.id}>
                {t(s.label)}
              </option>
            ))}
          </select>
        </label>
        <Toggle label={t('Ler os cards em voz alta ao abrir')} checked={settings.autoSpeak} onChange={(autoSpeak) => update({ autoSpeak })} />
        <Toggle label={t('Sons ao responder')} checked={settings.sounds} onChange={(sounds) => update({ sounds })} />
        <Toggle label={t('Animações')} checked={settings.animations} onChange={(animations) => update({ animations })} />
        <p className="soft">{t('Para ter áudio, abra um deck e escolha os idiomas em “Nome e áudio”.')}</p>
      </section>

      <section className="fields">
        <h2>{t('Aparência')}</h2>
        <label>
          {t('Tema')}
          <select value={theme} onChange={(e) => onTheme(e.target.value as Theme)}>
            {themes.map((o) => (
              <option key={o.id} value={o.id}>
                {t(o.label)}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="wallpapers colors" style={heatStyle(settings.heatColor)}>
          <legend>{t('Cor dos dias de estudo')}</legend>
          {heatColors.map(({ color, label }) => (
            <label key={label}>
              <input
                type="radio"
                name="heat"
                checked={settings.heatColor === color}
                onChange={() => update({ heatColor: color })}
              />
              <span className="swatch" style={{ background: color ?? 'var(--good)' }} />
              {t(label)}
            </label>
          ))}
          <label>
            <input
              type="color"
              value={settings.heatColor ?? '#1a7a3c'}
              onChange={(e) => update({ heatColor: e.target.value })}
            />
            <span
              className="swatch"
              data-on={(settings.heatColor && !heatColors.some((h) => h.color === settings.heatColor)) || undefined}
              style={{ background: 'conic-gradient(#e05a5a, #e0c14a, #4fb06a, #3a8fe0, #9a5ae0, #e05a5a)' }}
            />
            {t('Outra cor')}
          </label>
          <HeatScale />
        </fieldset>
        <fieldset className="wallpapers">
          <legend>{t('Papel de parede')}</legend>
          {wallpapers
            .filter((w) => w.id !== 'custom')
            .map((w) => (
              <label key={w.id}>
                <input
                  type="radio"
                  name="wallpaper"
                  checked={wallpaper === w.id}
                  onChange={() => void choose(w.id)}
                />
                <span className="swatch" data-wallpaper={w.id} />
                {t(w.label)}
              </label>
            ))}
          <label className="file">
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void choose('custom', file)
              }}
            />
            <span className="swatch" data-wallpaper="custom" data-on={wallpaper === 'custom' || undefined}>
              +
            </span>
            {t('Minha imagem')}
          </label>
        </fieldset>
        <p className="soft">{t('O papel de parede vale só neste aparelho.')}</p>
        <p className="tip" role="alert">
          {problem}
        </p>
      </section>
    </main>
  )
}
