import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../db'
import { locale, t } from '../i18n'
import { dayKey, level, loadStats, WEEKS, type Stats } from '../stats'

/** Refaz a conta a cada resposta e quando o dia vira com o app aberto. */
export function useStats(): Stats | undefined {
  const [today, setToday] = useState(() => dayKey(new Date()))
  useEffect(() => {
    const check = () => setToday(dayKey(new Date()))
    const timer = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return useLiveQuery(() => loadStats(db, new Date()), [today])
}

export function Today({ stats }: { stats: Stats }) {
  const { cards, percent } = stats.today
  if (!cards) return <p className="soft today">{t('Nenhum card revisado hoje.')}</p>
  return (
    <p className="today done">
      <strong>{cards === 1 ? t('1 card revisado hoje') : t('{n} cards revisados hoje', { n: cards })}</strong>
      <span>{t('{n}% de acertos', { n: percent })}</span>
    </p>
  )
}

export function Heatmap({ stats }: { stats: Stats }) {
  const month = (d: Date) => d.toLocaleDateString(locale(), { month: 'short' }).replace('.', '')
  const long = (d: Date) => d.toLocaleDateString(locale(), { day: 'numeric', month: 'long' })
  const weeks = Array.from({ length: WEEKS }, (_, i) => stats.days[i * 7].date)
  const label =
    stats.studied === 1
      ? t('Você estudou em 1 dia nas últimas {w} semanas.', { w: WEEKS })
      : t('Você estudou em {n} dias nas últimas {w} semanas.', { n: stats.studied, w: WEEKS })
  return (
    <section>
      <h2>{t('Seus dias de estudo')}</h2>
      <div className="months" aria-hidden="true">
        {weeks.map((d, i) => (
          <span key={i}>{i < WEEKS - 1 && (i === 0 || d.getMonth() !== weeks[i - 1].getMonth()) ? month(d) : ''}</span>
        ))}
      </div>
      <div className="heatmap" role="img" aria-label={label}>
        {stats.days.map((d, i) => (
          <span
            key={d.key}
            data-level={level(d.answers)}
            data-today={i === stats.days.length - 1 || undefined}
            title={`${long(d.date)}: ${d.answers === 1 ? t('1 resposta') : t('{n} respostas', { n: d.answers })}`}
          />
        ))}
      </div>
      <p className="soft">{label}</p>
    </section>
  )
}
