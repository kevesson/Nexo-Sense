import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { db } from '../db'
import { locale, t } from '../i18n'
import { loadSettings } from '../settings'
import { level, loadStats, type Stats } from '../stats'
import { countCards } from './Home'

/** Muda a cada 15 segundos e ao voltar para o app: o dia vira, e cards difíceis voltam. */
export function useTick(): number {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const next = () => setTick((n) => n + 1)
    const timer = setInterval(next, 15_000)
    document.addEventListener('visibilitychange', next)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', next)
    }
  }, [])
  return tick
}

export function useStats(year?: number): Stats | undefined {
  const tick = useTick()
  return useLiveQuery(() => loadStats(db, new Date(), year), [tick, year])
}

export function Today({ stats }: { stats: Stats }) {
  const { todayCards: n, percent } = stats
  if (!n) return <p className="soft today">{t('Nenhum card revisado hoje.')}</p>
  return (
    <p className="today done">
      <strong>{n === 1 ? t('1 card revisado hoje') : t('{n} cards revisados hoje', { n })}</strong>
      <span>{t('{n}% de acertos', { n: percent })}</span>
    </p>
  )
}

export const heatStyle = (color?: string) => (color ? ({ '--heat': color } as CSSProperties) : undefined)

export function HeatScale() {
  return (
    <p className="heat-scale soft">
      {t('Menos cards')}
      {[0, 1, 2, 3, 4].map((n) => (
        <span key={n} className="heat" data-level={n} />
      ))}
      {t('Mais cards')}
    </p>
  )
}

export function Heatmap() {
  const [year, setYear] = useState<number>()
  const stats = useStats(year)
  const scroller = useRef<HTMLDivElement>(null)
  const shownYear = stats?.year

  // No celular o ano não cabe inteiro: começa mostrando o dia de hoje.
  useEffect(() => {
    const box = scroller.current
    const today = box?.querySelector<HTMLElement>('[data-today]')
    if (box) box.scrollLeft = today ? today.offsetLeft - box.clientWidth + 48 : 0
  }, [shownYear])

  if (!stats) return null
  const offset = stats.days[0].date.getDay()
  const column = (i: number) => Math.floor((i + offset) / 7) + 1
  const long = (d: Date) => d.toLocaleDateString(locale(), { day: 'numeric', month: 'long' })
  const label =
    stats.studied === 1
      ? t('Você estudou em 1 dia em {y}.', { y: stats.year })
      : t('Você estudou em {n} dias em {y}.', { n: stats.studied, y: stats.year })
  return (
    <section style={heatStyle(loadSettings().heatColor)}>
      <div className="heat-top">
        <h2>{t('Seus dias de estudo')}</h2>
        {stats.firstYear < stats.thisYear && (
          <div className="years">
            <button
              className="quiet"
              aria-label={t('Ano anterior')}
              disabled={stats.year <= stats.firstYear}
              onClick={() => setYear(stats.year - 1)}
            >
              ‹
            </button>
            {stats.year}
            <button
              className="quiet"
              aria-label={t('Próximo ano')}
              disabled={stats.year >= stats.thisYear}
              onClick={() => setYear(stats.year + 1)}
            >
              ›
            </button>
          </div>
        )}
      </div>
      <div className="heat-scroll" ref={scroller}>
        <div
          className="heatmap"
          role="img"
          aria-label={label}
          style={{ '--weeks': column(stats.days.length - 1) } as CSSProperties}
        >
          {stats.days.map((d, i) => (
            <span
              key={d.key}
              className="heat"
              style={{ gridColumn: column(i), gridRow: d.date.getDay() + 2 }}
              data-level={level(d.cards)}
              data-today={d.key === stats.today || undefined}
              data-future={d.key > stats.today || undefined}
              title={`${long(d.date)}: ${countCards(d.cards)}`}
            />
          ))}
          {stats.days.map(
            (d, i) =>
              d.date.getDate() === 1 && (
                <span key={`m${d.key}`} className="month" style={{ gridColumn: column(i), gridRow: 1 }}>
                  {d.date.toLocaleDateString(locale(), { month: 'short' }).replace('.', '')}
                </span>
              ),
          )}
        </div>
      </div>
      <div className="heat-top">
        <p className="soft">{label}</p>
        <HeatScale />
      </div>
    </section>
  )
}
